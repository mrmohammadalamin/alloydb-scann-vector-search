# Real-World Vector Search: Hands-On Performance with AlloyDB and the ScaNN Index

- **YouTube Demo Video (Full HD 1080p):** https://youtu.be/TJt64yiau28
- **GitHub Repository:** https://github.com/mrmohammadalamin/alloydb-scann-vector-search

> **TL;DR — Direct Answer Summary**
> Standard `pgvector` HNSW indexes hit three walls in production AI agents: **3–4x memory bloat**, a **2,000-dimension hard limit** on float32 vectors, and **severe filtered-search slowdowns** when combining semantic search with structured SQL filters (`WHERE in_stock = TRUE AND price <= 300 AND tenant_id = ...`).
>
> **Google Cloud AlloyDB for PostgreSQL** solves all three inside a single ACID database using Google Research's **`alloydb_scann`** index:
> - **Up to 6x faster** unfiltered vector search (sequential SIMD leaf scanning vs. random HNSW graph pointer chasing).
> - **Up to 10x faster** filtered vector search via PostgreSQL query-planner **Inline Bitmap Filtering** and **Adaptive Filtering**.
> - **3x–4x smaller index RAM footprint** using **`SQ8`** 8-bit scalar quantization (or **`FLAT`** mode when ≥99% recall is mandatory).
> - **Native 3,072-dimension support** for `gemini-embedding-001` and seamless **`langchain-google-alloydb-pg`** integration—eliminating separate vector databases and CDC sync pipelines.

---

## Quick Comparison: pgvector HNSW vs. AlloyDB ScaNN (`SQ8` & `FLAT`)

| Dimension / Metric | `pgvector` HNSW | AlloyDB ScaNN (`SQ8`) | AlloyDB ScaNN (`FLAT`) |
| :--- | :--- | :--- | :--- |
| **Algorithm** | Hierarchical Navigable Small World graph | Tree-based K-means partitioning + 8-bit scalar quantization | Tree-based K-means partitioning + uncompressed float32 leaves |
| **Unfiltered Query Speed** | 1x baseline | **Up to 6x faster** | **~3.4x faster** |
| **High-Selectivity Filtered Search (~1% + RLS)** | 1x baseline (post-filter recall drop) | **Up to 10x faster** (Inline Bitmap Filtering) | **~6.3x faster** (Inline Bitmap Filtering) |
| **Index Memory Footprint (100K × 1,536-d)** | ~1,148 MB | **~305 MB (~3.8x smaller)** | ~662 MB (~1.7x smaller) |
| **Index Build Time** | Slow (heavy graph insertion) | **Up to 13–16x faster** | **~9x faster** |
| **Typical Recall@10** | 84%–95% (drops on tight filters) | **95%–98.5%** (consistent with filters) | **99.0%–99.9%** |
| **Max Float32 `vector` Dimensions** | 2,000 (fails on 3,072-d) | **3,072+ (native support)** | **3,072+ (native support)** |
| **Best Use Case** | Small prototypes (<100K rows, unfiltered) | **Default production AI agents & RAG** | **Strict compliance, legal, medical (≥99% recall)** |

---

## 1. The Real-World Problem We Are Solving

Consider **AlloyPulse AI**, a multi-tenant enterprise merchandising and procurement data agent serving three independent retail tenants (`Apex Outdoor Gear`, `NovaTech Electronics`, `Verde Home & Living`).

Every user prompt requires **three things simultaneously**:
1. **High-dimensional semantic understanding:** *"Waterproof alpine hardshell jacket for sub-zero mountain climbing"* (1,536-d or 3,072-d Vertex AI `gemini-embedding-001` embeddings).
2. **Real-time ACID transactional filters:** `in_stock = TRUE`, `price <= 350`, `warehouse_region = 'US-EAST'`, `rating >= 4.5`.
3. **Zero-trust multi-tenant security:** PostgreSQL **Row-Level Security (RLS)** ensuring Tenant A's agent queries can *never* surface Tenant B's private catalog or pricing.

### Why Two Popular Architectures Fail Here
- **Dedicated Vector DB (Pinecone/Qdrant/Milvus) + Postgres:** Inventory and pricing change every second. Debezium/CDC sync lag causes your AI agent to recommend out-of-stock products, doubles infrastructure spend, and forces you to re-implement tenant ACLs outside PostgreSQL.
- **Standard PostgreSQL + `pgvector` HNSW:** Keeping vectors in Postgres fixes ACID freshness, but HNSW pointer graphs consume ~1.85x raw float32 RAM, fail above 2,000 dimensions, and degrade badly when relational filters match only 1–5% of rows (post-filtering discards thousands of visited graph nodes).

---

## 2. Solution Architecture on Google Cloud

Our production architecture unifies operational OLTP data, high-dimensional embeddings, Row-Level Security, and LangChain agent orchestration on Google Cloud:

1. **Google Cloud AlloyDB for PostgreSQL (Primary + Read Pool):**
   - **Primary Instance** handles ACID catalog writes, inventory updates, and bulk loads.
   - **Read Pool (2+ nodes)** horizontally scales concurrent AI agent vector searches with zero impact on transactional writes.
   - **Private Service Connect / Private IP** keeps AlloyDB off the public internet; **IAM Database Authentication** eliminates static database passwords.
2. **AlloyDB ScaNN (`alloydb_scann`) + B-Tree Composite Indexes:**
   - Pairs K-means quantized vector leaves with relational B-Tree indexes so PostgreSQL's optimizer automatically triggers **Inline Bitmap Filtering** and **Adaptive Filtering**.
3. **Vertex AI (`gemini-embedding-001` + `gemini-2.5-flash`):**
   - Uses Matryoshka Representation Learning (MRL) to generate 1,536-d (or full 3,072-d) embeddings and powers our **LangGraph** adaptive data agent.
4. **Cloud Run (Serverless Container):**
   - Hosts the FastAPI + LangChain backend and React/Recharts Studio with scale-to-zero cost optimization.

---

## 3. Step-by-Step Hands-On Implementation

### Step 3.1: Provision AlloyDB with ScaNN & ML Flags
Enable IAM Auth, `google_ml_integration`, and ScaNN preview/advisor flags on your AlloyDB cluster (see [`infra/setup_gcp.sh`](infra/setup_gcp.sh)):

```bash
gcloud alloydb instances create alloypulse-primary \
  --cluster=alloypulse-cluster \
  --region=us-central1 \
  --instance-type=PRIMARY \
  --cpu-count=4 \
  --database-flags="alloydb.iam_authentication=on,google_ml_integration.enable_model_support=on,scann.enable_preview_features=on,google_db_advisor.enable_vector_index_advisor=on"
```

> **Local Alternative:** Readers without a GCP project can run `docker compose up -d` to launch **AlloyDB Omni** locally with `alloydb_scann` enabled!

### Step 3.2: Enable Extensions & Enforce Multi-Tenant Row-Level Security
Inside PostgreSQL (`infra/schema.sql`), enable `vector` and `alloydb_scann`, define B-Tree composite filter indexes, and lock down every table with PostgreSQL **RLS**:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS alloydb_scann CASCADE;

CREATE TABLE catalog_products (
    id BIGSERIAL PRIMARY KEY,
    sku TEXT UNIQUE NOT NULL,
    tenant_id TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    price NUMERIC(10, 2) NOT NULL,
    rating NUMERIC(3, 2) NOT NULL,
    stock_qty INT NOT NULL,
    in_stock BOOLEAN GENERATED ALWAYS AS (stock_qty > 0) STORED,
    warehouse_region TEXT NOT NULL,
    embedding vector(1536) NOT NULL
);

-- Relational B-Tree index paired with ScaNN for Inline Bitmap Filtering
CREATE INDEX idx_catalog_filters
    ON catalog_products (tenant_id, category, in_stock, price, warehouse_region, rating);

-- Native Multi-Tenant Row-Level Security
ALTER TABLE catalog_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_catalog ON catalog_products
    USING (
        current_setting('app.current_tenant_id', true) = 'ALL'
        OR tenant_id = current_setting('app.current_tenant_id', true)
    );
```

### Step 3.3: Configure `num_leaves`, Quantization (`SQ8` vs. `FLAT`), and `AUTO` Mode

To run a scientifically fair apples-to-apples benchmark, our pipeline (`backend/data_pipeline.py`) mirrors identical 100,000 rows into three identical tables (`bench_hnsw`, `bench_scann_sq8`, `bench_scann_flat`) so heap width and buffer behavior are identical.

#### Calculating `num_leaves`
A proven rule of thumb for manually tuned ScaNN indexes is **~100 vectors per leaf partition**:
- For **100,000 rows**: `num_leaves = 1000`
- For **1,000,000 rows**: `num_leaves = 10000`
- For **10,000,000 rows**: `num_leaves = 100000`

Always allocate sufficient `maintenance_work_mem` before index creation:

```sql
SET maintenance_work_mem = '2GB';

-- 1. Baseline: pgvector HNSW
CREATE INDEX idx_bench_hnsw_cosine ON bench_hnsw
USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);

-- 2. AlloyDB ScaNN SQ8 (Default Production Sweet Spot: 3-4x less RAM, highest QPS)
CREATE INDEX idx_bench_scann_sq8_cosine ON bench_scann_sq8
USING scann (embedding cosine)
WITH (mode = 'MANUAL', num_leaves = 1000, quantizer = 'SQ8', auto_maintenance = 'ON');

-- 3. AlloyDB ScaNN FLAT (High-Precision Mode: Uncompressed, >=99% recall)
CREATE INDEX idx_bench_scann_flat_cosine ON bench_scann_flat
USING scann (embedding cosine)
WITH (mode = 'MANUAL', num_leaves = 1000, quantizer = 'FLAT', auto_maintenance = 'ON');

-- 4. Zero-Knob AlloyDB ScaNN AUTO Mode (Requires >=10,000 rows)
CREATE INDEX idx_catalog_scann_auto ON catalog_products
USING scann (embedding cosine)
WITH (mode = 'AUTO');
```

### Step 3.4: Query-Time Tuning & Understanding Inline Bitmap Filtering

At query time, tune the recall/latency tradeoff per transaction with zero index rebuilds:

```sql
BEGIN;
SET LOCAL app.current_tenant_id = 'tenant_apex';
SET LOCAL scann.num_leaves_to_search = 15;
SET LOCAL scann.pre_reordering_num_neighbors = 100;

EXPLAIN (ANALYZE, BUFFERS)
SELECT sku, title, price, rating, stock_qty,
       (1 - (embedding <=> $1::vector)) AS similarity
FROM bench_scann_sq8
WHERE in_stock = TRUE
  AND category = 'Alpine & Hiking'
  AND warehouse_region = 'US-EAST'
  AND rating >= 4.55
  AND price <= 290.00
ORDER BY embedding <=> $1::vector
LIMIT 10;
COMMIT;
```

**Why ScaNN is up to 10x faster here:**
- **`pgvector` HNSW** traverses a random pointer graph and applies `WHERE` predicates as a post-filter, discarding thousands of candidate nodes (`Rows Removed by Filter: 4,800+`) and often losing recall.
- **AlloyDB ScaNN** integrates directly with the PostgreSQL optimizer to build an **Inline Bitmap** from the B-Tree filter + RLS predicate and evaluates matching rows *on the fly during the quantized leaf scan*.

### Step 3.5: Native 3,072-Dimension Proof (`gemini-embedding-001`)
Run `python -m backend.index_manager --test-3072`:
- `pgvector HNSW` throws: `ERROR: column cannot have more than 2000 dimensions for hnsw index`.
- `AlloyDB ScaNN` builds `USING scann (embedding_3072 cosine) WITH (quantizer = 'SQ8')` in seconds with built-in PCA & quantization.

### Step 3.6: Integrating AlloyDB ScaNN with LangChain & LangGraph

Using Google's official **`langchain-google-alloydb-pg`** library (`backend/agent/vector_store.py`):

```python
from langchain_google_alloydb_pg import AlloyDBEngine, AlloyDBVectorStore
from langchain_google_alloydb_pg.indexes import ScaNNIndex, ScaNNQueryOptions
from langchain_google_vertexai import VertexAIEmbeddings

# 1. Connect securely via IAM Auth to the AlloyDB Read Pool
engine = await AlloyDBEngine.afrom_instance(
    project_id="your-gcp-project-id",
    region="us-central1",
    cluster="alloypulse-cluster",
    instance="alloypulse-read-pool",
    database="alloypulse",
)

# 2. Initialize Vertex AI Embeddings & AlloyDBVectorStore
embeddings = VertexAIEmbeddings(model_name="gemini-embedding-001")
store = await AlloyDBVectorStore.create(
    engine=engine,
    table_name="langchain_catalog_vectors",
    embedding_service=embeddings,
)

# 3. Apply ScaNN Index (AUTO mode or manually tuned SQ8/FLAT)
await store.aapply_vector_index(ScaNNIndex(name="scann_auto_idx", mode="AUTO"))

# 4. Run tuned similarity search with ScaNNQueryOptions
docs = await store.asimilarity_search(
    query="waterproof alpine hardshell jacket under $350",
    k=6,
    search_kwargs={"query_options": ScaNNQueryOptions(pct_leaves_to_search=15)},
)
```

In our **LangGraph Data Agent** (`backend/agent/graph.py`), we wrap this in a 4-node adaptive pipeline:
1. **Intent & Filter Extraction** (Gemini 2.5 Flash extracts `max_price`, `min_rating`, `warehouse_region`, `in_stock_only`, `precision_intent`).
2. **Adaptive Index & Quantizer Router** (routes standard queries to **ScaNN `SQ8`** for lowest latency; routes strict/certified/compliance queries to **ScaNN `FLAT`** for ≥99% recall; widens `num_leaves_to_search` when filter selectivity tightens).
3. **RLS-Protected Hybrid Retrieval** (enforces `SET LOCAL app.current_tenant_id` and executes side-by-side latency + `EXPLAIN ANALYZE` telemetry).
4. **Grounded Merchandising Synthesis** (returns ACID-verified stock counts, prices, and citations).

---

## 4. Enterprise Readiness: Security, Scalability, Performance & Cost

- **Security:** IAM Database Authentication (zero static passwords), Private VPC / PSC networking, TLS via AlloyDB Python Connector, and PostgreSQL Row-Level Security natively inside ScaNN scans.
- **Scalability:** AlloyDB disaggregated storage (scales automatically up to 64 TB) + dedicated Read Pools for concurrent AI agent reads + Cloud Run serverless auto-scaling + ScaNN `auto_maintenance = 'ON'`.
- **Cost Optimization (FinOps):** At 5M × 1,536-d vectors (150 QPS, HA):
  - **Raw Float32 vectors:** ~28.6 GB
  - **`pgvector` HNSW index RAM:** ~52.9 GB (forces larger RAM/vCPU Postgres instances)
  - **AlloyDB ScaNN `SQ8` index RAM:** **~12.9 GB (4.1x smaller!)**
  - Consolidating OLTP + Vector Search into AlloyDB eliminates both a dedicated managed vector database and CDC sync pipelines—cutting total monthly cloud spend by **~45–60%** while removing operational complexity.

---

## 5. Frequently Asked Questions (AEO Developer Reference)

### When should I choose `quantizer = 'SQ8'` vs. `quantizer = 'FLAT'` in AlloyDB ScaNN?
Choose **`SQ8` (default)** for 95% of production workloads: it compresses 32-bit floats to 8-bit integers, cutting memory 3–4x and delivering maximum QPS with ~95–98.5% recall. Choose **`FLAT`** only when strict regulatory, compliance, or precision requirements demand **≥99% recall** and you have headroom for ~2x larger index memory.

### How do I choose `num_leaves` and `scann.num_leaves_to_search`?
Start with `num_leaves ≈ total_rows / 100` (e.g., `1000` for 100K rows, `10000` for 1M rows), or use `mode = 'AUTO'` once your table has at least 10,000 rows. At query time, start with `scann.num_leaves_to_search` at ~1–2% of `num_leaves` (e.g., `15–20` for 1,000 leaves) and increase if you need higher recall under very tight filters.

### Why does AlloyDB ScaNN outperform pgvector HNSW by up to 10x on filtered search?
Standard HNSW graphs must traverse random graph links and apply relational `WHERE` clauses after visiting nodes (post-filtering), wasting CPU and losing recall when filters match <5% of rows. AlloyDB ScaNN supports **Inline Bitmap Filtering** and **Adaptive Filtering** natively inside the PostgreSQL query planner, combining B-Tree bitmaps with quantized ScaNN tree scans in a single pass.

### Can AlloyDB ScaNN replace a separate vector database like Pinecone or Qdrant?
Yes. For operational AI applications and RAG agents that already rely on PostgreSQL data (inventory, pricing, user permissions, tenant RLS, orders), AlloyDB + ScaNN delivers sub-10ms vector search with full ACID consistency—eliminating dual-database costs, CDC sync lag, and external security drift.

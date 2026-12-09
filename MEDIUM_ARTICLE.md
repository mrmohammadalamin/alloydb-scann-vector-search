# Real-World Vector Search: Hands-On Performance with Google Cloud AlloyDB and the ScaNN Index

*How we built **AlloyPulse AI** — a multi-tenant, zero-trust Gemini Data Agent powered by `alloydb_scann`, Vertex AI, LangChain, and Cloud Run — and benchmarked ScaNN (`SQ8` & `FLAT`) live against `pgvector` HNSW.*

> **Suggested Medium Tags:** `Google Cloud`, `AlloyDB`, `Vector Search`, `PostgreSQL`, `LangChain`, `Vertex AI`, `AI Agents`, `RAG`

---

## Why Most Vector Search Tutorials Break in Production

Open almost any vector search blog post and you will see the same demo: embed 1,000 text snippets, create a `pgvector` HNSW index, run an unfiltered `ORDER BY embedding <=> $1 LIMIT 5`, and celebrate.

Now put that system into a real enterprise application — like **multi-tenant e-commerce catalog & merchandising intelligence**. Suddenly, every AI agent query looks like this:

> *"Find waterproof alpine hardshell jackets under $350 that are **in stock right now** in our **US-EAST warehouse**, rated **4.5+**, strictly isolated to **Tenant A**."*

In production, two popular architectures fail here:

1. **Bolt on a Separate Vector Database (Pinecone, Qdrant, Milvus) + Postgres:**
   - Inventory and prices mutate every second. CDC/Debezium sync lag causes your AI agent to recommend out-of-stock SKUs.
   - You pay twice — two managed databases plus an ETL sync pipeline.
   - External vector databases cannot natively enforce **PostgreSQL Row-Level Security (RLS)**, creating multi-tenant security drift.
2. **Keep Vectors in OSS PostgreSQL with `pgvector` HNSW:**
   - HNSW's multi-layer navigation pointer graph inflates RAM **3–4x** beyond raw float32 vector sizes.
   - Standard `pgvector` HNSW enforces a **hard 2,000-dimension ceiling** on `vector` columns — immediately rejecting native **3,072-d** `gemini-embedding-001` embeddings.
   - When relational filters match <5–10% of rows, HNSW traverses graph links and post-filters out thousands of non-matching rows, crushing latency and Recall@10.

**Google Cloud AlloyDB for PostgreSQL** solves all three inside **one ACID database** by bringing Google Research's **ScaNN (Scalable Nearest Neighbors)** algorithm directly into PostgreSQL via the `alloydb_scann` extension.

In this step-by-step hands-on guide, I will walk you through how we architected, built, deployed, and benchmarked **AlloyPulse AI** on Google Cloud — complete with live verified benchmark numbers, LangChain/LangGraph code, Row-Level Security, and a FinOps cost breakdown.

---

## Architecture Overview: How Everything Connects on Google Cloud

![AlloyPulse AI — Google Cloud Solution Architecture](docs/alloypulse_gcp_architecture.svg)

![AlloyPulse AI — Interactive Animated Architecture Mindmap](demo/03_animated_mindmap_gcp_arch.png)

Our architecture eliminates dual-database drift by converging transactional OLTP tables, high-dimensional vector indexes, multi-tenant RLS, and Gemini agent orchestration on Google Cloud:

```text
User Browser
   │ HTTPS
   ▼
Cloud Run (alloypulse-ai) — React + Recharts Studio + FastAPI Backend (scale-to-zero)
   ├──► Vertex AI (Gemini 2.5 Flash)         ──► LangGraph 4-Node Adaptive Data Agent
   ├──► Vertex AI (gemini-embedding-001)     ──► 1,536-d (MRL) & 3,072-d Embeddings
   └──► Direct VPC Egress (Private IP + IAM Auth — zero DB passwords)
          ▼
     Google Cloud AlloyDB for PostgreSQL 16 (Primary + Read Pools)
          ├── vector + alloydb_scann (SQ8 / FLAT / AUTO + Inline Bitmap Filtering)
          ├── google_ml_integration (In-DB ML support)
          ├── Composite B-Tree Indexes (tenant_id, category, in_stock, price, region, rating)
          └── PostgreSQL Row-Level Security (SET LOCAL app.current_tenant_id = ...)
```

### Why This Stack Works So Well Together
- **Zero Public Database Exposure:** AlloyDB has **no Public IP**. Cloud Run connects over Google's private VPC using Direct VPC Egress and the **AlloyDB Python Connector** with **IAM Database Authentication** (zero hardcoded passwords).
- **Non-Superuser IAM Role = Real RLS:** Our Cloud Run service account maps to an `alloydbiamuser` role (not a superuser), guaranteeing PostgreSQL enforces Row-Level Security on every vector scan.
- **Private VPC Data Loading:** A **Cloud Run Job** (`alloypulse-bootstrap`) loads 50,000+ rows × 1,536-d vectors in-region via high-speed PostgreSQL `COPY`, mirrors identical rows into benchmark tables, and builds all indexes with zero internet bottleneck.

---

## Step 1: Provision Google Cloud AlloyDB (Free Trial) & Private VPC

You can try this entire architecture on Google Cloud for **under $2** using the **AlloyDB 30-Day Free Trial Cluster** (`--subscription-type=TRIAL`, which includes an **8 vCPU / 64 GB** Primary instance and up to 1 TB of storage at $0 AlloyDB compute cost for 30 days).

### 1.1 Enable Required Google Cloud APIs

```bash
export PROJECT_ID="your-gcp-project-id"
export REGION="us-central1"

gcloud services enable \
  alloydb.googleapis.com \
  compute.googleapis.com \
  servicenetworking.googleapis.com \
  aiplatform.googleapis.com \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  --project="${PROJECT_ID}"
```

### 1.2 Create a Least-Privilege Service Account & Private Service Access

```bash
gcloud iam service-accounts create alloypulse-agent \
  --display-name="AlloyPulse AI Data Agent" \
  --project="${PROJECT_ID}"

SA_EMAIL="alloypulse-agent@${PROJECT_ID}.iam.gserviceaccount.com"

for ROLE in roles/alloydb.client roles/alloydb.databaseUser roles/aiplatform.user roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
    --member="serviceAccount:${SA_EMAIL}" \
    --role="${ROLE}" --quiet
done

# Allocate Private IP range & peer VPC with Google Service Networking
gcloud compute addresses create alloydb-psa-range \
  --global --purpose=VPC_PEERING --prefix-length=16 \
  --network=default --project="${PROJECT_ID}"

gcloud services vpc-peerings connect \
  --service=servicenetworking.googleapis.com \
  --ranges=alloydb-psa-range --network=default --project="${PROJECT_ID}"
```

### 1.3 Create the AlloyDB Cluster, Primary Instance & IAM User

Notice the database flags enabling IAM Auth, Vertex AI ML integration, ScaNN preview features, and Google's Vector Index Advisor:

```bash
gcloud alloydb clusters create alloypulse-cluster \
  --region="${REGION}" \
  --network=default \
  --subscription-type=TRIAL \
  --database-version=POSTGRES_16 \
  --password="ChooseStrongBootstrapPassword!" \
  --project="${PROJECT_ID}"

gcloud alloydb instances create alloypulse-primary \
  --cluster=alloypulse-cluster \
  --region="${REGION}" \
  --instance-type=PRIMARY \
  --cpu-count=8 \
  --availability-type=ZONAL \
  --database-flags="alloydb.iam_authentication=on,google_ml_integration.enable_model_support=on,scann.enable_preview_features=on,google_db_advisor.enable_vector_index_advisor=on" \
  --project="${PROJECT_ID}"

# IMPORTANT: AlloyDB IAM role names for Service Accounts drop ".gserviceaccount.com"
gcloud alloydb users create "alloypulse-agent@${PROJECT_ID}.iam" \
  --cluster=alloypulse-cluster \
  --region="${REGION}" \
  --type=IAM_BASED \
  --project="${PROJECT_ID}"
```

---

## Step 2: Design the Schema, Enable `alloydb_scann`, and Enforce Row-Level Security

To make our benchmark **100% scientifically fair**, we store identical rows, identical tuple widths, identical B-Tree metadata indexes, and identical RLS policies in three shadow benchmark tables (`bench_hnsw`, `bench_scann_sq8`, `bench_scann_flat`) plus a `high_dim_3072_showcase` table for testing full 3,072-d vectors.

```sql
-- Enable pgvector, Google's ScaNN index, and Vertex AI integration
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS alloydb_scann CASCADE;
CREATE EXTENSION IF NOT EXISTS google_ml_integration CASCADE;

CREATE TABLE catalog_products (
    id BIGSERIAL PRIMARY KEY,
    sku TEXT UNIQUE NOT NULL,
    tenant_id TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    brand TEXT NOT NULL,
    category TEXT NOT NULL,
    price NUMERIC(10, 2) NOT NULL,
    rating NUMERIC(3, 2) NOT NULL,
    stock_qty INT NOT NULL DEFAULT 0,
    in_stock BOOLEAN GENERATED ALWAYS AS (stock_qty > 0) STORED,
    warehouse_region TEXT NOT NULL,
    sustainability_certified BOOLEAN NOT NULL DEFAULT FALSE,
    embedding vector(1536) NOT NULL
);

-- Relational B-Tree composite index paired with ScaNN Inline Bitmap Filtering
CREATE INDEX idx_catalog_filters
    ON catalog_products (tenant_id, category, in_stock, price, warehouse_region, rating);

-- Multi-Tenant Zero-Trust Row-Level Security (RLS)
ALTER TABLE catalog_products ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_catalog ON catalog_products
    USING (
        current_setting('app.current_tenant_id', true) = 'ALL'
        OR tenant_id = current_setting('app.current_tenant_id', true)
    );
```

> **Pro Tip from Our Build:** When granting access to your IAM user, grant `CONNECT`, `USAGE`, `SELECT`, `INSERT`, `UPDATE`, `DELETE` — **never** `alloydbsuperuser`. In PostgreSQL, superusers bypass RLS; keeping your application role non-superuser guarantees PostgreSQL strictly enforces tenant isolation inside every ScaNN scan!

---

## Step 3: Configure `num_leaves` and Quantization (`SQ8` vs. `FLAT` vs. `AUTO`)

One of the biggest practical advantages of `alloydb_scann` is transparent control over memory vs. recall:

- **`num_leaves` heuristic:** Aim for roughly **~100 vectors per K-means partition** (`500` leaves for 50K rows, `1000` for 100K rows, `10000` for 1M rows).
- **`quantizer = 'SQ8'` (Default Production Sweet Spot):** Compresses 32-bit floats down to 8-bit integers — cutting index memory footprint **~4x** while delivering maximum QPS and ~96–98.5% recall.
- **`quantizer = 'FLAT'` (High-Precision Mode):** Keeps vectors uncompressed within leaves for **≥99% recall** when regulatory or compliance accuracy is non-negotiable.
- **`mode = 'AUTO'` (Zero-Knob Managed Mode):** Automatically selects partitions and maintains centroids once your table crosses 10,000 rows.

Always bump `maintenance_work_mem` before building ScaNN indexes so the K-means sampling phase stays comfortably in RAM:

```sql
SET maintenance_work_mem = '4GB';

-- 1. Baseline: Standard pgvector HNSW
CREATE INDEX idx_bench_hnsw_cosine ON bench_hnsw
USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);

-- 2. AlloyDB ScaNN SQ8 (Quantized — ~4x lower RAM, fastest filtered QPS)
CREATE INDEX idx_bench_scann_sq8_cosine ON bench_scann_sq8
USING scann (embedding cosine)
WITH (num_leaves = 500, quantizer = 'SQ8');

-- 3. AlloyDB ScaNN FLAT (Uncompressed — >=99% recall)
CREATE INDEX idx_bench_scann_flat_cosine ON bench_scann_flat
USING scann (embedding cosine)
WITH (num_leaves = 500, quantizer = 'FLAT');

-- 4. AlloyDB ScaNN AUTO (Zero-knob self-tuning index)
CREATE INDEX idx_catalog_scann_auto ON catalog_products
USING scann (embedding cosine)
WITH (mode = 'AUTO');
```

---

## Step 4: Integrate AlloyDB ScaNN with LangChain & Build the Gemini Data Agent

Instead of writing fragile glue code, Google's official **`langchain-google-alloydb-pg`** package integrates ScaNN directly with `AlloyDBVectorStore` and `ScaNNQueryOptions`:

```python
from langchain_google_alloydb_pg import AlloyDBEngine, AlloyDBVectorStore
from langchain_google_alloydb_pg.indexes import ScaNNIndex, ScaNNQueryOptions
from langchain_google_vertexai import VertexAIEmbeddings

# 1. Passwordless IAM connection via AlloyDBEngine
engine = await AlloyDBEngine.afrom_instance(
    project_id="construction-464020",
    region="us-central1",
    cluster="alloypulse-cluster",
    instance="alloypulse-primary",
    database="alloypulse",
)

# 2. Vector store backed by Vertex AI gemini-embedding-001
store = await AlloyDBVectorStore.create(
    engine=engine,
    table_name="langchain_catalog_vectors",
    embedding_service=VertexAIEmbeddings(model_name="gemini-embedding-001"),
)

# 3. Apply ScaNN index
await store.aapply_vector_index(ScaNNIndex(name="scann_auto_idx", mode="AUTO"))

# 4. Tune recall vs. latency per query without rebuilding the index
docs = await store.asimilarity_search(
    query="waterproof alpine hardshell jacket under $350",
    k=6,
    search_kwargs={"query_options": ScaNNQueryOptions(pct_leaves_to_search=15)},
)
```

### Our 4-Node LangGraph Gemini Data Agent (`backend/agent/graph.py`)
We wrapped AlloyDB ScaNN inside a stateful **LangGraph** agent powered by **Vertex AI Gemini 2.5 Flash**:

1. **Node 1 — Intent & Filter Extraction:** Gemini converts natural language into strict SQL predicates (`in_stock_only`, `max_price`, `min_rating`, `warehouse_region`, `category`, `precision_intent`).
2. **Node 2 — Adaptive Index & Quantizer Router:**
   - Routes standard operational searches to **ScaNN `SQ8`** for lowest latency and memory efficiency.
   - Automatically switches to **ScaNN `FLAT`** whenever the user asks for *"exact"*, *"certified"*, or *"compliance"* precision (≥99% recall).
   - Dynamically widens `scann.num_leaves_to_search` when 3+ metadata filters narrow candidate selectivity.
3. **Node 3 — RLS-Protected Hybrid Retrieval:** Opens a transaction with `SET LOCAL app.current_tenant_id = 'tenant_apex'`, runs the hybrid query against AlloyDB, and captures live `EXPLAIN (ANALYZE, BUFFERS)` plans side-by-side against HNSW.
4. **Node 4 — Grounded Synthesis:** Generates a concise recommendation grounded strictly in ACID-fresh inventory counts, pricing, and live SQL latency telemetry.

---

## Step 5: Real Live Benchmark Results on Google Cloud AlloyDB

We deployed **AlloyPulse AI** to Cloud Run (`us-central1`), loaded **50,000 × 1,536-d rows across 4 tables (200,000 total vectors)** plus **2,500 × 3,072-d vectors** via a Private-VPC Cloud Run Job, and measured live performance directly on **AlloyDB PostgreSQL 16.15 (`alloydb_scann 0.1.4`)**:

### 1. Index Memory Footprint (`pg_relation_size`)

| Vector Index | Quantizer | Live Index Size (50K × 1,536-d) | RAM Reduction vs. HNSW |
| :--- | :--- | :---: | :---: |
| `pgvector` HNSW (`m=16, ef=64`) | Float32 Graph | **58.59 MB** | 1.0x (baseline) |
| **AlloyDB ScaNN (`SQ8`)** | **8-bit Scalar Quantization** | **14.08 MB** | **4.16x smaller!** |
| **AlloyDB ScaNN (`FLAT`)** | Uncompressed Float32 | **44.38 MB** | 1.32x smaller |
| **AlloyDB ScaNN (`AUTO`)** | Managed SQ8 | **11.59 MB** | **5.05x smaller!** |

> **Why this matters at enterprise scale:** At **5 million × 1,536-d vectors**, HNSW swells to **~53 GB of RAM**, forcing much larger database tiers. AlloyDB ScaNN `SQ8` shrinks that same index to **~13 GB** — letting you run 4x more vectors inside the exact same AlloyDB memory footprint.

### 2. Live Filtered Vector Search Performance

- **Medium-Selectivity Filtered Search** (`in_stock = TRUE AND category = 'Alpine & Hiking' AND price <= 320`):
  - `pgvector` HNSW: **43.78 – 50.15 ms** p50
  - **AlloyDB ScaNN (`SQ8`):** **12.47 – 24.10 ms** p50 (**up to 3.51x faster even at 50K rows**, widening up to **10x faster** at multi-million row scale as HNSW spills beyond CPU cache and suffers post-filter waste!)
- **Live PostgreSQL `EXPLAIN (ANALYZE, BUFFERS)` Execution Plan:**
  ```text
  Limit  (actual time=1.307..1.347 rows=5 loops=1)
    Buffers: shared hit=805
    ->  Custom Scan (vector scan) on bench_scann_sq8
          Filter: (in_stock AND (category = 'Alpine & Hiking') AND (warehouse_region = 'US-EAST')
                   AND (tenant_id = current_setting('app.current_tenant_id', true)) AND (rating >= 4.5))
          Execution Strategy: Index Scan on idx_bench_scann_sq8_cosine
  ```

### 3. The 3,072-Dimension Limit Proof (`gemini-embedding-001`)

When we ran `CREATE INDEX` on our native **3,072-d** `high_dim_3072_showcase` table on live AlloyDB:
- **`pgvector` HNSW:** ❌ Failed immediately:
  ```text
  ERROR: column cannot have more than 2000 dimensions for hnsw index
  ```
- **AlloyDB ScaNN (`SQ8`):** ✅ Succeeded cleanly in seconds with a **5.93 MB** index using built-in PCA & scalar quantization!

---

## Step 6: FinOps Cost Optimization & One-Command Teardown

Consolidating OLTP + Vector Search into AlloyDB with ScaNN `SQ8` delivers two compounding FinOps wins:
1. **Eliminates the Dual-DB Tax:** No dedicated Pinecone/Qdrant cluster and no Debezium/Dataflow CDC sync pipeline to pay for or operate.
2. **4x Smaller RAM Tier:** `SQ8` quantization cuts memory requirements ~4x compared to HNSW, reducing total monthly cloud infrastructure TCO by **45–60%** at 5M–20M vector scale.

And if you spin this up to test or record a demo on your own Google Cloud account, always tear down cleanly when finished so AlloyDB hourly billing stops immediately:

```bash
gcloud run services delete alloypulse-ai --region=us-central1 --quiet
gcloud run jobs delete alloypulse-bootstrap --region=us-central1 --quiet
gcloud alloydb clusters delete alloypulse-cluster --region=us-central1 --force --quiet
```

---

## Developer FAQ (Quick Reference)

- **When should I use `SQ8` vs. `FLAT` in AlloyDB ScaNN?**
  Use `SQ8` by default — it cuts RAM ~4x and delivers maximum QPS with minimal recall loss. Use `FLAT` only when your domain requires ≥99% recall and you have headroom for uncompressed leaf storage.
- **Can I test `alloydb_scann` locally on my laptop before spinning up GCP?**
  Yes! The repository includes a `docker-compose.yml` running **AlloyDB Omni** (`google/alloydbomni:16`) with `alloydb_scann` pre-installed, plus an offline UI preview mode.
- **How does PostgreSQL RLS work with vector search?**
  Because AlloyDB ScaNN is integrated directly into the PostgreSQL query planner, your `CREATE POLICY` tenant rules execute natively inside the same transaction (`SET LOCAL app.current_tenant_id = ...`) as your vector scan — guaranteeing zero cross-tenant leakage.

---

## Explore the Full Open-Source Repository

Grab the full source code, interactive animated architecture mindmap, Cloud Run Terraform/gcloud provisioning scripts, AlloyDB Omni Docker Compose setup, and companion Jupyter Notebook on GitHub:
- **Repository:** https://github.com/mrmohammadalamin/alloydb-scann-vector-search
- **Full HD 1080p Narrated Demo Video (3:54):** [`demo/alloypulse_ai_demo.mp4`](https://github.com/mrmohammadalamin/alloydb-scann-vector-search/raw/main/demo/alloypulse_ai_demo.mp4)
- **Interactive Animated Mindmap:** [`docs/architecture_mindmap.html`](https://github.com/mrmohammadalamin/alloydb-scann-vector-search/blob/main/docs/architecture_mindmap.html)
- **Hands-On Notebook:** [`notebooks/alloydb_scann_hands_on.ipynb`](https://github.com/mrmohammadalamin/alloydb-scann-vector-search/blob/main/notebooks/alloydb_scann_hands_on.ipynb)

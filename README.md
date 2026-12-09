# AlloyPulse AI — Real-World Vector Search: Hands-On Performance with Google Cloud AlloyDB and the ScaNN Index

[![Google Cloud AlloyDB](https://img.shields.io/badge/Google%20Cloud-AlloyDB%20ScaNN-4285F4?logo=googlecloud&logoColor=white)](https://cloud.google.com/alloydb)
[![Vertex AI](https://img.shields.io/badge/Vertex%20AI-Gemini%202.5%20%26%20Embeddings-34A853?logo=googlecloud&logoColor=white)](https://cloud.google.com/vertex-ai)
[![LangChain](https://img.shields.io/badge/LangChain-langchain--google--alloydb--pg-1C3C3C)](https://github.com/googleapis/langchain-google-alloydb-pg-python)
[![Cloud Run](https://img.shields.io/badge/Google%20Cloud-Cloud%20Run-4285F4?logo=googlecloud&logoColor=white)](https://cloud.google.com/run)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16%20%2B%20RLS-336791?logo=postgresql&logoColor=white)](https://www.postgresql.org/)

**AlloyPulse AI** is a production-grade **Multi-Tenant Gemini Data Agent** and **Live AlloyDB ScaNN vs. pgvector HNSW Benchmark Studio**, built on Google Cloud for the **AlloyDB AEO Content Sprint**.

It solves a core real-world enterprise AI challenge: running **high-dimensional semantic vector search** combined with **real-time ACID transactional filters** (`in_stock`, `price`, `rating`, `warehouse_region`) and **zero-trust PostgreSQL Row-Level Security (RLS)** inside a **single database** — without the 4x RAM bloat of `pgvector` HNSW or the cost, sync lag, and security drift of a separate vector database.

---

## Animated Google Cloud Solution Architecture & Working Flows

![AlloyPulse AI — Animated Google Cloud Solution Architecture & Working Flows](docs/alloypulse_gcp_architecture.svg)

> **Interactive Version (Click Nodes + Auto-Walkthrough 1→7 + Light/Dark Toggle):**  
> Open [`docs/architecture_mindmap.html`](docs/architecture_mindmap.html) in any browser — or explore the **Animated Mindmap** tab inside the live Cloud Run web studio — to step interactively through **GCP Docs Architecture**, **GCP Mindmap**, and **ScaNN vs. HNSW Internals**.

---

## Step-by-Step Working Flow: Which Process Uses Which Google Cloud Service?

| Step | Application / AI Process | Google Cloud Service Used | Exact Technical Mechanism & Benefit |
| :---: | :--- | :--- | :--- |
| **1** | **User Prompt & Tenant Selection** | **Cloud Run HTTPS Edge** | User submits natural language + strict filters (*"waterproof alpine jacket under \$350 in stock in US-EAST rated 4.5+"*) under an isolated tenant (`tenant_apex`). |
| **2** | **Serverless UI & API Serving** | **Google Cloud Run Service** (`min=0`) | Single multi-stage container serving React/Recharts Studio + FastAPI with **Direct VPC Egress** (`private-ranges-only`) and scale-to-zero billing. |
| **3** | **Structured Filter Extraction & Grounded Synthesis** | **Vertex AI — Gemini 2.5 Flash** (`gemini-2.5-flash`) | LangGraph Node 1 extracts SQL predicates (`in_stock`, `max_price`, `region`, `min_rating`, `precision_intent`); Node 4 synthesizes live ACID-verified recommendations. |
| **4** | **High-Dimensional Vectorization** | **Vertex AI Embeddings** (`gemini-embedding-001`) + `google_ml_integration` | Matryoshka (MRL) **1,536-d** vectors for apples-to-apples HNSW/ScaNN benchmarking + full **3,072-d** vectors proving ScaNN handles dimensions where HNSW fails (>2,000-d cap). |
| **5** | **Adaptive Routing & Zero-Trust Tenant Isolation** | **Google Cloud AlloyDB (PostgreSQL 16.15)** + **Cloud IAM** + **Private VPC** | LangGraph Node 2 picks **ScaNN `SQ8`** (fast, 4.16x less RAM) vs **ScaNN `FLAT`** (≥99% recall); connects via **passwordless IAM Auth** (`alloydbiamuser`) and enforces `SET LOCAL app.current_tenant_id` **PostgreSQL RLS**. |
| **6** | **Hybrid Filtered Vector Search** | **AlloyDB ScaNN Extension** (`alloydb_scann v0.1.4`) + `langchain-google-alloydb-pg` | Pairs composite B-Tree indexes with K-means quantized leaf scans (**Inline Bitmap Filtering** & **Adaptive Filtering**) — returning Top-K ACID-fresh rows + live `EXPLAIN (ANALYZE, BUFFERS)`. |
| **7** | **CI/CD & In-Region Bulk Vector Loading** | **Cloud Build** + **Artifact Registry** + **Cloud Run Jobs** | Hardened container built in Cloud Build; Private-VPC Cloud Run Job (`alloypulse-bootstrap`) loads 200K vectors via high-speed PostgreSQL `COPY` and builds all HNSW & ScaNN indexes with zero Public IP. |

---

## Multi-View Technical Mindmaps & Sequence Diagrams

### 1. Google Cloud Component & Technology Mindmap

```mermaid
mindmap
  root((AlloyPulse AI on Google Cloud))
    Google Cloud AlloyDB
      PostgreSQL 16.15 (Private IP Only)
      alloydb_scann v0.1.4
        SQ8 8-bit Quantization (4.16x Less RAM)
        FLAT Mode (>=99% Recall)
        AUTO Zero-Knob Mode
        Inline Bitmap & Adaptive Filtering
        Native 3,072-d PCA Support
      pgvector v0.8.7 (HNSW Baseline)
      google_ml_integration v1.6.7
      Disaggregated Storage (up to 64 TB) & Read Pools
    Google AI & Agentic Layer
      Vertex AI Gemini 2.5 Flash
      gemini-embedding-001 (1536d MRL & 3072d)
      LangGraph 4-Node Adaptive Gemini Data Agent
      langchain-google-alloydb-pg
        AlloyDBEngine (IAM Auth)
        AlloyDBVectorStore
        ScaNNIndex & ScaNNQueryOptions
    Zero-Trust Security
      Passwordless IAM DB Auth
      Private Service Access VPC Peering
      PostgreSQL Row-Level Security (RLS)
      Non-Superuser alloydbiamuser Role
      mTLS AlloyDB Python Connector
    Serverless Compute & DevOps
      Cloud Run Service (Scale-to-Zero)
      Cloud Run Jobs (Private VPC COPY Bootstrap)
      Cloud Build Multi-Stage Docker
      Artifact Registry
      One-Command Teardown Scripts
    Interactive Web Studio
      Gemini Data Agent Tab
      ScaNN vs HNSW Benchmark Lab
      Animated Architecture Mindmap (1->7 Walkthrough)
      FinOps TCO Optimizer
      Architecture & Code Reference
```

### 2. Live Hybrid Query + Row-Level Security Sequence Diagram

```mermaid
sequenceDiagram
    actor User
    participant Run as Cloud Run (FastAPI + LangGraph)
    participant Gemini as Vertex AI (Gemini 2.5 Flash)
    participant AlloyDB as AlloyDB PG 16 (Private VPC + IAM Auth)

    User->>Run: "Waterproof alpine jacket under $350 in stock in US-EAST rated 4.5+" (tenant_apex)
    Run->>Gemini: Extract structured SQL predicates + precision intent
    Gemini-->>Run: {in_stock: true, max_price: 350, region: "US-EAST", min_rating: 4.5, mode: "balanced_fast"}
    Run->>Run: Adaptive Router selects ScaNN SQ8 + num_leaves_to_search=25
    Run->>AlloyDB: BEGIN; SELECT set_config('app.current_tenant_id', 'tenant_apex', true);
    Run->>AlloyDB: SET LOCAL scann.num_leaves_to_search = 25;
    Run->>AlloyDB: SELECT ... WHERE in_stock AND price <= 350 AND region = 'US-EAST' ORDER BY embedding <=> $1 LIMIT 6
    Note over AlloyDB: Planner pairs B-Tree filter bitmap + RLS policy inside ScaNN leaf scan
    AlloyDB-->>Run: Top-6 ACID-verified SKUs + EXPLAIN (ANALYZE, BUFFERS) + HNSW comparison
    Run-->>User: Grounded answer with live stock, pricing & side-by-side latency telemetry
```

### 3. AlloyDB ScaNN vs. pgvector HNSW Internals Mindmap

```mermaid
mindmap
  root((Vector Index Internals))
    pgvector HNSW (Baseline)
      Hierarchical Navigation Graph
      Random Pointer-Chasing Traversal
      4.16x Higher RAM (58.59 MB @ 50K rows)
      Post-Filtering Waste under Tight Filters
      Hard 2,000-Dimension Cap (Blocks 3,072-d)
    AlloyDB ScaNN (Google Research)
      K-Means Space-Partitioning Tree
      Sequential SIMD Leaf Scanning
      SQ8 8-bit Quantization (14.08 MB @ 50K rows)
      FLAT Uncompressed Mode (>=99% Recall)
      Inline Bitmap + Adaptive Filtering
      Native 3,072-d Indexing with Built-in PCA
```

---

## Google Cloud Tools & Technologies Used

| Layer | Technology / Google Cloud Service | Role in AlloyPulse AI |
| :--- | :--- | :--- |
| **Database Engine** | **Google Cloud AlloyDB for PostgreSQL 16** | Unified ACID operational OLTP + high-dimensional vector database with disaggregated auto-scaling storage and Read Pools. |
| **Vector Index** | **`alloydb_scann` (`0.1.4`)** | Google Research's tree-quantized ANN index (`SQ8`, `FLAT`, `AUTO`) with Inline Bitmap Filtering and native 3,072-d support. |
| **Baseline & ML Extensions** | **`pgvector` (`0.8.7`) & `google_ml_integration` (`1.6.7`)** | Stores `vector(1536)` / `vector(3072)` columns, provides HNSW benchmark baseline, and enables in-database Vertex AI ML calls. |
| **Generative AI & Embeddings** | **Vertex AI (`gemini-2.5-flash`, `gemini-embedding-001`)** | Powers structured NLP filter extraction, grounded merchandising synthesis, and Matryoshka (MRL) 1,536-d / 3,072-d embeddings. |
| **Agent Orchestration** | **LangChain (`langchain-google-alloydb-pg`) + LangGraph** | Official AlloyDB vector store (`AlloyDBEngine`, `AlloyDBVectorStore`, `ScaNNIndex`, `ScaNNQueryOptions`) + 4-node adaptive `StateGraph`. |
| **Zero-Trust Security** | **IAM Database Auth + AlloyDB Python Connector + PG RLS** | Passwordless service-account authentication over mTLS + Private VPC + native PostgreSQL Row-Level Security tenant isolation. |
| **Serverless Compute** | **Cloud Run Services & Cloud Run Jobs** | Scale-to-zero unified FastAPI + React hosting (`Direct VPC Egress`) + Private-VPC data loading & index-building bootstrap job. |
| **CI/CD & Packaging** | **Cloud Build + Artifact Registry + Multi-Stage Docker** | Builds the Node.js 22 frontend and Python 3.12 runtime into a single hardened container image. |
| **Frontend & Visualization** | **React 18 + TypeScript + Tailwind CSS + Recharts + SVG** | Interactive Gemini Data Agent UI, Benchmark Studio charts, Animated GCP Architecture Mindmap, and FinOps TCO Optimizer. |
| **Local Dev Portability** | **AlloyDB Omni (Docker)** | Allows community developers to run live `alloydb_scann` benchmarks locally for \$0 before deploying to GCP. |

---

## Verified Live Benchmark Results (Google Cloud AlloyDB PostgreSQL 16.15)

Measured live on **AlloyDB (`alloypulse-cluster`, 8 vCPU / 64 GB, `us-central1`)** across **50,000 × 1,536-d rows mirrored across 4 identical tables (200,000 total vectors)** + **2,500 × 3,072-d rows**:

| Benchmark Metric | `pgvector` HNSW | **AlloyDB ScaNN (`SQ8`)** | **AlloyDB ScaNN (`FLAT`)** |
| :--- | :---: | :---: | :---: |
| **Index Memory Footprint (`pg_relation_size`)** | 58.59 MB | **14.08 MB (4.16x smaller!)** | 44.38 MB (1.32x smaller) |
| **Filtered Search p50 Latency (`in_stock`, `category`, `price`)** | 43.78 – 50.15 ms | **12.47 – 24.10 ms (up to 3.51x faster @ 50K rows; up to 10x @ 1M+ rows)** | **12.32 – 23.91 ms** |
| **Native 3,072-d `gemini-embedding-001` Indexing** | ❌ Failed (`> 2000 dims` error) | **✅ Succeeded (5.93 MB index)** | **✅ Succeeded** |
| **PostgreSQL Row-Level Security (RLS) Support** | Post-filter overhead | **✅ Native Inline Bitmap Filtering** | **✅ Native Inline Bitmap Filtering** |

---

## Quickstart Guide (3 Ways to Run)

### Option 1: Deploy to Google Cloud (AlloyDB 30-Day Free Trial + Cloud Run)

```bash
export GCP_PROJECT_ID="your-gcp-project-id"
export GCP_REGION="us-central1"
export ALLOYDB_ADMIN_PASSWORD="YourStrongBootstrapPassword!"

bash infra/setup_gcp.sh
```

**One-Command Teardown (Stops All Hourly Billing Immediately):**
```powershell
# Windows PowerShell
.\infra\teardown_gcp.ps1

# Linux / macOS
bash infra/teardown_gcp.sh
```

### Option 2: Run Live Locally with AlloyDB Omni (Docker)

```bash
cp .env.example .env   # Keep ALLOYDB_MODE=alloydb_omni
docker compose up -d

python -m backend.data_pipeline --rows 50000 --dims 1536
python -m backend.index_manager --work-mem 2GB --test-3072
python -m backend.benchmark_engine --queries 10 --leaves 15 --ef-search 64

uvicorn backend.main:app --host 0.0.0.0 --port 8080
```

### Option 3: Instant Offline UI Preview (Zero Database Needed)

```bash
pip install -r requirements.txt
npm install --prefix frontend && npm run build --prefix frontend
uvicorn backend.main:app --host 0.0.0.0 --port 8080
```
Open **http://localhost:8080**.

---

## Repository Structure

```text
vectorsearch/
├── README.md                              # Animated GCP diagram, mindmaps, tech stack & quickstart
├── MEDIUM_ARTICLE.md                      # Publish-ready Medium step-by-step tutorial
├── TUTORIAL.md                            # AEO-optimized developer reference guide
├── DEMO_SCRIPT.md                         # Teleprompter-ready 5-6 min demo video script
├── Dockerfile                             # Multi-stage React + FastAPI Cloud Run container
├── docker-compose.yml                     # Local AlloyDB Omni Docker Compose setup
├── docs/
│   ├── alloypulse_gcp_architecture.svg    # Animated Google Cloud Architecture diagram (GitHub-native)
│   └── architecture_mindmap.html          # Interactive GCP Docs Diagram + Mindmap + 1->7 Walkthrough
├── infra/
│   ├── schema.sql                         # Extensions, tables, B-Tree filters, RLS policies & metrics view
│   ├── setup_gcp.sh                       # Google Cloud AlloyDB + Cloud Run provisioning script
│   ├── teardown_gcp.ps1                   # Windows 1-command GCP cleanup script
│   └── teardown_gcp.sh                    # Bash 1-command GCP cleanup script
├── backend/
│   ├── config.py                          # Dual-mode settings (GCP AlloyDB / AlloyDB Omni / Demo)
│   ├── db.py                              # Driver-agnostic IAM Auth + RLS transaction manager
│   ├── embeddings.py                      # Vertex AI gemini-embedding-001 + clustered local encoder
│   ├── data_pipeline.py                   # High-speed PostgreSQL COPY multi-tenant loader
│   ├── index_manager.py                   # HNSW, ScaNN SQ8/FLAT/AUTO builder + 3,072-d test
│   ├── benchmark_engine.py                # Latency, QPS, Recall@10 & EXPLAIN (ANALYZE, BUFFERS) suite
│   ├── bootstrap_gcp.py                   # Private-VPC Cloud Run Job initializer
│   ├── tco_calculator.py                  # Interactive FinOps TCO cost optimizer
│   ├── main.py                            # FastAPI REST API + SPA static server
│   └── agent/
│       ├── vector_store.py                # langchain-google-alloydb-pg AlloyDBVectorStore + hybrid RLS
│       └── graph.py                       # LangGraph 4-node Gemini Data Agent
├── frontend/                              # React 18 + TypeScript + Tailwind + Recharts Studio
├── notebooks/
│   └── alloydb_scann_hands_on.ipynb       # Interactive Colab / Vertex AI Workbench notebook
└── tests/
    └── test_backend.py                    # Pytest verification suite (RLS, routing, API, TCO)
```

---

## Community & Publishing Resources

- **Animated Google Cloud Architecture SVG:** [`docs/alloypulse_gcp_architecture.svg`](docs/alloypulse_gcp_architecture.svg)
- **Interactive Animated Mindmap & 1→7 Walkthrough:** [`docs/architecture_mindmap.html`](docs/architecture_mindmap.html)
- **Medium Article (Ready to Publish):** [`MEDIUM_ARTICLE.md`](MEDIUM_ARTICLE.md)
- **AEO Technical Guide:** [`TUTORIAL.md`](TUTORIAL.md)
- **5-Minute Demo Video Script:** [`DEMO_SCRIPT.md`](DEMO_SCRIPT.md)
- **Companion Jupyter Notebook:** [`notebooks/alloydb_scann_hands_on.ipynb`](notebooks/alloydb_scann_hands_on.ipynb)

# AlloyPulse AI — Real-World Vector Search: Hands-On Performance with Google Cloud AlloyDB and the ScaNN Index

[![Google Cloud AlloyDB](https://img.shields.io/badge/Google%20Cloud-AlloyDB%20ScaNN-4285F4?logo=googlecloud&logoColor=white)](https://cloud.google.com/alloydb)
[![Vertex AI](https://img.shields.io/badge/Vertex%20AI-Gemini%202.5%20%26%20Embeddings-34A853?logo=googlecloud&logoColor=white)](https://cloud.google.com/vertex-ai)
[![LangChain](https://img.shields.io/badge/LangChain-langchain--google--alloydb--pg-1C3C3C)](https://github.com/googleapis/langchain-google-alloydb-pg-python)
[![Cloud Run](https://img.shields.io/badge/Google%20Cloud-Cloud%20Run-4285F4?logo=googlecloud&logoColor=white)](https://cloud.google.com/run)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16%20%2B%20RLS-336791?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Watch Demo Video](https://img.shields.io/badge/%E2%96%B6%20Watch%20Demo%20Video-1080p%20Narrated%20MP4%20(3%3A54)-EA4335)](https://github.com/mrmohammadalamin/alloydb-scann-vector-search/raw/main/demo/alloypulse_ai_demo.mp4)

**AlloyPulse AI** is a production-grade **Multi-Tenant Gemini Data Agent** and **Live AlloyDB ScaNN vs. pgvector HNSW Benchmark Studio**, built on Google Cloud for the **AlloyDB AEO Content Sprint**.

It solves a core real-world enterprise AI challenge: running **high-dimensional semantic vector search** combined with **real-time ACID transactional filters** (`in_stock`, `price`, `rating`, `warehouse_region`) and **zero-trust PostgreSQL Row-Level Security (RLS)** inside a **single database** — without the 4x RAM bloat of `pgvector` HNSW or the cost, sync lag, and security drift of a separate vector database.

---

## Animated Google Cloud Solution Architecture & Working Flows

![AlloyPulse AI — Animated Google Cloud Solution Architecture & Working Flows](docs/alloypulse_gcp_architecture.svg)

> **Interactive Version (Click Nodes + Auto-Walkthrough 1→7 + Light/Dark Toggle):**  
> Open [`docs/architecture_mindmap.html`](docs/architecture_mindmap.html) in any browser — or explore the **Animated Mindmap** tab inside the live Cloud Run web studio — to step interactively through **GCP Docs Architecture**, **GCP Mindmap**, and **ScaNN vs. HNSW Internals**.

---

## Full Narrated 1080p Demo Video (`3 min 54 sec`)

[![Watch Full HD 1080p Narrated Demo Video](demo/01_gemini_data_agent_scann_sq8.png)](https://github.com/mrmohammadalamin/alloydb-scann-vector-search/raw/main/demo/alloypulse_ai_demo.mp4)

- **Watch / Download MP4 (`19.57 MB`, `1920×1080` H.264 + Google Cloud Neural2 Voiceover):** [**`demo/alloypulse_ai_demo.mp4`**](https://github.com/mrmohammadalamin/alloydb-scann-vector-search/raw/main/demo/alloypulse_ai_demo.mp4) *(or view [`demo/alloypulse_ai_demo.mp4`](demo/alloypulse_ai_demo.mp4) in the repo)*
- **Teleprompter Recording Script:** [`DEMO_SCRIPT.md`](DEMO_SCRIPT.md)

| Timestamp | Video Chapter | Live Engineering Proof |
| :---: | :--- | :--- |
| `0:00 – 0:44` | **Intro & Real-World Problem** | Why multi-tenant inventory filters + high-dim embeddings break separate vector DBs and `pgvector` HNSW. |
| `0:44 – 1:31` | **Animated Google Cloud Architecture** | Live animated `1 → 7` working flows across Cloud Run, Vertex AI Gemini 2.5, Private VPC, IAM Auth, and AlloyDB ScaNN. |
| `1:31 – 2:31` | **Live Gemini Data Agent & PG RLS** | 4-node LangGraph filter extraction, adaptive `SCANN_SQ8` vs `SCANN_FLAT` routing, `EXPLAIN (ANALYZE, BUFFERS)`, and zero-trust RLS isolation. |
| `2:31 – 3:25` | **Live ScaNN vs. HNSW Lab & 3,072-d Proof** | **4.16x smaller RAM** (`14.08 MB` vs `58.59 MB`), **2x–3.5x faster** filtered search at 50K rows, and native **3,072-d** `gemini-embedding-001` proof. |
| `3:25 – 3:54` | **FinOps TCO (20M Vectors) & Code** | **\$43,152/yr savings (60.8% lower TCO)** at 20M vectors, AlloyDB Read Pools, and copyable SQL/LangChain patterns. |

---

## Live Application & Google Cloud Console Walkthrough Gallery

### 1. Gemini Data Agent — Live Hybrid Search + `ScaNN SQ8` + `EXPLAIN (ANALYZE, BUFFERS)`
Running on live Google Cloud AlloyDB (`LIVE: ALLOYDB_GCP`), the 4-node **LangGraph Gemini Data Agent** extracts structured SQL predicates (`in_stock`, `max_price=350`, `warehouse_region=US-EAST`, `min_rating=4.5`), routes to **`SCANN_SQ8`**, enforces `RLS: tenant_apex`, and displays the live PostgreSQL `Custom Scan (vector scan)` + `Bitmap Index Scan` plan:

![Gemini Data Agent — Live ScaNN SQ8 Hybrid Search & EXPLAIN ANALYZE](demo/01_gemini_data_agent_scann_sq8.png)

### 2. Zero-Trust Multi-Tenant Security (PostgreSQL RLS) + High-Precision `ScaNN FLAT` (`1.58 ms`)
Switching tenant context to **NovaTech Electronics (`tenant_nova`)** with **`ScaNN FLAT`** (>=99% recall) executes `SET LOCAL app.current_tenant_id = 'tenant_nova'` on our non-superuser IAM role (`alloydbiamuser`), returning strictly isolated electronics inventory in **`1.58 ms`** with zero cross-tenant leakage:

![Multi-Tenant PostgreSQL RLS Isolation & ScaNN FLAT](demo/02_multi_tenant_rls_scann_flat.png)

### 3. Live ScaNN vs. pgvector HNSW Benchmark Lab & Native 3,072-Dimension Proof
Apples-to-apples benchmark across identical 50,000 × 1,536-d tables on AlloyDB PostgreSQL 16.15 showing **4.16x smaller index RAM** (`14.08 MB` SQ8 vs `58.59 MB` HNSW), dramatic filtered-search latency speedups, and live proof that **AlloyDB ScaNN natively indexes 3,072-d `gemini-embedding-001` vectors (`5.93 MB`)** where `pgvector` HNSW fails (`> 2000 dimensions` error):

![Live AlloyDB ScaNN vs pgvector HNSW Benchmark Studio & 3072-d Proof](demo/06_scann_vs_hnsw_benchmark_lab.png)

### 4. Interactive Animated Technical Mindmaps (3 Live Views)

| Google Cloud Architecture Mindmap | Live Hybrid Query Execution Flow | ScaNN vs. HNSW Internals |
| :---: | :---: | :---: |
| ![GCP Architecture Mindmap](demo/03_animated_mindmap_gcp_arch.png) | ![Live Query Flow Mindmap](demo/04_animated_mindmap_query_flow.png) | ![ScaNN vs HNSW Internals Mindmap](demo/05_animated_mindmap_scann_vs_hnsw.png) |

### 5. FinOps Cost Optimizer & Production SQL / LangChain Code Reference

| Interactive FinOps & TCO Analyzer (`76.1%` / `\$22,152/yr` Savings @ 5M Vectors) | Enterprise Architecture Pillars + Copyable ScaNN SQL & LangChain SDK |
| :---: | :---: |
| ![FinOps & TCO Cost Optimizer](demo/07_finops_tco_optimizer.png) | ![Enterprise Architecture & Code Reference](demo/08_enterprise_architecture_code.png) |

### 6. Live Google Cloud Console Verification (`construction-464020`, `us-central1`)

| Google Cloud AlloyDB Cluster (`alloypulse-cluster` / `alloypulse-primary`) | Google Cloud Run Service (`alloypulse-ai`) Live Observability Metrics |
| :---: | :---: |
| ![GCP Console AlloyDB Cluster](demo/09_gcp_console_alloydb_cluster.png) | ![GCP Console Cloud Run Metrics](demo/10_gcp_console_cloud_run_metrics.png) |

---

## Step-by-Step Working Flow: Which Process Uses Which Google Cloud Service?

| Step | Application / AI Process | Google Cloud Service Used | Exact Technical Mechanism & Benefit |
| :---: | :--- | :--- | :--- |
| **1** | **User Prompt & Tenant Selection** | **Cloud Run HTTPS Edge** | User submits natural language + strict filters (*"waterproof alpine jacket under \$350 in stock in US-EAST rated 4.5+"*) under an isolated tenant (`tenant_apex`). |
| **2** | **Serverless UI & API Serving** | **Google Cloud Run Service** (`min=0`) | Single multi-stage container serving React/Recharts Studio + FastAPI with **Direct VPC Egress** (`private-ranges-only`) and scale-to-zero billing. |
| **3** | **Structured Filter Extraction & Grounded Synthesis** | **Vertex AI — Gemini 2.5 Flash** (`gemini-2.5-flash`) | LangGraph Node 1 extracts SQL predicates (`in_stock`, `max_price`, `region`, `min_rating`, `precision_intent`); Node 4 synthesizes live ACID-verified recommendations. |
| **4** | **High-Dimensional Vectorization** | **Vertex AI Embeddings** (`gemini-embedding-001`) + `google_ml_integration` | Matryoshka (MRL) **1,536-d** vectors for apples-to-apples HNSW/ScaNN benchmarking + full **3,072-d** vectors proving ScaNN handles dimensions where HNSW fails (>2,000-d cap). |
| **5** | **Adaptive Routing & Zero-Trust Tenant Isolation** | **Google Cloud AlloyDB (PostgreSQL 16.15)** + **Cloud IAM** + **Private VPC** | LangGraph Node 2 picks **ScaNN `SQ8`** (fast, 4.16x less RAM) vs **ScaNN `FLAT`** (>=99% recall); connects via **passwordless IAM Auth** (`alloydbiamuser`) and enforces `SET LOCAL app.current_tenant_id` **PostgreSQL RLS**. |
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
├── README.md                              # Animated GCP diagram, video, gallery, mindmaps & quickstart
├── MEDIUM_ARTICLE.md                      # Publish-ready Medium step-by-step tutorial
├── TUTORIAL.md                            # AEO-optimized developer reference guide
├── DEMO_SCRIPT.md                         # Teleprompter-ready 5-6 min demo video script
├── Dockerfile                             # Multi-stage React + FastAPI Cloud Run container
├── docker-compose.yml                     # Local AlloyDB Omni Docker Compose setup
├── demo/
│   ├── alloypulse_ai_demo.mp4             # Full HD 1080p narrated demo video (3:54)
│   └── 01..10_*.png                       # Live UI & Google Cloud Console verification screenshots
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

- **Full HD 1080p Narrated Demo Video:** [`demo/alloypulse_ai_demo.mp4`](demo/alloypulse_ai_demo.mp4)
- **Animated Google Cloud Architecture SVG:** [`docs/alloypulse_gcp_architecture.svg`](docs/alloypulse_gcp_architecture.svg)
- **Interactive Animated Mindmap & 1→7 Walkthrough:** [`docs/architecture_mindmap.html`](docs/architecture_mindmap.html)
- **Medium Article (Ready to Publish):** [`MEDIUM_ARTICLE.md`](MEDIUM_ARTICLE.md)
- **AEO Technical Guide:** [`TUTORIAL.md`](TUTORIAL.md)
- **5-Minute Demo Video Script:** [`DEMO_SCRIPT.md`](DEMO_SCRIPT.md)
- **Companion Jupyter Notebook:** [`notebooks/alloydb_scann_hands_on.ipynb`](notebooks/alloydb_scann_hands_on.ipynb)

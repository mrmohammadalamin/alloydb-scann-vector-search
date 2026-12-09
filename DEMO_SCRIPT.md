# 5-Minute Demo Recording Script — AlloyPulse AI (AlloyDB AEO Content Sprint)

**Title:** *Real-World Vector Search: Hands-On Performance with AlloyDB and the ScaNN Index*  
**Presenter Goal:** Prove the real-world problem, demonstrate live Agentic AI + Row-Level Security + Side-by-Side ScaNN vs. HNSW performance, inspect `EXPLAIN (ANALYZE, BUFFERS)`, and close with Scalability, Security & FinOps Cost Optimization.

---

## Pre-Recording Checklist
- [ ] Start app (`uvicorn backend.main:app --host 0.0.0.0 --port 8080`) and open `http://localhost:8080` at 1920×1080 (100% browser zoom, dark theme).
- [ ] If recording on live GCP AlloyDB: verify the top-right status badge reads **`LIVE: ALLOYDB_GCP`** (or **`LIVE: ALLOYDB_OMNI`** for Docker).
- [ ] Keep a terminal tab ready if you want to flash `infra/schema.sql` or `gcloud alloydb instances list`.

---

## Shot-by-Shot Storyboard

### Scene 1: The Real-World Enterprise Problem (0:00 – 0:45)
- **Screen:** Start on the **AlloyPulse AI — Gemini Data Agent** tab.
- **Talking Points:**
  - *"Most vector search demos only show unfiltered similarity on 1,000 toy rows. In the real world, enterprise AI agents never run unfiltered queries."*
  - *"Look at what an enterprise merchandising agent actually needs: semantic search over 1,536-dimensional embeddings, combined with real-time transactional filters like live warehouse stock, dynamic price caps, ratings, and strict multi-tenant Row-Level Security."*
  - *"If you bolt on a separate vector database, CDC lag causes your agent to recommend out-of-stock products and doubles your cloud bill. If you use standard `pgvector` HNSW inside Postgres, RAM balloons 4x and selective filters crush query latency."*
  - *"Today, I'll show you how **AlloyPulse AI** solves all of this in one database using **Google Cloud AlloyDB** and the **`alloydb_scann`** index integrated with **LangChain** and **Vertex AI**."*

### Scene 2: Live Multi-Tenant Gemini Data Agent + Side-by-Side ScaNN vs. HNSW (0:45 – 2:15)
- **Screen Actions:**
  1. Point to the **PostgreSQL Row-Level Security (RLS) Tenant Context** strip (`Apex Outdoor Gear / tenant_apex`).
  2. Click the prompt: *"Waterproof alpine hardshell jacket under $350 in stock in US-EAST rated 4.5+"* with **Auto Router** selected, and click **Run Gemini Data Agent**.
  3. Highlight the **4-Step LangGraph Execution Trace** on the right:
     - Step 1: Gemini extracts structured SQL filters (`in_stock_only`, `max_price=350`, `warehouse_region=US-EAST`, `min_rating=4.5`).
     - Step 2: Adaptive Router picks **`ScaNN SQ8`** for optimal QPS + 4x lower RAM.
     - Step 3: AlloyDB runs the RLS-protected hybrid search.
  4. Point directly to the **Side-by-Side Latency Bar Chart**:
     - *"Same exact query, same 100,000-row dataset, same RLS filter: **AlloyDB ScaNN SQ8** runs in single-digit milliseconds—nearly **10x faster than pgvector HNSW**."*
  5. Toggle the **`EXPLAIN (ANALYZE, BUFFERS)` Inspector** from **HNSW** (showing thousands of post-filtered discarded rows) to **ScaNN SQ8** (showing **Inline Bitmap Filtering** directly inside the quantized tree scan!).
  6. **Adaptive Quantizer Moment:** Click the second prompt containing *"Exact certified waterproof mountaineering boots..."* — show the LangGraph router automatically switching from **`SQ8`** to **`ScaNN FLAT`** to guarantee **≥99% recall**!
  7. **Security Proof Moment:** Click **NovaTech Electronics (`tenant_nova`)** in the RLS bar — show `SET LOCAL app.current_tenant_id = 'tenant_nova'` instantly isolating the catalog with zero cross-tenant leakage.

### Scene 3: Reproducible ScaNN vs. HNSW Benchmark Studio (2:15 – 3:35)
- **Screen Actions:** Switch to the **ScaNN vs HNSW Lab** tab.
- **Talking Points:**
  - *"Let's verify this systematically across 3 workloads: Unfiltered (100%), Medium-Filtered (~10%), and High-Selectivity Filtered + RLS (~1%)."*
  - Point to the 4 KPI cards: **~6x Unfiltered Speedup**, **~10x Filtered + RLS Speedup**, **~3.8x Smaller Index RAM (SQ8)**, and **13x+ Faster Index Build**.
  - Drag the **`scann.num_leaves_to_search`** slider (e.g., from `15` to `30`) and click **Re-Run Benchmark** to show live recall vs. latency tuning without rebuilding the index.
  - Scroll down to the **3,072-Dimension Limit Proof Card**:
    - *"When using Google's flagship `gemini-embedding-001` at full 3,072 dimensions, `pgvector` HNSW hits a hard 2,000-dimension wall and fails. AlloyDB ScaNN indexes all 3,072 dimensions natively with built-in PCA and SQ8 compression."*

### Scene 4: Animated Architecture Mindmap & FinOps Cost Optimization (3:35 – 4:45)
- **Screen Actions:**
  1. Switch to the **Animated Mindmap** tab: toggle between **GCP Architecture**, **Live Query Flow**, and **ScaNN vs HNSW** views and click the **alloydb_scann** & **IAM Auth + PG RLS** nodes to show animated data flows and zero-trust wiring.
  2. Switch to **FinOps & TCO** tab: drag **Dataset Size** from `5M` up to `20M vectors` and toggle dimensions to `1536d` / `3072d`.
  3. Point to the Stacked Bar Chart & Annual Savings card:
     - *"Because ScaNN SQ8 shrinks vector RAM by ~4x and eliminates both a separate managed vector DB and Debezium/Dataflow CDC sync pipelines, enterprises cut vector infrastructure TCO by **45–60%**."*
  4. Switch briefly to the **Architecture & Code** tab:
     - Highlight the 4 pillars (**IAM Auth + Private VPC + RLS Security**, **AlloyDB Read Pools + Cloud Run Scalability**, **ScaNN SQ8/FLAT Performance**, **Single-DB Cost Optimization**) and flash the clean `langchain-google-alloydb-pg` Python snippet.

### Scene 5: Wrap-Up & Community Resources (4:40 – 5:00)
- **Talking Points:**
  - *"Everything you saw today—including the full FastAPI + LangGraph agent, Terraform/gcloud AlloyDB provisioning scripts, AlloyDB Omni Docker Compose setup, Jupyter Notebook, and our step-by-step tutorial—is open-source and linked below."*
  - *"Thank you for watching—try AlloyDB ScaNN on your own PostgreSQL workloads today!"*

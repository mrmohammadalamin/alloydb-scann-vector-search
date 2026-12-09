# Step-by-Step Video Demo Script — AlloyPulse AI (AlloyDB AEO Content Sprint)

**Video Title:** *Real-World Vector Search: Hands-On Performance with Google Cloud AlloyDB and the ScaNN Index*  
**Target Length:** ~5 to 6 Minutes  
**Live App URL:** `https://alloypulse-ai-944886877454.us-central1.run.app`  
**GitHub Repo:** `https://github.com/mrmohammadalamin/alloydb-scann-vector-search`

---

## Pre-Recording Setup (1 Minute Before Hitting Record)
1. Open Chrome/Edge at **1920×1080**, **100% zoom**, hide bookmarks bar, close noisy notifications.
2. Open **Tab 1:** `https://alloypulse-ai-944886877454.us-central1.run.app` — confirm the green pulsing badge in the top-right reads **`LIVE: ALLOYDB_GCP`**.
3. Open **Tab 2 (optional):** Google Cloud Console -> AlloyDB -> `alloypulse-cluster` (to briefly prove the live Private-IP cluster & PostgreSQL 16 instance).
4. Open **Tab 3 (optional):** `https://github.com/mrmohammadalamin/alloydb-scann-vector-search` (for your closing call-to-action).

---

## STEP 1: Hook & Real-World Problem (0:00 – 0:50)
**On Screen:** Stay on **Tab 1 (`Gemini Data Agent`)**. Hover gently over the header (`AlloyPulse AI — Google Cloud AlloyDB + ScaNN`) and the green **`LIVE: ALLOYDB_GCP`** badge.

**What to Say (Teleprompter):**
> "Hi everyone! Today I want to show you **AlloyPulse AI**, a real-world enterprise data agent built on **Google Cloud AlloyDB for PostgreSQL**, the **ScaNN vector index**, **Vertex AI**, and **LangChain**.
>
> Most vector search demos only show unfiltered similarity over a thousand toy rows. In the real world, enterprise AI agents never run unfiltered queries. Imagine a multi-tenant retail or procurement agent where a user asks for a waterproof alpine jacket under $350, rated 4.5+, that is **in stock right now** in the **US-EAST warehouse**, strictly isolated to **Tenant A**.
>
> Teams usually hit two walls here: if you bolt on a separate vector database, CDC sync lag causes your AI to recommend out-of-stock products, doubles your cloud cost, and breaks PostgreSQL security. If you stick with standard `pgvector` HNSW inside Postgres, RAM balloons 4x, tight filters crush performance, and HNSW hits a hard 2,000-dimension wall.
>
> Let's see how **Google Cloud AlloyDB** and **`alloydb_scann`** solve all of this inside one single ACID database."

---

## STEP 2: Architecture Walkthrough with Animated Mindmap (0:50 – 1:45)
**On Screen Actions:**
1. Click the **`Animated Mindmap`** tab.
2. Let the glowing data packets animate on **`GCP Architecture`** for 3 seconds.
3. Click the **`IAM Auth + PG RLS`** node (highlight passwordless IAM Auth + Private VPC + RLS).
4. Click the **`alloydb_scann Index`** node (highlight SQ8, FLAT, Inline Bitmap Filtering).
5. Click **`Live Query Flow`** toggle at top right to show the 6-step animated pipeline.

**What to Say:**
> "Before we run live queries, let's look at how the system is architected on Google Cloud using our interactive **Animated Mindmap**.
>
> The app runs serverlessly on **Cloud Run** with scale-to-zero compute and **Direct VPC Egress** — meaning our AlloyDB cluster has **zero Public IP**. Authentication uses **passwordless IAM Database Auth** through the AlloyDB Python Connector.
>
> Every natural-language prompt enters a 4-node **LangGraph Gemini Data Agent** powered by **Vertex AI Gemini 2.5 Flash** and **`langchain-google-alloydb-pg`**. Notice how it connects directly into AlloyDB's `alloydb_scann` index, pairing composite B-Tree filters and **PostgreSQL Row-Level Security** directly inside the vector scan.
>
> Switching to **Live Query Flow**, you can see every hop: Prompt -> Gemini Filter Extraction -> Adaptive SQ8/FLAT Index Router -> Transaction-scoped Tenant RLS -> ScaNN Inline Bitmap Scan -> Grounded ACID-verified answer."

---

## STEP 3: Live Gemini Data Agent, Adaptive Routing & Multi-Tenant Security (1:45 – 3:15)
**On Screen Actions:**
1. Switch back to the **`Gemini Data Agent`** tab.
2. Confirm **`Apex Outdoor Gear (tenant_apex)`** is active and **`Auto Router`** is selected.
3. Click the first prompt chip: *"Waterproof alpine hardshell jacket under $350 in stock in US-EAST rated 4.5+"* and click **Run Gemini Data Agent**.
4. Point to the **4-Step LangGraph Execution Trace** on the right (extracted SQL filters + `scann_sq8` selection).
5. Point to the **EXPLAIN (ANALYZE, BUFFERS)** inspector on the bottom right — highlight `Custom Scan (vector scan) on bench_scann_sq8`, `idx_bench_scann_sq8_cosine`, and `current_setting('app.current_tenant_id')`.
6. **Adaptive Quantizer Demo:** Click the second prompt chip: *"Exact certified waterproof mountaineering boots under $380 in stock"*. Point to the badge flipping automatically to **`Routed: SCANN_FLAT`**!
7. **Zero-Trust Security (RLS) Demo:** Click **`NovaTech Electronics (tenant_nova)`** in the top tenant strip. Point to the executed SQL changing to `SET LOCAL app.current_tenant_id = 'tenant_nova'` and the results switching strictly to NovaTech electronics — zero Apex Outdoor items can ever leak!

**What to Say:**
> "Now let's run the **Gemini Data Agent** live against our AlloyDB cluster with 50,000 products mirrored across 4 tables — 200,000 high-dimensional vectors.
>
> I'm logged in as **Apex Outdoor Gear (`tenant_apex`)** with **Auto Router** on. When I ask for a waterproof alpine hardshell jacket under $350, in stock in US-EAST, rated 4.5+, look at the **LangGraph Execution Trace** on the right:
> - Step 1: Gemini extracts the exact SQL predicates — `in_stock_only`, `max_price=350`, `warehouse_region=US-EAST`, `min_rating=4.5`.
> - Step 2: The adaptive router picks **ScaNN `SQ8`** for lowest memory and fastest filtered throughput.
> - Step 3: AlloyDB runs the query inside a transaction enforcing PostgreSQL Row-Level Security and returns ACID-fresh inventory counts and live pricing.
>
> Look at the live **`EXPLAIN (ANALYZE, BUFFERS)`** plan right here: you can literally see `Custom Scan (vector scan)` executing on `idx_bench_scann_sq8_cosine` with our `app.current_tenant_id` RLS filter evaluated natively in ~1.5 milliseconds!
>
> Now watch what happens when I ask for **'Exact certified waterproof mountaineering boots'**. Because the user asked for strict certified precision, the agent's policy router automatically switches from **`SQ8`** to **ScaNN `FLAT`** to guarantee 99%+ recall!
>
> And for **Security**: if I switch tenant context to **NovaTech Electronics (`tenant_nova`)**, PostgreSQL Row-Level Security binds `tenant_nova` to our non-superuser IAM role. Even though all tenants share one AlloyDB database, it is cryptographically and architecturally impossible for Tenant A's vectors to leak into Tenant B."

---

## STEP 4: Live ScaNN vs. HNSW Benchmark Lab & 3,072-d Proof (3:15 – 4:30)
**On Screen Actions:**
1. Click the **`ScaNN vs HNSW Lab`** tab (wait ~5–10s if running live, or have results already loaded).
2. Point to the **Index RAM Footprint Saved** KPI card (**4.16x smaller**: `14.08 MB` ScaNN SQ8 vs `58.59 MB` HNSW).
3. Point to the **p50 Query Latency** bar chart — highlight **Filtered (~10%)** where **ScaNN SQ8** runs **2x–3.5x faster** than HNSW right here at 50K rows (and explain how that gap widens to 6x–10x at multi-million vector scale!).
4. Slide **`scann.num_leaves_to_search`** (e.g., from `15` to `25`) and explain live query-time recall/latency tuning without rebuilding indexes.
5. Scroll down to the **High-Dimension Limit Proof: Native 3,072-d `gemini-embedding-001`** card!

**What to Say:**
> "Let's verify the performance numbers systematically in the **ScaNN vs HNSW Lab**. Every benchmark runs against identical shadow tables — identical rows, identical B-Tree indexes, identical RLS policies — changing only the vector index algorithm.
>
> First, look at **Index Memory Footprint** measured directly via `pg_relation_size`: `pgvector` HNSW takes **58.59 MB**, while **AlloyDB ScaNN `SQ8`** takes just **14.08 MB** — **4.16x smaller RAM**! That means 4x more vectors fit in the same AlloyDB memory.
>
> Second, look at **Filtered Search Latency**: as soon as we add real-world operational filters like stock, category, and price, HNSW latency spikes to 44–50 ms while ScaNN stays flat via **Inline Bitmap Filtering** — already **2x to 3.5x faster** at 50,000 rows, and widening up to **6x unfiltered and 10x filtered** once datasets scale into millions of vectors and HNSW spills out of RAM.
>
> Third — and this is a huge real-world gotcha — scroll down to the **3,072-Dimension Proof** using Google's native `gemini-embedding-001`. When we run `CREATE INDEX ... USING hnsw` on `vector(3072)`, `pgvector` **crashes** with `ERROR: column cannot have more than 2000 dimensions for hnsw index`. AlloyDB ScaNN indexes all 3,072 dimensions natively in just **5.93 MB** using built-in PCA and SQ8 quantization."

---

## STEP 5: Scalability, FinOps Cost Optimization & Code Reference (4:30 – 5:25)
**On Screen Actions:**
1. Click the **`FinOps & TCO`** tab.
2. Drag **Dataset Size** slider from `5M` up to `20M vectors` and toggle dimensions (`1536d` -> `3072d`).
3. Point to the **Annual Savings vs Dual-DB Stack** card and the stacked cost breakdown chart.
4. Click **`Architecture & Code`** tab briefly to flash the 4 enterprise pillars + exact `alloydb_scann` SQL and `langchain-google-alloydb-pg` Python snippets.

**What to Say:**
> "Finally, let's look at **Scalability and Cost Optimization** in the **FinOps & TCO** tab.
>
> When you scale to 10 or 20 million 1,536-dimensional vectors, HNSW memory balloons past 100–200 GB of RAM. With AlloyDB ScaNN `SQ8`, you cut vector RAM **4x**, scale horizontally with **AlloyDB Read Pools** and auto-scaling **Disaggregated Storage** up to 64 TB, and completely eliminate a separate managed vector database and CDC sync pipeline — cutting total monthly infrastructure spend by **45 to 60%**.
>
> Under **Architecture & Code**, you can grab the exact `CREATE INDEX ... USING scann` SQL, PostgreSQL RLS policies, and the official `langchain-google-alloydb-pg` Python snippet using `AlloyDBVectorStore` and `ScaNNQueryOptions`."

---

## STEP 6: Closing & Call to Action (5:25 – 5:45)
**On Screen:** Switch to **Tab 3** (`https://github.com/mrmohammadalamin/alloydb-scann-vector-search`) showing the README, Mermaid mindmaps, Medium article, and Jupyter notebook.

**What to Say:**
> "The entire project — including the live Gemini Data Agent, reproducible benchmark suite, interactive animated mindmap, AlloyDB Omni Docker Compose setup for local testing, one-command GCP provisioning and teardown scripts, Jupyter Notebook, and full step-by-step Medium tutorial — is open-source on GitHub right here.
>
> Thanks for watching, and give **Google Cloud AlloyDB with the ScaNN index** a try on your next production AI agent!"

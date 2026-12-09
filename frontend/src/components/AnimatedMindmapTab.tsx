import React, { useEffect, useMemo, useState } from "react";
import {
  Cpu,
  GitBranch,
  Layers,
  Moon,
  Pause,
  Play,
  Sparkles,
  Sun,
  Workflow,
  Zap,
} from "lucide-react";

type MindmapMode = "gcp_docs" | "mindmap" | "scann_internals";

interface ArchZone {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  lightBg: string;
  darkBg: string;
  border: string;
  labelColorLight: string;
  labelColorDark: string;
}

interface MindNode {
  id: string;
  stepOrder?: number;
  gcpBadge: string;
  label: string;
  sublabel: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  color: string;
  darkBg: string;
  lightBg: string;
  isHub?: boolean;
  service: string;
  processName: string;
  summary: string;
  snippet: string;
  impact: string;
}

interface MindEdge {
  id: string;
  stepNum?: number;
  from: string;
  to: string;
  color: string;
  label?: string;
}

const GCP_ZONES: ArchZone[] = [
  {
    id: "z_run",
    label: "1. SERVERLESS RUNTIME (GOOGLE CLOUD RUN)",
    x: 205,
    y: 44,
    w: 270,
    h: 286,
    lightBg: "#eff6ff",
    darkBg: "rgba(30,58,138,0.18)",
    border: "#4285F4",
    labelColorLight: "#1967d2",
    labelColorDark: "#60a5fa",
  },
  {
    id: "z_vertex",
    label: "2. GOOGLE AI & EMBEDDINGS (VERTEX AI)",
    x: 500,
    y: 44,
    w: 478,
    h: 150,
    lightBg: "#faf5ff",
    darkBg: "rgba(88,28,135,0.20)",
    border: "#9334E6",
    labelColorLight: "#7e22ce",
    labelColorDark: "#c084fc",
  },
  {
    id: "z_alloydb",
    label: "3. PRIVATE VPC — ALLOYDB FOR POSTGRESQL 16 (ZERO PUBLIC IP)",
    x: 500,
    y: 214,
    w: 478,
    h: 314,
    lightBg: "#ecfdf5",
    darkBg: "rgba(6,78,59,0.22)",
    border: "#34A853",
    labelColorLight: "#137333",
    labelColorDark: "#34d399",
  },
  {
    id: "z_sec",
    label: "4. ZERO-TRUST IAM & CI/CD AUTOMATION",
    x: 205,
    y: 350,
    w: 270,
    h: 178,
    lightBg: "#fffbeb",
    darkBg: "rgba(120,53,15,0.20)",
    border: "#EA8600",
    labelColorLight: "#b06000",
    labelColorDark: "#fbbf24",
  },
];

const MINDMAPS: Record<
  MindmapMode,
  {
    title: string;
    subtitle: string;
    zones?: ArchZone[];
    nodes: MindNode[];
    edges: MindEdge[];
  }
> = {
  gcp_docs: {
    title: "Google Cloud Architecture Diagram — Animated Working Flows (Steps 1 → 7)",
    subtitle:
      "Official Google Cloud Architecture layout mapping every business & AI process to its exact Google Cloud service. Click any card or start Auto-Walkthrough.",
    zones: GCP_ZONES,
    nodes: [
      {
        id: "user",
        stepOrder: 1,
        gcpBadge: "END USER",
        label: "Multi-Tenant User",
        sublabel: "HTTPS Browser Studio",
        x: 96,
        y: 162,
        w: 152,
        h: 78,
        color: "#4285F4",
        darkBg: "#172554",
        lightBg: "#ffffff",
        service: "Client Browser -> HTTPS Load Balancer",
        processName: "Step 1: Natural Language Prompt & Tenant Selection",
        summary:
          "User submits a real-world filtered request ('waterproof alpine jacket under $350 in stock in US-EAST rated 4.5+') under an isolated tenant context.",
        snippet: "POST /api/agent/query { tenant_id: 'tenant_apex', index_choice: 'auto' }",
        impact: "Combines semantic search intent with strict real-time operational predicates.",
      },
      {
        id: "cloud_run",
        stepOrder: 2,
        gcpBadge: "CLOUD RUN",
        label: "AlloyPulse AI App",
        sublabel: "FastAPI + React (min=0)",
        x: 340,
        y: 122,
        w: 230,
        h: 82,
        color: "#4285F4",
        darkBg: "#1e3a8a",
        lightBg: "#ffffff",
        service: "Google Cloud Run Service (Direct VPC Egress)",
        processName: "Step 2: Serverless API & UI Hosting",
        summary:
          "Hosts the React + Recharts frontend and FastAPI API in one serverless container scaling from 0 to N with private-ranges-only VPC egress.",
        snippet: "gcloud run deploy alloypulse-ai --vpc-egress=private-ranges-only --min-instances=0",
        impact: "Scale-to-zero cost optimization with zero public database exposure.",
      },
      {
        id: "langgraph",
        stepOrder: 3,
        gcpBadge: "LANGGRAPH + SDK",
        label: "Gemini Data Agent",
        sublabel: "4-Node Adaptive Router",
        x: 340,
        y: 256,
        w: 230,
        h: 92,
        color: "#2563eb",
        darkBg: "#172554",
        lightBg: "#ffffff",
        service: "LangGraph + langchain-google-alloydb-pg",
        processName: "Step 3: Adaptive Query & Quantizer Orchestration",
        summary:
          "Orchestrates 4 nodes: Filter Extraction -> Adaptive SQ8/FLAT Index Router -> RLS Hybrid Search -> Grounded Merchandising Synthesis.",
        snippet: "AlloyDBVectorStore + ScaNNQueryOptions(pct_leaves_to_search=15)",
        impact: "Automatically chooses SQ8 for speed or FLAT for >=99% precision.",
      },
      {
        id: "vertex_gemini",
        stepOrder: 4,
        gcpBadge: "VERTEX AI",
        label: "Gemini 2.5 Flash",
        sublabel: "Filter & Synthesis LLM",
        x: 618,
        y: 126,
        w: 204,
        h: 84,
        color: "#9334E6",
        darkBg: "#3b0764",
        lightBg: "#ffffff",
        service: "Google Cloud Vertex AI (gemini-2.5-flash)",
        processName: "Step 4: Structured Filter Extraction & Grounded Answer",
        summary:
          "Extracts exact SQL filters (in_stock, max_price, region, min_rating) from free text and synthesizes live stock-backed recommendations.",
        snippet: "ChatVertexAI(model_name='gemini-2.5-flash', location='us-central1')",
        impact: "Eliminates hallucinated stock/pricing by grounding strictly in AlloyDB rows.",
      },
      {
        id: "vertex_embed",
        stepOrder: 5,
        gcpBadge: "VERTEX AI MRL",
        label: "gemini-embedding-001",
        sublabel: "1,536-d & 3,072-d Vectors",
        x: 854,
        y: 126,
        w: 204,
        h: 84,
        color: "#a21caf",
        darkBg: "#4a044e",
        lightBg: "#ffffff",
        service: "Vertex AI Embeddings + google_ml_integration",
        processName: "Step 5: High-Dimensional Vectorization",
        summary:
          "Generates Matryoshka (MRL) 1,536-d vectors for apples-to-apples HNSW/ScaNN tests and full 3,072-d vectors where pgvector HNSW fails.",
        snippet: "VertexAIEmbeddings(model_name='gemini-embedding-001', output_dimensionality=1536)",
        impact: "Right-sizes vector precision without retraining; supports native 3,072-d in ScaNN.",
      },
      {
        id: "alloydb_rls",
        stepOrder: 6,
        gcpBadge: "ALLOYDB PG 16",
        label: "AlloyDB + PG RLS",
        sublabel: "IAM Auth & ACID OLTP",
        x: 618,
        y: 302,
        w: 204,
        h: 92,
        color: "#34A853",
        darkBg: "#064e3b",
        lightBg: "#ffffff",
        service: "Google Cloud AlloyDB for PostgreSQL 16.15",
        processName: "Step 6: Zero-Trust RLS Gate & Relational Filtering",
        summary:
          "Authenticates Cloud Run via passwordless IAM role (alloydbiamuser) and enforces PostgreSQL Row-Level Security on every vector scan.",
        snippet: "SET LOCAL app.current_tenant_id = 'tenant_apex'; -- Enforced in-engine",
        impact: "Guarantees zero cross-tenant leakage & ACID-fresh inventory accuracy.",
      },
      {
        id: "alloydb_scann",
        stepOrder: 7,
        gcpBadge: "ALLOYDB SCANN",
        label: "alloydb_scann v0.1.4",
        sublabel: "SQ8 / FLAT / Inline Filter",
        x: 854,
        y: 302,
        w: 204,
        h: 92,
        color: "#10b981",
        darkBg: "#022c22",
        lightBg: "#ffffff",
        service: "Google Research ScaNN Index inside AlloyDB",
        processName: "Step 7: Quantized K-Means Scan + Inline Bitmap Filtering",
        summary:
          "Combines composite B-Tree metadata bitmaps with SIMD quantized K-means leaf scans: 14.08 MB SQ8 vs 58.59 MB HNSW (4.16x less RAM) + native 3,072-d.",
        snippet: "USING scann (embedding cosine) WITH (num_leaves=500, quantizer='SQ8')",
        impact: "Up to 6x faster unfiltered, 10x faster filtered search, 4.16x smaller RAM.",
      },
      {
        id: "alloydb_storage",
        gcpBadge: "DISAGGREGATED STORAGE",
        label: "Intelligent Storage & Read Pools",
        sublabel: "bench_hnsw | scann_sq8 | scann_flat | 3072d",
        x: 736,
        y: 454,
        w: 438,
        h: 82,
        color: "#059669",
        darkBg: "#064e3b",
        lightBg: "#ffffff",
        service: "AlloyDB Disaggregated Storage (Auto-Scaling up to 64 TB)",
        processName: "Horizontal Scaling & Apples-to-Apples Benchmark Isolation",
        summary:
          "Stores identical 50K–100K SKU slices across HNSW, ScaNN SQ8, and ScaNN FLAT shadow tables; Read Pools isolate bursty AI reads from OLTP writes.",
        snippet: "v_vector_index_metrics: HNSW 58.59 MB | ScaNN SQ8 14.08 MB | FLAT 44.38 MB",
        impact: "Zero storage duplication across Read Pools; 45–60% lower FinOps TCO.",
      },
      {
        id: "iam_vpc",
        gcpBadge: "CLOUD IAM + VPC",
        label: "IAM & Private Service Access",
        sublabel: "Zero Passwords • mTLS",
        x: 340,
        y: 412,
        w: 230,
        h: 62,
        color: "#EA8600",
        darkBg: "#451a03",
        lightBg: "#ffffff",
        service: "Cloud IAM + VPC Peering + AlloyDB Python Connector",
        processName: "Zero-Trust Identity & Private Network Boundary",
        summary:
          "Least-privilege service account (alloypulse-agent@....iam) connects over Private IP VPC peering using ephemeral mTLS certificates.",
        snippet: "roles/alloydb.client + roles/alloydb.databaseUser + roles/aiplatform.user",
        impact: "Eliminates static DB secrets and public database attack surface.",
      },
      {
        id: "cloud_build",
        gcpBadge: "CLOUD BUILD + RUN JOB",
        label: "CI/CD & Private Loader Job",
        sublabel: "COPY 200K Vectors + Indexes",
        x: 340,
        y: 486,
        w: 230,
        h: 62,
        color: "#d97706",
        darkBg: "#451a03",
        lightBg: "#ffffff",
        service: "Cloud Build + Artifact Registry + Cloud Run Jobs",
        processName: "Automated Multi-Stage Build & In-Region Vector Loading",
        summary:
          "Cloud Build packages Node 22 + Python 3.12 container; Cloud Run Job runs inside Private VPC to COPY 200K vectors and build all indexes.",
        snippet: "gcloud run jobs deploy alloypulse-bootstrap --vpc-egress=private-ranges-only",
        impact: "Gigabit in-region data loading + 1-command teardown_gcp.ps1 safety.",
      },
    ],
    edges: [
      { id: "g1", stepNum: 1, from: "user", to: "cloud_run", color: "#4285F4", label: "HTTPS" },
      { id: "g2", stepNum: 2, from: "cloud_run", to: "langgraph", color: "#2563eb" },
      { id: "g3", stepNum: 3, from: "langgraph", to: "vertex_gemini", color: "#9334E6", label: "Extract & Synth" },
      { id: "g4", stepNum: 4, from: "vertex_gemini", to: "vertex_embed", color: "#a21caf", label: "MRL" },
      { id: "g5", stepNum: 5, from: "langgraph", to: "alloydb_rls", color: "#34A853", label: "Private VPC" },
      { id: "g6", stepNum: 6, from: "alloydb_rls", to: "alloydb_scann", color: "#10b981", label: "Inline Filter" },
      { id: "g7", stepNum: 7, from: "alloydb_scann", to: "alloydb_storage", color: "#059669" },
      { id: "g8", from: "iam_vpc", to: "alloydb_rls", color: "#EA8600", label: "mTLS IAM" },
      { id: "g9", from: "cloud_build", to: "alloydb_storage", color: "#d97706", label: "COPY Load" },
    ],
  },

  mindmap: {
    title: "Google Cloud Component & Ecosystem Mindmap",
    subtitle:
      "Radial view of how AlloyPulse AI unifies Google Cloud AlloyDB, Vertex AI, LangChain, Security, and Serverless Ops.",
    nodes: [
      {
        id: "hub",
        gcpBadge: "GOOGLE CLOUD HUB",
        label: "AlloyPulse AI",
        sublabel: "Unified Data Agent",
        x: 500,
        y: 275,
        w: 176,
        h: 72,
        color: "#4285F4",
        darkBg: "#0c4a6e",
        lightBg: "#e8f0fe",
        isHub: true,
        service: "Google Cloud AlloyDB + Vertex AI + Cloud Run",
        processName: "Single-Database Enterprise AI Convergence",
        summary:
          "Unifies ACID operational tables, high-dimensional ScaNN vector search, Row-Level Security, and LangGraph agent reasoning.",
        snippet: "AlloyDB (ACID + ScaNN) + Vertex AI + Cloud Run (Private VPC)",
        impact: "Eliminates separate vector DB & CDC sync lag; cuts TCO 45–60%.",
      },
      {
        id: "m_run",
        gcpBadge: "CLOUD RUN",
        label: "Serverless Edge",
        sublabel: "React + FastAPI (min=0)",
        x: 200,
        y: 115,
        color: "#4285F4",
        darkBg: "#172554",
        lightBg: "#ffffff",
        service: "Google Cloud Run Service",
        processName: "Frontend & API Serving",
        summary: "Serves all 5 studio tabs and REST endpoints with Direct VPC Egress and scale-to-zero billing.",
        snippet: "gcloud run deploy alloypulse-ai --min-instances=0",
        impact: "Zero idle compute spend.",
      },
      {
        id: "m_build",
        gcpBadge: "CLOUD BUILD",
        label: "CI/CD & Run Job",
        sublabel: "Artifact Registry + COPY",
        x: 92,
        y: 275,
        color: "#6366f1",
        darkBg: "#1e1b4b",
        lightBg: "#ffffff",
        service: "Cloud Build + Artifact Registry + Cloud Run Jobs",
        processName: "Container Build & Private Vector Bootstrap",
        summary: "Builds hardened multi-stage container and loads 200K vectors via in-region Private VPC COPY.",
        snippet: "gcloud builds submit && gcloud run jobs deploy alloypulse-bootstrap",
        impact: "Repeatable, zero-exposure data pipeline.",
      },
      {
        id: "m_gemini",
        gcpBadge: "VERTEX AI",
        label: "Gemini 2.5 Flash",
        sublabel: "LangGraph Data Agent",
        x: 800,
        y: 115,
        color: "#9334E6",
        darkBg: "#3b0764",
        lightBg: "#ffffff",
        service: "Vertex AI Gemini 2.5 Flash",
        processName: "Filter Extraction & Synthesis",
        summary: "Translates natural language into SQL predicates, routes SQ8 vs FLAT, and writes grounded answers.",
        snippet: "StateGraph[extract -> route -> retrieve -> synthesize]",
        impact: "Zero hallucinated inventory or pricing.",
      },
      {
        id: "m_embed",
        gcpBadge: "VERTEX AI MRL",
        label: "Gemini Embeddings",
        sublabel: "1,536-d & 3,072-d",
        x: 908,
        y: 275,
        color: "#a21caf",
        darkBg: "#4a044e",
        lightBg: "#ffffff",
        service: "Vertex AI gemini-embedding-001",
        processName: "High-Dimensional Semantic Vectors",
        summary: "Matryoshka 1,536-d embeddings for HNSW parity + native 3,072-d full precision showcase.",
        snippet: "VertexAIEmbeddings(model_name='gemini-embedding-001')",
        impact: "Native 3,072-d indexing in AlloyDB ScaNN.",
      },
      {
        id: "m_alloydb",
        gcpBadge: "ALLOYDB PG 16",
        label: "AlloyDB Cluster",
        sublabel: "Primary + Read Pools",
        x: 800,
        y: 445,
        color: "#34A853",
        darkBg: "#064e3b",
        lightBg: "#ffffff",
        service: "Google Cloud AlloyDB for PostgreSQL 16",
        processName: "ACID OLTP + Disaggregated Storage",
        summary: "Auto-scaling storage up to 64 TB + horizontal Read Pools isolating AI reads from OLTP writes.",
        snippet: "CREATE EXTENSION vector; CREATE EXTENSION alloydb_scann CASCADE;",
        impact: "Single source of truth for operational + AI data.",
      },
      {
        id: "m_scann",
        gcpBadge: "ALLOYDB SCANN",
        label: "alloydb_scann",
        sublabel: "SQ8 / FLAT / Inline Filter",
        x: 590,
        y: 495,
        color: "#10b981",
        darkBg: "#022c22",
        lightBg: "#ffffff",
        service: "Google Research ScaNN Index",
        processName: "Quantized Tree-Based Vector Search",
        summary: "4.16x smaller RAM with SQ8, >=99% recall with FLAT, and Inline Bitmap Filtering.",
        snippet: "USING scann (embedding cosine) WITH (num_leaves=500, quantizer='SQ8')",
        impact: "Up to 6x unfiltered / 10x filtered speedups.",
      },
      {
        id: "m_sec",
        gcpBadge: "IAM + PG RLS",
        label: "Zero-Trust Security",
        sublabel: "Private VPC + RLS",
        x: 200,
        y: 445,
        color: "#EA8600",
        darkBg: "#451a03",
        lightBg: "#ffffff",
        service: "Cloud IAM + Private VPC + PostgreSQL RLS",
        processName: "Multi-Tenant Isolation",
        summary: "Passwordless IAM role + PostgreSQL Row-Level Security inside every vector query.",
        snippet: "SET LOCAL app.current_tenant_id = 'tenant_apex';",
        impact: "Zero cross-tenant data leakage.",
      },
      {
        id: "m_lc",
        gcpBadge: "LANGCHAIN",
        label: "AlloyDBVectorStore",
        sublabel: "ScaNNQueryOptions",
        x: 410,
        y: 495,
        color: "#0891b2",
        darkBg: "#083344",
        lightBg: "#ffffff",
        service: "langchain-google-alloydb-pg",
        processName: "LangChain Native Integration",
        summary: "Official Google LangChain adapter for AlloyDB ScaNN with runtime leaf tuning.",
        snippet: "ScaNNQueryOptions(pct_leaves_to_search=15)",
        impact: "Zero external vector DB SDKs required.",
      },
    ],
    edges: [
      { id: "me1", from: "m_build", to: "m_run", color: "#6366f1" },
      { id: "me2", from: "m_run", to: "hub", color: "#4285F4", label: "Cloud Run" },
      { id: "me3", from: "hub", to: "m_gemini", color: "#9334E6", label: "Vertex AI" },
      { id: "me4", from: "m_gemini", to: "m_embed", color: "#a21caf" },
      { id: "me5", from: "hub", to: "m_alloydb", color: "#34A853", label: "Private VPC" },
      { id: "me6", from: "m_alloydb", to: "m_scann", color: "#10b981" },
      { id: "me7", from: "hub", to: "m_sec", color: "#EA8600", label: "IAM + RLS" },
      { id: "me8", from: "m_sec", to: "m_lc", color: "#0891b2" },
      { id: "me9", from: "m_lc", to: "m_scann", color: "#0891b2" },
    ],
  },

  scann_internals: {
    title: "AlloyDB ScaNN vs. pgvector HNSW — Index Internals Comparison",
    subtitle:
      "Visual breakdown of why Google Research's K-means quantized ScaNN index beats graph-based HNSW on memory, filtering, and 3,072-d models.",
    nodes: [
      {
        id: "cmp_hub",
        gcpBadge: "ALLOYDB PG 16",
        label: "Vector Index Engine",
        sublabel: "Identical 1,536-d Data",
        x: 500,
        y: 275,
        w: 176,
        h: 72,
        color: "#4285F4",
        darkBg: "#0c4a6e",
        lightBg: "#e8f0fe",
        isHub: true,
        service: "Apples-to-Apples AlloyDB Benchmark",
        processName: "Controlled Shadow Table Comparison",
        summary: "Identical rows, B-Tree indexes, and RLS policies; only the vector index algorithm changes.",
        snippet: "bench_hnsw (58.59 MB) vs bench_scann_sq8 (14.08 MB)",
        impact: "Verifiable live EXPLAIN (ANALYZE, BUFFERS) proof.",
      },
      {
        id: "hnsw_root",
        gcpBadge: "PGVECTOR BASELINE",
        label: "pgvector HNSW",
        sublabel: "Navigation Graph",
        x: 255,
        y: 275,
        color: "#EA4335",
        darkBg: "#4c0519",
        lightBg: "#fef2f2",
        service: "OSS pgvector HNSW",
        processName: "Random Pointer-Chasing Graph Traversal",
        summary: "Multi-layer navigation graph with uncompressed float32 vectors and post-filtering.",
        snippet: "USING hnsw (embedding vector_cosine_ops) WITH (m=16, ef_construction=64)",
        impact: "Memory bloats 4.16x and tight filters degrade latency & recall.",
      },
      {
        id: "hnsw_ram",
        gcpBadge: "BOTTLENECK 1",
        label: "4.16x RAM Bloat",
        sublabel: "58.59 MB @ 50K rows",
        x: 92,
        y: 120,
        color: "#EA4335",
        darkBg: "#4c0519",
        lightBg: "#ffffff",
        service: "HNSW Graph Pointer Overhead",
        processName: "High Memory Footprint",
        summary: "Pointer links + float32 vectors consume ~1.85x raw data size; spills to disk at scale.",
        snippet: "pg_relation_size('idx_bench_hnsw_cosine') = 58.59 MB",
        impact: "Forces oversized vCPU/RAM database instances.",
      },
      {
        id: "hnsw_filter",
        gcpBadge: "BOTTLENECK 2",
        label: "Post-Filter Waste",
        sublabel: "50.15 ms Filtered",
        x: 92,
        y: 275,
        color: "#EA4335",
        darkBg: "#4c0519",
        lightBg: "#ffffff",
        service: "HNSW Filtered Search Slowdown",
        processName: "Post-Traversal Row Discarding",
        summary: "Visits graph nodes first, then discards rows failing WHERE predicates (in_stock, price, RLS).",
        snippet: "Filtered Search p50: 43.8–50.2 ms vs ScaNN 12.5–24.1 ms",
        impact: "Slows multi-tenant and real-time inventory agents.",
      },
      {
        id: "hnsw_2000",
        gcpBadge: "BOTTLENECK 3",
        label: "2,000-d Hard Cap",
        sublabel: "Blocks 3,072-d Gemini",
        x: 92,
        y: 430,
        color: "#EA4335",
        darkBg: "#4c0519",
        lightBg: "#ffffff",
        service: "pgvector Float32 Dimension Cap",
        processName: "Index Creation Blocked > 2,000d",
        summary: "Hard error when indexing native 3,072-d gemini-embedding-001 float32 vector columns.",
        snippet: "ERROR: column cannot have more than 2000 dimensions for hnsw index",
        impact: "Blocks modern high-dimensional embedding models.",
      },
      {
        id: "scann_root",
        gcpBadge: "GOOGLE RESEARCH",
        label: "AlloyDB ScaNN",
        sublabel: "K-Means Tree Index",
        x: 745,
        y: 275,
        color: "#34A853",
        darkBg: "#064e3b",
        lightBg: "#ecfdf5",
        service: "alloydb_scann v0.1.4",
        processName: "Sequential SIMD Quantized Leaf Scanning",
        summary: "K-means space-partitioning tree tightly integrated with PostgreSQL's query optimizer.",
        snippet: "USING scann (embedding cosine) WITH (num_leaves=500, quantizer='SQ8')",
        impact: "Up to 6x unfiltered, 10x filtered, 4.16x smaller RAM.",
      },
      {
        id: "scann_sq8",
        gcpBadge: "ADVANTAGE 1",
        label: "SQ8 & FLAT Modes",
        sublabel: "14.08 MB (4.16x Less)",
        x: 908,
        y: 120,
        color: "#10b981",
        darkBg: "#022c22",
        lightBg: "#ffffff",
        service: "SQ8 Quantization & FLAT Precision",
        processName: "8-Bit Scalar Quantization",
        summary: "SQ8 compresses float32 -> int8 (14.08 MB vs 58.59 MB); FLAT delivers >=99% recall.",
        snippet: "quantizer = 'SQ8' (14.08 MB) | quantizer = 'FLAT' (44.38 MB)",
        impact: "Fits 4x more vectors inside the exact same AlloyDB RAM.",
      },
      {
        id: "scann_inline",
        gcpBadge: "ADVANTAGE 2",
        label: "Inline Bitmap Filter",
        sublabel: "Adaptive Optimizer",
        x: 908,
        y: 275,
        color: "#10b981",
        darkBg: "#022c22",
        lightBg: "#ffffff",
        service: "PostgreSQL Planner + ScaNN Inline Filter",
        processName: "Single-Pass Filtered + RLS Vector Scan",
        summary: "Evaluates B-Tree predicates & RLS inline during quantized tree leaf scanning.",
        snippet: "Execution Strategy: Index Scan on idx_bench_scann_sq8_cosine",
        impact: "Up to 10x faster filtered vector search at scale.",
      },
      {
        id: "scann_3072",
        gcpBadge: "ADVANTAGE 3",
        label: "3,072-d Native PCA",
        sublabel: "Zero Dimension Cap",
        x: 908,
        y: 430,
        color: "#10b981",
        darkBg: "#022c22",
        lightBg: "#ffffff",
        service: "Automated PCA & High-Dim Indexing",
        processName: "Native 3,072-d Gemini Indexing",
        summary: "Indexes native 3,072-d gemini-embedding-001 vectors cleanly in 5.93 MB with built-in PCA.",
        snippet: "idx_3072_scann_test: SUCCEEDED (5.93 MB)",
        impact: "Future-proof for ultra-high-dim multimodal embeddings.",
      },
    ],
    edges: [
      { id: "ce1", from: "cmp_hub", to: "hnsw_root", color: "#EA4335", label: "Baseline" },
      { id: "ce2", from: "hnsw_root", to: "hnsw_ram", color: "#f43f5e" },
      { id: "ce3", from: "hnsw_root", to: "hnsw_filter", color: "#f43f5e" },
      { id: "ce4", from: "hnsw_root", to: "hnsw_2000", color: "#f43f5e" },
      { id: "ce5", from: "cmp_hub", to: "scann_root", color: "#34A853", label: "ScaNN" },
      { id: "ce6", from: "scann_root", to: "scann_sq8", color: "#10b981" },
      { id: "ce7", from: "scann_root", to: "scann_inline", color: "#10b981" },
      { id: "ce8", from: "scann_root", to: "scann_3072", color: "#10b981" },
    ],
  },
};

function buildCurvePath(x1: number, y1: number, x2: number, y2: number, straight = false): string {
  if (straight) {
    const mx = (x1 + x2) / 2;
    return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
  }
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const cx1 = mx - (y2 - y1) * 0.1;
  const cy1 = my + (x2 - x1) * 0.05;
  return `M ${x1} ${y1} Q ${cx1} ${cy1} ${x2} ${y2}`;
}

export const AnimatedMindmapTab: React.FC = () => {
  const [mode, setMode] = useState<MindmapMode>("gcp_docs");
  const [gcpLightCanvas, setGcpLightCanvas] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [walkthrough, setWalkthrough] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [selectedId, setSelectedId] = useState<string>("user");

  const currentMap = MINDMAPS[mode];

  const nodeById = useMemo(() => {
    const map: Record<string, MindNode> = {};
    currentMap.nodes.forEach((n) => {
      map[n.id] = n;
    });
    return map;
  }, [currentMap]);

  const orderedWalkthroughNodes = useMemo(
    () =>
      currentMap.nodes
        .filter((n) => n.stepOrder !== undefined)
        .sort((a, b) => (a.stepOrder ?? 99) - (b.stepOrder ?? 99)),
    [currentMap]
  );

  // Auto-Walkthrough stepping sequentially through Steps 1 -> 7
  useEffect(() => {
    if (!walkthrough || orderedWalkthroughNodes.length === 0) return;
    const timer = setInterval(() => {
      setSelectedId((prev) => {
        const idx = orderedWalkthroughNodes.findIndex((n) => n.id === prev);
        const nextIdx = (idx + 1) % orderedWalkthroughNodes.length;
        return orderedWalkthroughNodes[nextIdx].id;
      });
    }, speed === 2 ? 1800 : 3000);
    return () => clearInterval(timer);
  }, [walkthrough, orderedWalkthroughNodes, speed]);

  const selectedNode = nodeById[selectedId] ?? currentMap.nodes[0];

  const handleModeChange = (nextMode: MindmapMode) => {
    setMode(nextMode);
    setWalkthrough(false);
    setSelectedId(MINDMAPS[nextMode].nodes[0].id);
  };

  const durationSec = speed === 2 ? 1.4 : 2.6;

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <GitBranch className="h-4 w-4 text-emerald-400" />
              Google Cloud Architecture Diagram &amp; Animated Working Flows
            </div>
            <p className="mt-1 text-xs text-slate-400">{currentMap.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View Switcher */}
            <div className="inline-flex rounded-xl border border-slate-700/80 bg-slate-950 p-1">
              {(
                [
                  { id: "gcp_docs", label: "GCP Docs Architecture", icon: Layers },
                  { id: "mindmap", label: "GCP Mindmap", icon: Workflow },
                  { id: "scann_internals", label: "ScaNN vs HNSW", icon: Cpu },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleModeChange(item.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      mode === item.id
                        ? "bg-blue-600 text-white shadow"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* GCP Light / Dark Canvas Toggle */}
            <button
              onClick={() => setGcpLightCanvas(!gcpLightCanvas)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-blue-500/60"
            >
              {gcpLightCanvas ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" /> GCP Docs Light
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-blue-400" /> Dark Studio
                </>
              )}
            </button>

            {/* Guided Step-by-Step Walkthrough */}
            {mode === "gcp_docs" && (
              <button
                onClick={() => {
                  setWalkthrough(!walkthrough);
                  if (!walkthrough && orderedWalkthroughNodes.length > 0) {
                    setSelectedId(orderedWalkthroughNodes[0].id);
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  walkthrough
                    ? "border-emerald-500 bg-emerald-600 text-white"
                    : "border-slate-700 bg-slate-950 text-emerald-300 hover:border-emerald-500/60"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {walkthrough ? "Stop Walkthrough" : "Auto-Walkthrough (1→7)"}
              </button>
            )}

            <button
              onClick={() => setPlaying(!playing)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-emerald-500/60"
            >
              {playing ? (
                <Pause className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Play className="h-3.5 w-3.5 text-emerald-400" />
              )}
              {playing ? "Pause" : "Play"}
            </button>

            <button
              onClick={() => setSpeed(speed === 1 ? 2 : 1)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-xs font-semibold text-blue-300"
            >
              <Zap className="h-3.5 w-3.5" />
              {speed}x
            </button>
          </div>
        </div>
      </div>

      {/* SVG Diagram Canvas + Process-to-GCP Service Inspector */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div
          className={`rounded-2xl border p-3 xl:col-span-8 ${
            gcpLightCanvas
              ? "border-slate-300 bg-slate-50 shadow-xl"
              : "border-slate-800 bg-slate-950/90"
          }`}
        >
          {/* Official 4-color Google Cloud top accent stripe */}
          <div className="mb-2 grid h-1.5 w-full grid-cols-4 overflow-hidden rounded-full">
            <div className="bg-[#4285F4]" />
            <div className="bg-[#EA4335]" />
            <div className="bg-[#FBBC04]" />
            <div className="bg-[#34A853]" />
          </div>

          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
            <span
              className={`text-xs font-extrabold ${
                gcpLightCanvas ? "text-slate-900" : "text-slate-100"
              }`}
            >
              {currentMap.title}
            </span>
            <span className={`text-[11px] ${gcpLightCanvas ? "text-slate-500" : "text-slate-400"}`}>
              Click any Google Cloud service card to inspect its role &amp; config
            </span>
          </div>

          <svg
            viewBox="0 0 1000 560"
            className={`h-auto w-full select-none rounded-xl border ${
              gcpLightCanvas ? "border-slate-200 bg-[#f8fafc]" : "border-slate-900 bg-[#020617]"
            }`}
          >
            <defs>
              <filter id="glowLive" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="3.5" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <pattern id="gridDotsLive" width="24" height="24" patternUnits="userSpaceOnUse">
                <circle
                  cx="2"
                  cy="2"
                  r="1"
                  fill={gcpLightCanvas ? "#cbd5e1" : "#1e293b"}
                />
              </pattern>
            </defs>

            <rect width="1000" height="560" fill="url(#gridDotsLive)" />

            {/* Outer GCP Project Boundary in Official Docs Mode */}
            {currentMap.zones && (
              <g>
                <rect
                  x={190}
                  y={16}
                  width={798}
                  height={528}
                  rx={16}
                  fill={gcpLightCanvas ? "#ffffff" : "rgba(15,23,42,0.55)"}
                  fillOpacity={gcpLightCanvas ? 0.65 : 0.7}
                  stroke={gcpLightCanvas ? "#94a3b8" : "#334155"}
                  strokeWidth={1.4}
                  strokeDasharray="6 4"
                />
                <rect x={206} y={6} width={295} height={20} rx={5} fill="#1e293b" />
                <text
                  x={216}
                  y={19.5}
                  fill="#ffffff"
                  fontSize="9.5"
                  fontWeight="700"
                  fontFamily="Inter, system-ui, sans-serif"
                >
                  GOOGLE CLOUD PROJECT (us-central1)
                </text>

                {currentMap.zones.map((z) => (
                  <g key={z.id}>
                    <rect
                      x={z.x}
                      y={z.y}
                      width={z.w}
                      height={z.h}
                      rx={12}
                      fill={gcpLightCanvas ? z.lightBg : z.darkBg}
                      stroke={z.border}
                      strokeWidth={1.4}
                    />
                    <text
                      x={z.x + 12}
                      y={z.y + 18}
                      fill={gcpLightCanvas ? z.labelColorLight : z.labelColorDark}
                      fontSize="9.2"
                      fontWeight="800"
                      fontFamily="Inter, system-ui, sans-serif"
                    >
                      {z.label}
                    </text>
                  </g>
                ))}
              </g>
            )}

            {/* Animated Edges & Glowing Packets */}
            {currentMap.edges.map((edge, idx) => {
              const fromNode = nodeById[edge.from];
              const toNode = nodeById[edge.to];
              if (!fromNode || !toNode) return null;
              const d = buildCurvePath(
                fromNode.x,
                fromNode.y,
                toNode.x,
                toNode.y,
                mode === "gcp_docs"
              );
              const isHighlighted =
                selectedNode.id === edge.from || selectedNode.id === edge.to;

              return (
                <g key={edge.id}>
                  <path
                    d={d}
                    fill="none"
                    stroke={edge.color}
                    strokeWidth={isHighlighted ? 3.2 : 2}
                    strokeOpacity={isHighlighted ? 1 : 0.55}
                    strokeDasharray={isHighlighted ? "none" : "6 4"}
                  />

                  {playing && (
                    <>
                      <circle
                        r={isHighlighted ? 5.5 : 4.2}
                        fill={edge.color}
                        filter="url(#glowLive)"
                      >
                        <animateMotion
                          dur={`${durationSec + (idx % 3) * 0.35}s`}
                          repeatCount="indefinite"
                          path={d}
                        />
                      </circle>
                      <circle r={2.2} fill="#ffffff">
                        <animateMotion
                          dur={`${durationSec + (idx % 3) * 0.35}s`}
                          repeatCount="indefinite"
                          path={d}
                        />
                      </circle>
                    </>
                  )}

                  {edge.stepNum && (
                    <g
                      transform={`translate(${(fromNode.x + toNode.x) / 2}, ${
                        (fromNode.y + toNode.y) / 2
                      })`}
                    >
                      <circle r={10} fill={edge.color} />
                      <text
                        y={3.5}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="10"
                        fontWeight="800"
                        fontFamily="Inter, system-ui, sans-serif"
                      >
                        {edge.stepNum}
                      </text>
                    </g>
                  )}

                  {edge.label && (
                    <text
                      x={(fromNode.x + toNode.x) / 2}
                      y={(fromNode.y + toNode.y) / 2 - 14}
                      textAnchor="middle"
                      fill={gcpLightCanvas ? "#334155" : "#cbd5e1"}
                      fontSize="9"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {edge.label}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Service Nodes */}
            {currentMap.nodes.map((node) => {
              const isSelected = selectedNode.id === node.id;
              const w = node.w ?? (node.isHub ? 172 : 158);
              const h = node.h ?? (node.isHub ? 68 : 60);
              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  onClick={() => {
                    setWalkthrough(false);
                    setSelectedId(node.id);
                  }}
                  className="cursor-pointer"
                >
                  {isSelected && (
                    <rect
                      x={-w / 2 - 5}
                      y={-h / 2 - 5}
                      width={w + 10}
                      height={h + 10}
                      rx={15}
                      fill="none"
                      stroke={node.color}
                      strokeWidth="2.5"
                      filter="url(#glowLive)"
                    >
                      {playing && (
                        <animate
                          attributeName="stroke-opacity"
                          values="1;0.35;1"
                          dur="1.6s"
                          repeatCount="indefinite"
                        />
                      )}
                    </rect>
                  )}

                  <rect
                    x={-w / 2}
                    y={-h / 2}
                    width={w}
                    height={h}
                    rx={11}
                    fill={gcpLightCanvas ? node.lightBg : node.darkBg}
                    stroke={node.color}
                    strokeWidth={isSelected ? 2.4 : 1.5}
                  />

                  {/* Top Google Cloud Service Badge Pill */}
                  <rect
                    x={-w / 2 + 8}
                    y={-h / 2 + 6}
                    width={Math.min(w - 16, node.gcpBadge.length * 6.2 + 16)}
                    height={15}
                    rx={4}
                    fill={node.color}
                    fillOpacity={gcpLightCanvas ? 0.14 : 0.25}
                  />
                  <text
                    x={-w / 2 + 15}
                    y={-h / 2 + 16.5}
                    fill={node.color}
                    fontSize="8.5"
                    fontWeight="800"
                    fontFamily="Inter, system-ui, sans-serif"
                  >
                    {node.gcpBadge}
                  </text>

                  {/* Optional Step Circle in Top-Right */}
                  {node.stepOrder && (
                    <g transform={`translate(${w / 2 - 14}, ${-h / 2 + 13})`}>
                      <circle r={9} fill={node.color} />
                      <text
                        y={3.2}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="9"
                        fontWeight="800"
                      >
                        {node.stepOrder}
                      </text>
                    </g>
                  )}

                  <text
                    x={-w / 2 + 10}
                    y={4}
                    fill={gcpLightCanvas ? "#0f172a" : "#ffffff"}
                    fontSize={node.isHub ? "13" : "11.5"}
                    fontWeight="800"
                    fontFamily="Inter, system-ui, sans-serif"
                  >
                    {node.label}
                  </text>
                  <text
                    x={-w / 2 + 10}
                    y={20}
                    fill={gcpLightCanvas ? "#475569" : "#cbd5e1"}
                    fontSize="9.3"
                    fontWeight="500"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {node.sublabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Node Process-to-GCP Inspector */}
        <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 xl:col-span-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-400">
              <Sparkles className="h-4 w-4" />
              Process → Google Cloud Service
            </div>
            {selectedNode.stepOrder && (
              <span className="rounded-full bg-blue-500/20 px-2.5 py-0.5 font-mono text-[11px] font-bold text-blue-300">
                STEP {selectedNode.stepOrder} / 7
              </span>
            )}
          </div>

          <div
            className="rounded-xl border p-4"
            style={{
              borderColor: `${selectedNode.color}66`,
              backgroundColor: `${selectedNode.darkBg}aa`,
            }}
          >
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-300">
              {selectedNode.gcpBadge}
            </div>
            <div className="mt-0.5 text-base font-extrabold text-white">{selectedNode.label}</div>
            <div
              className="mt-1 font-mono text-xs font-semibold"
              style={{ color: selectedNode.color }}
            >
              {selectedNode.service}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-emerald-300">{selectedNode.processName}</div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-200">{selectedNode.summary}</p>
          </div>

          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Exact SDK / SQL / CLI Configuration
            </div>
            <pre className="mt-1.5 overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
              {selectedNode.snippet}
            </pre>
          </div>

          <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/25 p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
              Production Impact
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-200">{selectedNode.impact}</p>
          </div>

          <div className="border-t border-slate-800 pt-3">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Jump to Process / GCP Service
            </div>
            <div className="flex flex-wrap gap-1.5">
              {currentMap.nodes.map((n) => (
                <button
                  key={n.id}
                  onClick={() => {
                    setWalkthrough(false);
                    setSelectedId(n.id);
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    n.id === selectedNode.id
                      ? "border-blue-500 bg-blue-600/25 text-white"
                      : "border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {n.stepOrder ? `${n.stepOrder}. ` : ""}
                  {n.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

"""AlloyPulse AI — FastAPI Backend & Unified Cloud Run Server.

Exposes REST endpoints for:
  - Adaptive LangChain/LangGraph Data Agent with RLS & Side-by-Side ScaNN vs HNSW telemetry
  - Reproducible Benchmark Studio (Unfiltered, Medium-Filtered, High-Selectivity Filtered + RLS)
  - 3,072-d High-Dimension Capability Test
  - FinOps TCO & Cost Optimization Calculator
  - Static React/Vite UI serving when built into `frontend/dist`
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.agent.graph import run_data_agent
from backend.benchmark_engine import get_reference_preview_benchmark, run_live_benchmark
from backend.config import get_settings
from backend.db import db_manager
from backend.index_manager import run_3072d_capability_test
from backend.tco_calculator import calculate_vector_tco

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

app = FastAPI(
    title="AlloyPulse AI — AlloyDB ScaNN Data Agent & Benchmark Studio",
    version="1.0.0",
    description="Real-World Vector Search: Hands-On Performance with Google Cloud AlloyDB & ScaNN.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class AgentQueryRequest(BaseModel):
    query: str = Field(..., min_length=3, max_length=600)
    tenant_id: Literal["tenant_apex", "tenant_nova", "tenant_verde", "ALL"] = "tenant_apex"
    index_choice: Literal["auto", "scann_sq8", "scann_flat", "hnsw"] = "auto"
    compare_all_indexes: bool = True
    top_k: int = Field(default=6, ge=1, le=20)


class BenchmarkRunRequest(BaseModel):
    num_queries: int = Field(default=10, ge=3, le=10)
    top_k: int = Field(default=10, ge=5, le=25)
    scann_leaves_to_search: int = Field(default=15, ge=5, le=80)
    pre_reordering_num_neighbors: int = Field(default=100, ge=20, le=500)
    hnsw_ef_search: int = Field(default=64, ge=16, le=256)


class TCORequest(BaseModel):
    num_vectors_millions: float = Field(default=5.0, ge=0.5, le=100.0)
    dimensions: Literal[768, 1536, 3072] = 1536
    target_qps: int = Field(default=150, ge=10, le=5000)
    high_availability: bool = True


TENANT_PROFILES = [
    {
        "tenant_id": "tenant_apex",
        "company_name": "Apex Outdoor Gear",
        "tier": "Enterprise",
        "default_region": "US-EAST",
        "badge_color": "emerald",
        "sample_queries": [
            "Waterproof alpine hardshell jacket under $350 in stock in US-EAST rated 4.5+",
            "Exact certified waterproof mountaineering boots under $380 in stock",
            "Ultralight 4-season expedition tent available right now rated 4.4+",
        ],
    },
    {
        "tenant_id": "tenant_nova",
        "company_name": "NovaTech Electronics",
        "tier": "Enterprise",
        "default_region": "US-WEST",
        "badge_color": "blue",
        "sample_queries": [
            "Wireless adaptive noise-canceling headphones under $350 in stock in US-WEST",
            "Exact compliance-grade waterproof NVMe Thunderbolt SSD under $450 rated 4.5+",
            "Compact 240W GaN USB-C charger available in stock under $150",
        ],
    },
    {
        "tenant_id": "tenant_verde",
        "company_name": "Verde Home & Living",
        "tier": "Growth",
        "default_region": "EU-CENTRAL",
        "badge_color": "amber",
        "sample_queries": [
            "Sustainable HEPA air purifier in stock under $400 in EU-CENTRAL rated 4.4+",
            "Organic eco bamboo standing desk available right now under $800",
            "Precision thermal espresso machine in stock rated 4.5+",
        ],
    },
]


@app.get("/api/health")
def api_health() -> dict[str, Any]:
    settings = get_settings()
    db_status = db_manager.health_check()
    return {
        "status": "ok",
        "service": "AlloyPulse AI",
        "mode": settings.alloydb_mode,
        "embedding_model": settings.embedding_model,
        "embedding_dimensions": settings.embedding_dimensions,
        "gemini_model": settings.gemini_model,
        "database": db_status,
    }


@app.get("/api/tenants")
def api_tenants() -> dict[str, Any]:
    return {"tenants": TENANT_PROFILES}


@app.post("/api/agent/query")
def api_agent_query(req: AgentQueryRequest) -> dict[str, Any]:
    return run_data_agent(
        user_query=req.query,
        tenant_id=req.tenant_id,
        requested_index=req.index_choice,
        compare_all_indexes=req.compare_all_indexes,
        top_k=req.top_k,
    )


@app.post("/api/benchmarks/run")
def api_benchmarks_run(req: BenchmarkRunRequest) -> dict[str, Any]:
    return run_live_benchmark(
        num_queries=req.num_queries,
        top_k=req.top_k,
        scann_leaves_to_search=req.scann_leaves_to_search,
        pre_reordering_num_neighbors=req.pre_reordering_num_neighbors,
        hnsw_ef_search=req.hnsw_ef_search,
    )


@app.post("/api/benchmarks/test-3072")
def api_test_3072() -> dict[str, Any]:
    settings = get_settings()
    if settings.is_live_db:
        return run_3072d_capability_test()
    return get_reference_preview_benchmark()["high_dim_3072_test"]


@app.post("/api/tco/calculate")
def api_tco_calculate(req: TCORequest) -> dict[str, Any]:
    return calculate_vector_tco(
        num_vectors_millions=req.num_vectors_millions,
        dimensions=req.dimensions,
        target_qps=req.target_qps,
        high_availability=req.high_availability,
    )


# Serve built React frontend in unified Cloud Run production deployments
FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str) -> Any:
        target = FRONTEND_DIST / full_path
        if full_path and target.exists() and target.is_file():
            return FileResponse(str(target))
        return FileResponse(str(FRONTEND_DIST / "index.html"))

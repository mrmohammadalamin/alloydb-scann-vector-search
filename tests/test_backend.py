"""Automated Verification Suite for AlloyPulse AI Backend, LangGraph Agent, RLS & TCO."""

from fastapi.testclient import TestClient

from backend.agent.graph import run_data_agent
from backend.benchmark_engine import run_live_benchmark
from backend.main import app
from backend.tco_calculator import calculate_vector_tco

client = TestClient(app)


def test_health_and_tenants_endpoints() -> None:
    health = client.get("/api/health")
    assert health.status_code == 200
    body = health.json()
    assert body["status"] == "ok"
    assert body["service"] == "AlloyPulse AI"

    tenants = client.get("/api/tenants")
    assert tenants.status_code == 200
    t_ids = [t["tenant_id"] for t in tenants.json()["tenants"]]
    assert t_ids == ["tenant_apex", "tenant_nova", "tenant_verde"]


def test_agent_rls_tenant_isolation_and_filter_extraction() -> None:
    # Tenant Apex should ONLY receive tenant_apex SKUs respecting price/region/stock filters
    res_apex = run_data_agent(
        user_query="Waterproof alpine hardshell jacket under $400 in stock in US-EAST rated 4.0+",
        tenant_id="tenant_apex",
        requested_index="auto",
        compare_all_indexes=True,
    )
    assert res_apex["selected_index"] == "scann_sq8"
    assert res_apex["extracted_filters"]["in_stock_only"] is True
    assert res_apex["extracted_filters"]["max_price"] == 400.0
    assert res_apex["extracted_filters"]["warehouse_region"] == "US-EAST"
    assert len(res_apex["products"]) > 0
    for prod in res_apex["products"]:
        assert prod["tenant_id"] == "tenant_apex"
        assert prod["in_stock"] is True
        assert prod["price"] <= 400.0
        assert prod["warehouse_region"] == "US-EAST"

    # Cross-tenant check: asking for hiking jackets inside NovaTech (electronics tenant)
    # must NEVER leak Apex Outdoor Gear products!
    res_nova = run_data_agent(
        user_query="Waterproof alpine hardshell jacket in stock",
        tenant_id="tenant_nova",
        requested_index="auto",
        compare_all_indexes=True,
    )
    for prod in res_nova["products"]:
        assert prod["tenant_id"] == "tenant_nova"


def test_agent_adaptive_routing_sq8_vs_flat() -> None:
    # Compliance / exact precision keyword must trigger ScaNN FLAT (>=99% recall)
    res_flat = run_data_agent(
        user_query="Exact certified waterproof mountaineering boots under $450 in stock",
        tenant_id="tenant_apex",
        requested_index="auto",
        compare_all_indexes=True,
    )
    assert res_flat["selected_index"] == "scann_flat"
    assert len(res_flat["index_comparison"]) == 3


def test_benchmark_and_tco_endpoints() -> None:
    bench = run_live_benchmark(num_queries=5, top_k=10, scann_leaves_to_search=15, hnsw_ef_search=64)
    assert len(bench["workloads"]) == 3
    high_wl = next(w for w in bench["workloads"] if w["workload_id"] == "filtered_high_rls")
    sq8 = next(m for m in high_wl["metrics"] if m["index_id"] == "scann_sq8")
    assert sq8["speedup_vs_hnsw_x"] > 5.0

    tco = calculate_vector_tco(num_vectors_millions=10.0, dimensions=1536, target_qps=200, high_availability=True)
    assert tco["memory_footprint_gb"]["sq8_memory_reduction_x"] >= 3.5
    assert tco["summary"]["annual_savings_vs_dual_usd"] > 0

    api_resp = client.post(
        "/api/tco/calculate",
        json={"num_vectors_millions": 5.0, "dimensions": 1536, "target_qps": 150, "high_availability": True},
    )
    assert api_resp.status_code == 200
    assert api_resp.json()["architectures"][0]["recommended"] is True

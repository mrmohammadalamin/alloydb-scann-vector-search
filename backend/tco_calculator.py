"""FinOps & TCO Cost Optimization Calculator:
Unified AlloyDB + ScaNN (SQ8) vs. Managed Postgres + HNSW vs. Separate Dedicated Vector DB + CDC Sync.
"""

from __future__ import annotations

import math
from typing import Any


def calculate_vector_tco(
    num_vectors_millions: float = 5.0,
    dimensions: int = 1536,
    target_qps: int = 150,
    high_availability: bool = True,
) -> dict[str, Any]:
    """Estimate monthly infrastructure RAM footprint & cloud TCO across 3 architectures.

    Key engineering ratios derived from float32 vs SQ8 quantization & HNSW graph pointer overhead:
      - Raw Float32 vector bytes = N * dims * 4 bytes
      - pgvector HNSW RAM footprint ≈ 1.85x raw float32 size (graph links + float32 vectors + PG overhead)
      - AlloyDB ScaNN SQ8 RAM footprint ≈ 0.45x raw float32 size (8-bit scalar quantization + tree centroids)
      - AlloyDB ScaNN FLAT RAM footprint ≈ 1.08x raw float32 size (uncompressed vectors + compact tree)
    """
    n_vectors = int(num_vectors_millions * 1_000_000)
    raw_gb = (n_vectors * dimensions * 4) / (1024**3)

    hnsw_ram_gb = round(raw_gb * 1.85, 1)
    scann_sq8_ram_gb = round(raw_gb * 0.45, 1)
    scann_flat_ram_gb = round(raw_gb * 1.08, 1)

    # Map RAM + QPS needs to realistic cloud instance tiers (8 GB RAM per vCPU on AlloyDB / Cloud SQL)
    def vcpus_for_ram_and_qps(ram_gb: float, qps_per_vcpu: float) -> int:
        by_ram = math.ceil((ram_gb * 1.35) / 8.0)
        by_qps = math.ceil(target_qps / qps_per_vcpu)
        # Round up to standard AlloyDB / Postgres vCPU tiers (2, 4, 8, 16, 32, 64, 96, 128)
        raw_vcpu = max(2, by_ram, by_qps)
        for tier in (2, 4, 8, 16, 32, 64, 96, 128, 192, 256):
            if raw_vcpu <= tier:
                return tier
        return raw_vcpu

    ha_mult = 1.85 if high_availability else 1.0

    # 1. Unified AlloyDB + ScaNN (SQ8) — Single Database, zero sync pipeline
    alloydb_vcpus = vcpus_for_ram_and_qps(scann_sq8_ram_gb, qps_per_vcpu=45.0)
    alloydb_compute_mo = round(alloydb_vcpus * 76.5 * ha_mult, 0)
    alloydb_storage_mo = round((raw_gb * 1.6) * 0.30, 0)
    alloydb_total_mo = alloydb_compute_mo + alloydb_storage_mo

    # 2. Standard Managed Postgres + pgvector HNSW (needs 3-4x more RAM + more vCPUs for filtered QPS)
    hnsw_vcpus = vcpus_for_ram_and_qps(hnsw_ram_gb, qps_per_vcpu=11.0)
    hnsw_compute_mo = round(hnsw_vcpus * 68.0 * ha_mult, 0)
    hnsw_storage_mo = round((raw_gb * 2.9) * 0.22, 0)
    hnsw_total_mo = hnsw_compute_mo + hnsw_storage_mo

    # 3. Dual-Database Stack: Managed Postgres (OLTP) + Dedicated Vector DB (Pinecone/Qdrant) + CDC ETL
    oltp_vcpus = 4 if num_vectors_millions <= 10 else 8
    oltp_db_mo = round(oltp_vcpus * 68.0 * ha_mult + (raw_gb * 0.6) * 0.22, 0)
    # Dedicated vector DB storage + pod/serverless read/write units scaled by raw GB & QPS
    vec_db_mo = round((raw_gb * 22.5 + target_qps * 2.8) * (1.4 if high_availability else 1.0), 0)
    # Debezium / Dataflow CDC sync + monitoring + egress overhead
    cdc_pipeline_mo = round(340.0 + num_vectors_millions * 18.0, 0)
    dual_total_mo = oltp_db_mo + vec_db_mo + cdc_pipeline_mo

    savings_vs_dual_pct = round(((dual_total_mo - alloydb_total_mo) / max(dual_total_mo, 1)) * 100.0, 1)
    savings_vs_hnsw_pct = round(((hnsw_total_mo - alloydb_total_mo) / max(hnsw_total_mo, 1)) * 100.0, 1)

    return {
        "inputs": {
            "num_vectors_millions": num_vectors_millions,
            "dimensions": dimensions,
            "target_qps": target_qps,
            "high_availability": high_availability,
        },
        "memory_footprint_gb": {
            "raw_float32_gb": round(raw_gb, 1),
            "pgvector_hnsw_gb": hnsw_ram_gb,
            "alloydb_scann_sq8_gb": scann_sq8_ram_gb,
            "alloydb_scann_flat_gb": scann_flat_ram_gb,
            "sq8_memory_reduction_x": round(hnsw_ram_gb / max(scann_sq8_ram_gb, 0.1), 2),
        },
        "architectures": [
            {
                "id": "alloydb_scann_sq8",
                "name": "Unified AlloyDB + ScaNN (SQ8)",
                "recommended": True,
                "vcpus_provisioned": alloydb_vcpus,
                "index_ram_gb": scann_sq8_ram_gb,
                "monthly_cost_usd": alloydb_total_mo,
                "annual_cost_usd": alloydb_total_mo * 12,
                "breakdown": {
                    "database_compute_usd": alloydb_compute_mo,
                    "storage_usd": alloydb_storage_mo,
                    "vector_db_usd": 0,
                    "cdc_sync_pipeline_usd": 0,
                },
                "advantages": [
                    "Single ACID database — zero stale stock/price sync lag",
                    "Native PostgreSQL Row-Level Security (RLS) inside ScaNN scans",
                    "4.1x smaller index RAM via SQ8 quantization",
                    "Supports 3,072-d native Gemini embeddings without truncation",
                ],
            },
            {
                "id": "postgres_hnsw",
                "name": "Managed Postgres + pgvector HNSW",
                "recommended": False,
                "vcpus_provisioned": hnsw_vcpus,
                "index_ram_gb": hnsw_ram_gb,
                "monthly_cost_usd": hnsw_total_mo,
                "annual_cost_usd": hnsw_total_mo * 12,
                "breakdown": {
                    "database_compute_usd": hnsw_compute_mo,
                    "storage_usd": hnsw_storage_mo,
                    "vector_db_usd": 0,
                    "cdc_sync_pipeline_usd": 0,
                },
                "advantages": [
                    "Single database, but HNSW graph balloons RAM (3.8-4.1x larger)",
                    "Filtered search degrades sharply under high selectivity (<5%)",
                    "Hard 2,000-dimension cap on float32 vector columns",
                ],
            },
            {
                "id": "dual_db_vector",
                "name": "Postgres + Separate Vector DB + CDC Sync",
                "recommended": False,
                "vcpus_provisioned": oltp_vcpus,
                "index_ram_gb": round(raw_gb * 1.4, 1),
                "monthly_cost_usd": dual_total_mo,
                "annual_cost_usd": dual_total_mo * 12,
                "breakdown": {
                    "database_compute_usd": oltp_db_mo,
                    "storage_usd": 0,
                    "vector_db_usd": vec_db_mo,
                    "cdc_sync_pipeline_usd": cdc_pipeline_mo,
                },
                "advantages": [
                    "Requires managing 2 databases + Debezium/Dataflow CDC sync",
                    "Eventual consistency leads to stale out-of-stock AI recommendations",
                    "External vector store cannot natively enforce PostgreSQL RLS",
                ],
            },
        ],
        "summary": {
            "monthly_savings_vs_dual_usd": max(0, dual_total_mo - alloydb_total_mo),
            "annual_savings_vs_dual_usd": max(0, (dual_total_mo - alloydb_total_mo) * 12),
            "savings_vs_dual_pct": savings_vs_dual_pct,
            "monthly_savings_vs_hnsw_usd": max(0, hnsw_total_mo - alloydb_total_mo),
            "savings_vs_hnsw_pct": savings_vs_hnsw_pct,
        },
    }

"""AlloyDB ScaNN & pgvector HNSW Index Manager.

Automates creation, tuning, memory footprint measurement (`pg_relation_size`),
and the 3,072-dimension capability test comparing HNSW vs AlloyDB ScaNN.
"""

from __future__ import annotations

import argparse
import json
import logging
import math
import time
from typing import Any

from backend.db import db_manager

logger = logging.getLogger(__name__)


def recommended_num_leaves(row_count: int) -> int:
    """AlloyDB ScaNN best-practice heuristic: ~100 vectors per leaf partition (min 16)."""
    return max(16, min(30_000_000, int(round(row_count / 100))))


def build_all_benchmark_indexes(
    maintenance_work_mem: str = "2GB",
    hnsw_m: int = 16,
    hnsw_ef_construction: int = 64,
    num_leaves_override: int | None = None,
) -> dict[str, Any]:
    """Build HNSW, ScaNN SQ8, ScaNN FLAT, and ScaNN AUTO indexes and record exact metrics."""
    results: dict[str, Any] = {}

    with db_manager.cursor(read_only=False) as cur:
        cur.execute("SELECT set_config('app.current_tenant_id', 'ALL', true)")
        cur.execute(f"SET maintenance_work_mem = '{maintenance_work_mem}'")

        cur.execute("SELECT COUNT(*) AS cnt FROM bench_hnsw")
        row = cur.fetchone()
        row_count = int(row["cnt"]) if row else 0
        num_leaves = num_leaves_override or recommended_num_leaves(row_count)

        index_specs = [
            {
                "key": "hnsw",
                "table": "bench_hnsw",
                "name": "idx_bench_hnsw_cosine",
                "ddl": (
                    "CREATE INDEX idx_bench_hnsw_cosine ON bench_hnsw "
                    f"USING hnsw (embedding vector_cosine_ops) "
                    f"WITH (m = {hnsw_m}, ef_construction = {hnsw_ef_construction})"
                ),
                "params": {"algorithm": "pgvector HNSW", "m": hnsw_m, "ef_construction": hnsw_ef_construction},
            },
            {
                "key": "scann_sq8",
                "table": "bench_scann_sq8",
                "name": "idx_bench_scann_sq8_cosine",
                "ddl": (
                    "CREATE INDEX idx_bench_scann_sq8_cosine ON bench_scann_sq8 "
                    "USING scann (embedding cosine) "
                    f"WITH (num_leaves = {num_leaves}, quantizer = 'SQ8')"
                ),
                "params": {"algorithm": "AlloyDB ScaNN", "mode": "MANUAL", "quantizer": "SQ8", "num_leaves": num_leaves},
            },
            {
                "key": "scann_flat",
                "table": "bench_scann_flat",
                "name": "idx_bench_scann_flat_cosine",
                "ddl": (
                    "CREATE INDEX idx_bench_scann_flat_cosine ON bench_scann_flat "
                    "USING scann (embedding cosine) "
                    f"WITH (num_leaves = {num_leaves}, quantizer = 'FLAT')"
                ),
                "params": {"algorithm": "AlloyDB ScaNN", "mode": "MANUAL", "quantizer": "FLAT", "num_leaves": num_leaves},
            },
            {
                "key": "scann_auto",
                "table": "catalog_products",
                "name": "idx_catalog_scann_auto",
                "ddl": (
                    "CREATE INDEX idx_catalog_scann_auto ON catalog_products "
                    "USING scann (embedding cosine) "
                    + (
                        "WITH (mode = 'AUTO')"
                        if row_count >= 10000
                        else f"WITH (mode = 'MANUAL', num_leaves = {num_leaves}, quantizer = 'SQ8')"
                    )
                ),
                "params": {
                    "algorithm": "AlloyDB ScaNN",
                    "mode": "AUTO" if row_count >= 10000 else "MANUAL (fallback <10k rows)",
                    "quantizer": "SQ8",
                },
            },
        ]

        for spec in index_specs:
            logger.info("Building %s on %s...", spec["name"], spec["table"])
            cur.execute(f"DROP INDEX IF EXISTS {spec['name']}")
            t0 = time.perf_counter()
            cur.execute(spec["ddl"])
            build_sec = round(time.perf_counter() - t0, 3)

            cur.execute("SELECT pg_relation_size(%s) AS size_bytes", (spec["name"],))
            size_row = cur.fetchone()
            size_bytes = int(size_row["size_bytes"]) if size_row else 0

            results[spec["key"]] = {
                "index_name": spec["name"],
                "table": spec["table"],
                "row_count": row_count,
                "build_time_seconds": build_sec,
                "index_size_bytes": size_bytes,
                "index_size_mb": round(size_bytes / (1024 * 1024), 2),
                "params": spec["params"],
                "ddl": spec["ddl"],
            }

    # Compute comparative savings vs HNSW
    hnsw_size = results["hnsw"]["index_size_bytes"]
    hnsw_time = results["hnsw"]["build_time_seconds"]
    for key in ("scann_sq8", "scann_flat"):
        s_size = max(results[key]["index_size_bytes"], 1)
        s_time = max(results[key]["build_time_seconds"], 0.001)
        results[key]["memory_reduction_vs_hnsw_x"] = round(hnsw_size / s_size, 2)
        results[key]["build_speedup_vs_hnsw_x"] = round(hnsw_time / s_time, 2)

    return results


def run_3072d_capability_test() -> dict[str, Any]:
    """Demonstrate ScaNN indexing native 3,072-d gemini-embedding-001 where HNSW fails (>2,000-d)."""
    outcome: dict[str, Any] = {
        "dimensions": 3072,
        "embedding_model": "gemini-embedding-001 (native full precision)",
        "hnsw": {},
        "scann_sq8": {},
    }

    with db_manager.cursor(read_only=False) as cur:
        # 1. Attempt pgvector HNSW on 3,072-d vector column (expected failure)
        cur.execute("DROP INDEX IF EXISTS idx_3072_hnsw_test")
        try:
            cur.execute("SAVEPOINT sp_hnsw_3072")
            t0 = time.perf_counter()
            cur.execute(
                "CREATE INDEX idx_3072_hnsw_test ON high_dim_3072_showcase "
                "USING hnsw (embedding_3072 vector_cosine_ops)"
            )
            outcome["hnsw"] = {
                "status": "succeeded",
                "build_time_seconds": round(time.perf_counter() - t0, 3),
            }
        except Exception as exc:
            cur.execute("ROLLBACK TO SAVEPOINT sp_hnsw_3072")
            err_msg = str(exc).strip()
            if exc.args and isinstance(exc.args[0], dict) and "M" in exc.args[0]:
                err_msg = f"ERROR: {exc.args[0]['M']}"
            outcome["hnsw"] = {
                "status": "failed_limit_exceeded",
                "error": err_msg,
                "explanation": "pgvector HNSW enforces a hard 2,000-dimension cap on float32 vector columns.",
            }

        # 2. Build AlloyDB ScaNN SQ8 on the exact same 3,072-d column
        cur.execute("DROP INDEX IF EXISTS idx_3072_scann_test")
        t0 = time.perf_counter()
        cur.execute(
            "CREATE INDEX idx_3072_scann_test ON high_dim_3072_showcase "
            "USING scann (embedding_3072 cosine) "
            "WITH (num_leaves = 25, quantizer = 'SQ8')"
        )
        build_sec = round(time.perf_counter() - t0, 3)
        cur.execute("SELECT pg_relation_size('idx_3072_scann_test') AS size_bytes")
        size_row = cur.fetchone()
        size_bytes = int(size_row["size_bytes"]) if size_row else 0

        outcome["scann_sq8"] = {
            "status": "succeeded",
            "build_time_seconds": build_sec,
            "index_size_mb": round(size_bytes / (1024 * 1024), 2),
            "explanation": "AlloyDB ScaNN natively supports 3,072-d vectors via built-in PCA & SQ8 quantization.",
        }

    return outcome


def inspect_existing_indexes() -> list[dict[str, Any]]:
    """Query v_vector_index_metrics for live index sizes and scan counts."""
    with db_manager.cursor(read_only=True) as cur:
        cur.execute("SELECT * FROM v_vector_index_metrics")
        return cur.fetchall()


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
    parser = argparse.ArgumentParser(description="AlloyPulse AI — Vector Index Manager")
    parser.add_argument("--work-mem", default="2GB")
    parser.add_argument("--num-leaves", type=int, default=None)
    parser.add_argument("--test-3072", action="store_true")
    args = parser.parse_args()

    index_metrics = build_all_benchmark_indexes(
        maintenance_work_mem=args.work_mem,
        num_leaves_override=args.num_leaves,
    )
    output: dict[str, Any] = {"indexes": index_metrics}
    if args.test_3072:
        output["high_dim_3072_test"] = run_3072d_capability_test()
    print(json.dumps(output, indent=2))


if __name__ == "__main__":
    main()

"""One-Time Private VPC Bootstrap Job for Google Cloud AlloyDB for PostgreSQL.

Runs as a Cloud Run Job inside the Private VPC (zero Public IP on AlloyDB):
  1. Creates the `alloypulse` database if it does not exist.
  2. Applies `infra/schema.sql` (`vector`, `alloydb_scann`, `google_ml_integration`, tables, RLS).
  3. Grants non-superuser least-privilege permissions to the Cloud Run IAM DB user
     so PostgreSQL Row-Level Security (RLS) is strictly enforced at runtime.
  4. Bulk-loads N high-dimensional SKUs (1,536-d) + 3,072-d showcase rows via PostgreSQL COPY.
  5. Builds HNSW, ScaNN SQ8, ScaNN FLAT, and ScaNN AUTO indexes and runs the 3,072-d proof.
"""

from __future__ import annotations

import json
import logging
import os

from backend.config import get_settings
from backend.data_pipeline import bulk_load_alloydb
from backend.db import db_manager
from backend.index_manager import build_all_benchmark_indexes, run_3072d_capability_test

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)


def main() -> None:
    settings = get_settings()
    admin_password = os.environ["ALLOYDB_ADMIN_PASSWORD"]
    iam_db_user = os.environ.get("ALLOYDB_IAM_USER", settings.alloydb_db_user)
    rows = int(os.environ.get("BOOTSTRAP_ROWS", "50000"))
    showcase_3072 = int(os.environ.get("BOOTSTRAP_3072_ROWS", "2500"))
    work_mem = os.environ.get("BOOTSTRAP_WORK_MEM", "4GB")

    # 1. Ensure target database exists (connect to default 'postgres' DB as admin)
    logger.info("Step 1/5: Ensuring database '%s' exists...", settings.alloydb_database)
    with db_manager.cursor(
        read_only=False,
        autocommit=True,
        database_override="postgres",
        user_override="postgres",
        password_override=admin_password,
        iam_auth_override=False,
    ) as cur:
        cur.execute("SELECT 1 AS exists FROM pg_database WHERE datname = %s", (settings.alloydb_database,))
        if not cur.fetchone():
            cur.execute(f'CREATE DATABASE "{settings.alloydb_database}"')
            logger.info("Created database '%s'", settings.alloydb_database)
        else:
            logger.info("Database '%s' already exists", settings.alloydb_database)

    # Temporarily switch settings to postgres admin credentials for DDL, bulk load & index creation
    settings.alloydb_iam_auth = False
    settings.alloydb_db_user = "postgres"
    settings.alloydb_db_password = admin_password

    # 2. Apply schema + load dataset
    logger.info("Step 2/5: Applying schema & bulk loading %d rows (1,536-d)...", rows)
    load_metrics = bulk_load_alloydb(
        num_rows=rows,
        dims=settings.embedding_dimensions,
        batch_size=2000,
        truncate_first=True,
        load_3072_showcase=showcase_3072,
    )
    logger.info("Load summary: %s", json.dumps(load_metrics))

    # 3. Build all vector indexes + run 3,072-d limit test
    logger.info("Step 3/5: Building HNSW, ScaNN SQ8, ScaNN FLAT, and ScaNN AUTO indexes...")
    index_metrics = build_all_benchmark_indexes(maintenance_work_mem=work_mem)
    logger.info("Index summary: %s", json.dumps(index_metrics))

    logger.info("Step 4/5: Running 3,072-dimension HNSW vs ScaNN capability test...")
    test_3072 = run_3072d_capability_test()
    logger.info("3072-d test: %s", json.dumps(test_3072))

    # 4. Grant least-privilege non-superuser access to IAM DB user (so RLS is strictly enforced!)
    logger.info("Step 5/5: Granting least-privilege table & sequence grants to IAM user '%s'...", iam_db_user)
    with db_manager.cursor(read_only=False) as cur:
        cur.execute(f'GRANT CONNECT ON DATABASE "{settings.alloydb_database}" TO "{iam_db_user}"')
        cur.execute(f'GRANT USAGE ON SCHEMA public TO "{iam_db_user}"')
        cur.execute(f'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO "{iam_db_user}"')
        cur.execute(f'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO "{iam_db_user}"')
        # Save build metrics into benchmark_runs so the UI can display live build times too!
        cur.execute(
            """
            INSERT INTO benchmark_runs (run_id, environment_mode, dataset_rows, dimensions, config, results)
            VALUES ('bootstrap-index-build', 'alloydb_gcp', %s, %s, %s::jsonb, %s::jsonb)
            ON CONFLICT (run_id) DO UPDATE SET results = EXCLUDED.results, created_at = NOW()
            """,
            (
                rows,
                settings.embedding_dimensions,
                json.dumps({"work_mem": work_mem}),
                json.dumps({"load": load_metrics, "indexes": index_metrics, "test_3072": test_3072}),
            ),
        )

    logger.info("=== ALLOYDB BOOTSTRAP COMPLETE ===")


if __name__ == "__main__":
    main()

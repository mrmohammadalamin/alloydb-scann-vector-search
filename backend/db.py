"""Unified AlloyDB Connection Manager (GCP IAM Auth + Read Pool Routing + Omni Docker).

Driver-agnostic wrapper ensuring both `pg8000` (via `google-cloud-alloydb-connector`)
and `psycopg` (local AlloyDB Omni) return dictionary rows and support high-speed CSV COPY,
while enforcing PostgreSQL Row-Level Security (RLS) on every tenant transaction.
"""

from __future__ import annotations

import io
import logging
from contextlib import contextmanager
from typing import Any, Generator, Optional

from backend.config import Settings, get_settings

logger = logging.getLogger(__name__)


class DictCursorWrapper:
    """Normalizes `pg8000` and `psycopg` cursors so fetchone/fetchall always return dicts."""

    def __init__(self, raw_cursor: Any) -> None:
        self._cur = raw_cursor

    @property
    def description(self) -> Any:
        return self._cur.description

    def execute(self, sql: str, params: Any = None, **kwargs: Any) -> Any:
        if params is None:
            return self._cur.execute(sql, **kwargs)
        return self._cur.execute(sql, params, **kwargs)

    def _row_to_dict(self, row: Any) -> Any:
        if row is None or isinstance(row, dict):
            return row
        cols = [col[0] for col in (self._cur.description or [])]
        return dict(zip(cols, row))

    def fetchone(self) -> Optional[dict[str, Any]]:
        return self._row_to_dict(self._cur.fetchone())

    def fetchall(self) -> list[dict[str, Any]]:
        rows = self._cur.fetchall()
        if not rows:
            return []
        if isinstance(rows[0], dict):
            return list(rows)
        cols = [col[0] for col in (self._cur.description or [])]
        return [dict(zip(cols, r)) for r in rows]

    def copy_csv(self, copy_sql: str, csv_text: str) -> None:
        """Execute PostgreSQL COPY FROM STDIN cleanly across both psycopg3 and pg8000."""
        if hasattr(self._cur, "copy"):
            with self._cur.copy(copy_sql) as cp:
                cp.write(csv_text)
        else:
            self._cur.execute(copy_sql, stream=io.BytesIO(csv_text.encode("utf-8")))

    def __enter__(self) -> "DictCursorWrapper":
        return self

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        self._cur.close()


class AlloyDBConnectionManager:
    """Manages connections to Google Cloud AlloyDB for PostgreSQL or AlloyDB Omni."""

    def __init__(self, settings: Optional[Settings] = None) -> None:
        self.settings = settings or get_settings()
        self._connector: Any = None

    def _get_gcp_connection(
        self,
        read_only: bool = True,
        database_override: Optional[str] = None,
        user_override: Optional[str] = None,
        password_override: Optional[str] = None,
        iam_auth_override: Optional[bool] = None,
    ) -> Any:
        """Connect via AlloyDB Python Connector using IAM Auth (default) or bootstrap password."""
        from google.cloud.alloydb.connector import Connector, IPTypes

        if self._connector is None:
            self._connector = Connector()

        ip_map = {
            "PRIVATE": IPTypes.PRIVATE,
            "PUBLIC": IPTypes.PUBLIC,
            "PSC": IPTypes.PSC,
        }
        instance_uri = (
            self.settings.read_pool_instance_uri
            if read_only
            else self.settings.primary_instance_uri
        )

        use_iam = self.settings.alloydb_iam_auth if iam_auth_override is None else iam_auth_override
        connect_kwargs: dict[str, Any] = {
            "user": user_override or self.settings.alloydb_db_user,
            "db": database_override or self.settings.alloydb_database,
            "ip_type": ip_map.get(self.settings.alloydb_ip_type, IPTypes.PRIVATE),
            "enable_iam_auth": use_iam,
        }
        if not use_iam:
            pw = password_override if password_override is not None else self.settings.alloydb_db_password
            connect_kwargs["password"] = pw

        return self._connector.connect(instance_uri, "pg8000", **connect_kwargs)

    def _get_omni_connection(self, database_override: Optional[str] = None) -> Any:
        """Connect to local AlloyDB Omni Docker container via psycopg3."""
        import psycopg
        from psycopg.rows import dict_row

        dsn = self.settings.omni_dsn
        if database_override:
            dsn = dsn.rsplit("/", 1)[0] + f"/{database_override}"
        return psycopg.connect(dsn, row_factory=dict_row)

    @contextmanager
    def connection(
        self,
        read_only: bool = False,
        autocommit: bool = False,
        database_override: Optional[str] = None,
        user_override: Optional[str] = None,
        password_override: Optional[str] = None,
        iam_auth_override: Optional[bool] = None,
    ) -> Generator[Any, None, None]:
        """Yield a raw AlloyDB connection (Primary for writes/DDL, Read Pool for AI reads)."""
        if not self.settings.is_live_db:
            raise RuntimeError(
                "Database connection requested in demo mode. "
                "Set ALLOYDB_MODE=alloydb_gcp or ALLOYDB_MODE=alloydb_omni in .env."
            )

        conn = (
            self._get_gcp_connection(
                read_only=read_only,
                database_override=database_override,
                user_override=user_override,
                password_override=password_override,
                iam_auth_override=iam_auth_override,
            )
            if self.settings.alloydb_mode == "alloydb_gcp"
            else self._get_omni_connection(database_override=database_override)
        )
        if autocommit:
            conn.autocommit = True
        try:
            yield conn
            if not autocommit:
                conn.commit()
        except Exception:
            if not autocommit:
                conn.rollback()
            raise
        finally:
            conn.close()

    @contextmanager
    def cursor(
        self,
        read_only: bool = False,
        autocommit: bool = False,
        database_override: Optional[str] = None,
        user_override: Optional[str] = None,
        password_override: Optional[str] = None,
        iam_auth_override: Optional[bool] = None,
    ) -> Generator[DictCursorWrapper, None, None]:
        """Yield a normalized DictCursorWrapper."""
        with self.connection(
            read_only=read_only,
            autocommit=autocommit,
            database_override=database_override,
            user_override=user_override,
            password_override=password_override,
            iam_auth_override=iam_auth_override,
        ) as conn:
            with DictCursorWrapper(conn.cursor()) as cur:
                yield cur

    @contextmanager
    def tenant_cursor(
        self,
        tenant_id: str,
        read_only: bool = True,
        scann_leaves_to_search: Optional[int] = None,
        pre_reordering_neighbors: Optional[int] = None,
        hnsw_ef_search: Optional[int] = None,
    ) -> Generator[DictCursorWrapper, None, None]:
        """Yield a DictCursorWrapper with PostgreSQL RLS & ScaNN/HNSW query-time tuning."""
        with self.cursor(read_only=read_only) as cur:
            cur.execute("SELECT set_config('app.current_tenant_id', %s, true)", (tenant_id,))

            if scann_leaves_to_search is not None:
                cur.execute(
                    "SELECT set_config('scann.num_leaves_to_search', %s, true)",
                    (str(int(scann_leaves_to_search)),),
                )
            if pre_reordering_neighbors is not None:
                cur.execute(
                    "SELECT set_config('scann.pre_reordering_num_neighbors', %s, true)",
                    (str(int(pre_reordering_neighbors)),),
                )
            if hnsw_ef_search is not None:
                cur.execute(
                    "SELECT set_config('hnsw.ef_search', %s, true)",
                    (str(int(hnsw_ef_search)),),
                )

            yield cur

    def health_check(self) -> dict[str, Any]:
        """Verify live AlloyDB connectivity and inspect installed vector/ScaNN extensions."""
        if not self.settings.is_live_db:
            return {
                "connected": False,
                "mode": self.settings.alloydb_mode,
                "extensions": [],
                "message": "Running in Offline Preview Mode (set ALLOYDB_MODE=alloydb_gcp or alloydb_omni for live DB).",
            }

        try:
            with self.cursor(read_only=True) as cur:
                cur.execute("SELECT version() AS version")
                version_row = cur.fetchone()
                version_str = version_row["version"] if version_row else "unknown"

                cur.execute(
                    """
                    SELECT extname, extversion
                    FROM pg_extension
                    WHERE extname IN ('vector', 'alloydb_scann', 'google_ml_integration')
                    ORDER BY extname
                    """
                )
                rows = cur.fetchall()
                extensions = [{"name": r["extname"], "version": r["extversion"]} for r in rows]
                return {
                    "connected": True,
                    "mode": self.settings.alloydb_mode,
                    "version": version_str,
                    "extensions": extensions,
                    "read_pool_enabled": bool(self.settings.alloydb_read_pool_instance),
                    "iam_auth": self.settings.alloydb_iam_auth,
                }
        except Exception as exc:
            logger.warning("AlloyDB health check failed: %s", exc)
            return {
                "connected": False,
                "mode": self.settings.alloydb_mode,
                "extensions": [],
                "error": str(exc),
            }

    def close(self) -> None:
        if self._connector is not None:
            self._connector.close()
            self._connector = None


db_manager = AlloyDBConnectionManager()

"""Configuration management for AlloyPulse AI (Dual-Mode: GCP AlloyDB, Omni Docker, Demo)."""

from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Connection mode
    alloydb_mode: Literal["alloydb_gcp", "alloydb_omni", "demo"] = Field(
        default="demo",
        alias="ALLOYDB_MODE",
    )

    # Google Cloud & Vertex AI
    gcp_project_id: str = Field(default="", alias="GCP_PROJECT_ID")
    gcp_region: str = Field(default="us-central1", alias="GCP_REGION")
    gemini_model: str = Field(default="gemini-2.5-flash", alias="GEMINI_MODEL")
    embedding_model: str = Field(default="gemini-embedding-001", alias="EMBEDDING_MODEL")
    embedding_dimensions: int = Field(default=1536, alias="EMBEDDING_DIMENSIONS")

    # AlloyDB for PostgreSQL (GCP)
    alloydb_cluster: str = Field(default="alloypulse-cluster", alias="ALLOYDB_CLUSTER")
    alloydb_primary_instance: str = Field(
        default="alloypulse-primary", alias="ALLOYDB_PRIMARY_INSTANCE"
    )
    alloydb_read_pool_instance: str = Field(
        default="alloypulse-read-pool", alias="ALLOYDB_READ_POOL_INSTANCE"
    )
    alloydb_database: str = Field(default="alloypulse", alias="ALLOYDB_DATABASE")
    alloydb_ip_type: Literal["PRIVATE", "PUBLIC", "PSC"] = Field(
        default="PRIVATE", alias="ALLOYDB_IP_TYPE"
    )
    alloydb_iam_auth: bool = Field(default=True, alias="ALLOYDB_IAM_AUTH")
    alloydb_db_user: str = Field(default="postgres", alias="ALLOYDB_DB_USER")
    alloydb_db_password: str = Field(default="", alias="ALLOYDB_DB_PASSWORD")

    # AlloyDB Omni (Local Docker)
    omni_host: str = Field(default="127.0.0.1", alias="OMNI_HOST")
    omni_port: int = Field(default=5432, alias="OMNI_PORT")
    omni_database: str = Field(default="alloypulse", alias="OMNI_DATABASE")
    omni_user: str = Field(default="postgres", alias="OMNI_USER")
    omni_password: str = Field(default="alloydb_local_dev_password", alias="OMNI_PASSWORD")

    # ScaNN Tuning Defaults
    scann_num_leaves: int = Field(default=1000, alias="SCANN_NUM_LEAVES")
    scann_num_leaves_to_search: int = Field(default=15, alias="SCANN_NUM_LEAVES_TO_SEARCH")
    scann_pre_reordering_num_neighbors: int = Field(
        default=100, alias="SCANN_PRE_REORDERING_NUM_NEIGHBORS"
    )
    scann_default_quantizer: Literal["SQ8", "FLAT"] = Field(
        default="SQ8", alias="SCANN_DEFAULT_QUANTIZER"
    )

    # API & Dataset Defaults
    api_host: str = Field(default="0.0.0.0", alias="API_HOST")
    api_port: int = Field(default=8080, alias="API_PORT")
    default_dataset_size: int = Field(default=100000, alias="DEFAULT_DATASET_SIZE")

    @property
    def primary_instance_uri(self) -> str:
        return (
            f"projects/{self.gcp_project_id}/locations/{self.gcp_region}"
            f"/clusters/{self.alloydb_cluster}/instances/{self.alloydb_primary_instance}"
        )

    @property
    def read_pool_instance_uri(self) -> str:
        instance = self.alloydb_read_pool_instance or self.alloydb_primary_instance
        return (
            f"projects/{self.gcp_project_id}/locations/{self.gcp_region}"
            f"/clusters/{self.alloydb_cluster}/instances/{instance}"
        )

    @property
    def omni_dsn(self) -> str:
        return (
            f"postgresql://{self.omni_user}:{self.omni_password}"
            f"@{self.omni_host}:{self.omni_port}/{self.omni_database}"
        )

    @property
    def is_live_db(self) -> bool:
        return self.alloydb_mode in ("alloydb_gcp", "alloydb_omni")


@lru_cache
def get_settings() -> Settings:
    return Settings()

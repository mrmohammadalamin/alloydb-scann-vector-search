"""High-Dimensional Embedding Service (Vertex AI gemini-embedding-001 + Clustered Local Encoder).

Supports:
1. Vertex AI `gemini-embedding-001` with Matryoshka Representation Learning (MRL)
   at 1,536-d (for apples-to-apples HNSW vs ScaNN benchmarks) or 3,072-d (ScaNN showcase).
2. Deterministic semantic-cluster encoder for fast 100K-1M row benchmark corpus generation
   preserving real cluster geometry (K-means leaves, cosine similarity, and recall curves).
"""

from __future__ import annotations

import hashlib
import logging
import re
from typing import Sequence

import numpy as np

from backend.config import Settings, get_settings

logger = logging.getLogger(__name__)

# Semantic anchors matching our enterprise multi-tenant catalog taxonomy so local
# fallback vectors preserve realistic neighborhood topology and cosine similarity.
SEMANTIC_TOPICS: dict[str, list[str]] = {
    "alpine_waterproof": [
        "waterproof", "alpine", "hiking", "jacket", "gore-tex", "shell", "mountaineering",
        "storm", "sub-zero", "insulated", "boot", "boots", "trekking", "trail", "outdoor",
    ],
    "ultralight_camp": [
        "ultralight", "tent", "sleeping", "bag", "backpacking", "camp", "camping", "stove",
        "titanium", "down", "pack", "backpack", "hammock", "bivy", "lantern",
    ],
    "smart_audio_compute": [
        "noise-canceling", "headphones", "wireless", "bluetooth", "earbuds", "speaker",
        "laptop", "workstation", "usb-c", "thunderbolt", "monitor", "4k", "oled", "ssd",
    ],
    "edge_ai_hardware": [
        "gpu", "npu", "server", "router", "wifi-7", "mesh", "camera", "drone", "sensor",
        "smartwatch", "wearable", "battery", "solar", "charger", "gan",
    ],
    "eco_home_kitchen": [
        "organic", "bamboo", "sustainable", "recycled", "espresso", "ceramic", "linen",
        "air-purifier", "hepa", "ergonomic", "standing", "desk", "chair", "lamp", "led",
    ],
    "wellness_hydration": [
        "thermal", "flask", "insulated", "bottle", "filter", "purifier", "yoga", "mat",
        "recovery", "massage", "compression", "running", "cycling", "helmet",
    ],
}


class EmbeddingService:
    """Generates normalized high-dimensional vectors via Vertex AI or deterministic fallback."""

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()
        self._vertex_model = None
        self._topic_basis: dict[int, dict[str, np.ndarray]] = {}

    def _get_topic_basis(self, dims: int) -> dict[str, np.ndarray]:
        """Create reproducible orthogonal-ish topic basis vectors for a given dimensionality."""
        if dims not in self._topic_basis:
            basis: dict[str, np.ndarray] = {}
            for idx, topic in enumerate(SEMANTIC_TOPICS):
                rng = np.random.default_rng(seed=4200 + idx * 97 + dims)
                vec = rng.standard_normal(dims).astype(np.float32)
                basis[topic] = vec / (np.linalg.norm(vec) + 1e-8)
            self._topic_basis[dims] = basis
        return self._topic_basis[dims]

    def _try_vertex_embed(self, texts: list[str], dims: int) -> list[list[float]] | None:
        """Attempt live Vertex AI `gemini-embedding-001` MRL embedding if GCP is configured."""
        if not self.settings.gcp_project_id or self.settings.gcp_project_id == "your-gcp-project-id":
            return None
        try:
            from langchain_google_vertexai import VertexAIEmbeddings

            if self._vertex_model is None:
                self._vertex_model = VertexAIEmbeddings(
                    model_name=self.settings.embedding_model,
                    project=self.settings.gcp_project_id,
                    location=self.settings.gcp_region,
                )
            vectors = self._vertex_model.embed_documents(texts, output_dimensionality=dims)
            return vectors
        except Exception as exc:
            logger.debug("Vertex AI embedding unavailable, using clustered local encoder: %s", exc)
            return None

    def encode_clustered_local(self, text: str, dims: int | None = None) -> list[float]:
        """Deterministic semantic-cluster vector preserving realistic ScaNN K-means partitions."""
        d = dims or self.settings.embedding_dimensions
        basis = self._get_topic_basis(d)
        tokens = set(re.findall(r"[a-z0-9-]+", text.lower()))

        acc = np.zeros(d, dtype=np.float32)
        matched_any = False

        for topic, keywords in SEMANTIC_TOPICS.items():
            overlap = len(tokens.intersection(keywords))
            if overlap > 0:
                acc += basis[topic] * (1.2 + 0.55 * overlap)
                matched_any = True

        # Add token-level hashed projections for fine-grained lexical/semantic discrimination
        for tok in list(tokens)[:32]:
            digest = hashlib.blake2b(tok.encode("utf-8"), digest_size=8).digest()
            seed = int.from_bytes(digest, "little")
            rng = np.random.default_rng(seed)
            # Sparse random projection across 24 coordinates per token for fast high-dim encoding
            indices = rng.integers(0, d, size=24)
            signs = rng.choice([-1.0, 1.0], size=24).astype(np.float32)
            acc[indices] += signs * (0.18 if matched_any else 0.45)

        # Add deterministic per-SKU dense semantic spread so each product occupies a distinct
        # point within its topic cluster (prevents artificial cosine-distance ties during Recall@10)
        sku_digest = hashlib.blake2b(text.encode("utf-8"), digest_size=8).digest()
        sku_rng = np.random.default_rng(int.from_bytes(sku_digest, "little"))
        dense_spread = sku_rng.standard_normal(d).astype(np.float32)
        dense_spread /= float(np.linalg.norm(dense_spread)) + 1e-8
        acc += dense_spread * (0.45 if matched_any else 0.85)

        norm = float(np.linalg.norm(acc))
        if norm < 1e-8:
            rng = np.random.default_rng(abs(hash(text)) % (2**32))
            acc = rng.standard_normal(d).astype(np.float32)
            norm = float(np.linalg.norm(acc))

        return (acc / norm).astype(np.float32).tolist()

    def embed_query(self, text: str, dims: int | None = None, prefer_vertex: bool = True) -> list[float]:
        d = dims or self.settings.embedding_dimensions
        if prefer_vertex:
            live = self._try_vertex_embed([text], dims=d)
            if live:
                return live[0]
        return self.encode_clustered_local(text, dims=d)

    def embed_batch(
        self,
        texts: Sequence[str],
        dims: int | None = None,
        prefer_vertex: bool = False,
    ) -> list[list[float]]:
        d = dims or self.settings.embedding_dimensions
        if prefer_vertex:
            live = self._try_vertex_embed(list(texts), dims=d)
            if live:
                return live
        return [self.encode_clustered_local(t, dims=d) for t in texts]


def format_pgvector(vec: Sequence[float]) -> str:
    """Format a float vector as a compact pgvector literal string."""
    return "[" + ",".join(f"{x:.5f}" for x in vec) + "]"


embedding_service = EmbeddingService()

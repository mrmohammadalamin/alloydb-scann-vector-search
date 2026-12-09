#!/usr/bin/env bash
# ==============================================================================
# AlloyPulse AI — One-Command Teardown Script (Bash)
# Deletes Cloud Run service and AlloyDB cluster immediately after recording demo.
# ==============================================================================
set -euo pipefail

PROJECT_ID="${GCP_PROJECT_ID:-construction-464020}"
REGION="${GCP_REGION:-us-central1}"
CLUSTER_ID="${ALLOYDB_CLUSTER:-alloypulse-cluster}"
SERVICE_NAME="alloypulse-ai"

echo ">>> 1. Deleting Cloud Run service & bootstrap job..."
gcloud run services delete "${SERVICE_NAME}" --region="${REGION}" --project="${PROJECT_ID}" --quiet || true
gcloud run jobs delete alloypulse-bootstrap --region="${REGION}" --project="${PROJECT_ID}" --quiet || true

echo ">>> 2. Deleting AlloyDB cluster & instances (${CLUSTER_ID})..."
gcloud alloydb clusters delete "${CLUSTER_ID}" --region="${REGION}" --project="${PROJECT_ID}" --force --quiet || true

echo ">>> 3. Deleting Artifact Registry repo..."
gcloud artifacts repositories delete alloypulse-repo --location="${REGION}" --project="${PROJECT_ID}" --quiet || true

echo ">>> 4. Verifying remaining AlloyDB clusters..."
gcloud alloydb clusters list --region="${REGION}" --project="${PROJECT_ID}"

echo ">>> Teardown complete. AlloyDB compute billing has stopped."

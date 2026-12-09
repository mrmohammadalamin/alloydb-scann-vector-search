#!/usr/bin/env bash
# ==============================================================================
# AlloyPulse AI — Google Cloud AlloyDB for PostgreSQL + Cloud Run Provisioning
# ==============================================================================
set -euo pipefail

PROJECT_ID="${GCP_PROJECT_ID:?Set GCP_PROJECT_ID before running}"
REGION="${GCP_REGION:-us-central1}"
NETWORK="${GCP_VPC_NETWORK:-default}"
CLUSTER_ID="${ALLOYDB_CLUSTER:-alloypulse-cluster}"
PRIMARY_ID="${ALLOYDB_PRIMARY_INSTANCE:-alloypulse-primary}"
READ_POOL_ID="${ALLOYDB_READ_POOL_INSTANCE:-alloypulse-read-pool}"
DB_NAME="${ALLOYDB_DATABASE:-alloypulse}"
SERVICE_NAME="alloypulse-ai"
SA_NAME="alloypulse-agent"
SA_EMAIL="${SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"

echo ">>> 1. Enabling required Google Cloud APIs..."
gcloud services enable \
  alloydb.googleapis.com \
  compute.googleapis.com \
  servicenetworking.googleapis.com \
  aiplatform.googleapis.com \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  secretmanager.googleapis.com \
  --project="${PROJECT_ID}"

echo ">>> 2. Creating Service Account for Least-Privilege IAM DB Auth & Vertex AI..."
gcloud iam service-accounts create "${SA_NAME}" \
  --display-name="AlloyPulse AI Data Agent" \
  --project="${PROJECT_ID}" || true

for ROLE in \
  "roles/alloydb.client" \
  "roles/alloydb.databaseUser" \
  "roles/aiplatform.user" \
  "roles/serviceusage.serviceUsageConsumer"; do
  gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
    --member="serviceAccount:${SA_EMAIL}" \
    --role="${ROLE}" --quiet
done

echo ">>> 3. Allocating Private Service Access IP range for AlloyDB..."
gcloud compute addresses create alloydb-psa-range \
  --global \
  --purpose=VPC_PEERING \
  --prefix-length=16 \
  --network="${NETWORK}" \
  --project="${PROJECT_ID}" || true

gcloud services vpc-peerings connect \
  --service=servicenetworking.googleapis.com \
  --ranges=alloydb-psa-range \
  --network="${NETWORK}" \
  --project="${PROJECT_ID}" || true

echo ">>> 4. Creating AlloyDB Cluster (PostgreSQL 16)..."
gcloud alloydb clusters create "${CLUSTER_ID}" \
  --region="${REGION}" \
  --network="${NETWORK}" \
  --password="${ALLOYDB_ADMIN_PASSWORD:?Set ALLOYDB_ADMIN_PASSWORD}" \
  --project="${PROJECT_ID}"

echo ">>> 5. Creating AlloyDB Primary Instance (4 vCPU / 32 GB RAM) with ScaNN & ML flags..."
gcloud alloydb instances create "${PRIMARY_ID}" \
  --cluster="${CLUSTER_ID}" \
  --region="${REGION}" \
  --instance-type=PRIMARY \
  --cpu-count=4 \
  --database-flags="alloydb.iam_authentication=on,google_ml_integration.enable_model_support=on,scann.enable_preview_features=on,google_db_advisor.enable_vector_index_advisor=on" \
  --project="${PROJECT_ID}"

echo ">>> 6. Creating AlloyDB Read Pool (2 nodes x 4 vCPU) for Horizontal AI Agent Scaling..."
gcloud alloydb instances create "${READ_POOL_ID}" \
  --cluster="${CLUSTER_ID}" \
  --region="${REGION}" \
  --instance-type=READ_POOL \
  --cpu-count=4 \
  --read-pool-node-count=2 \
  --database-flags="alloydb.iam_authentication=on,scann.enable_preview_features=on" \
  --project="${PROJECT_ID}"

echo ">>> 7. Creating IAM Database User (Zero Static Passwords)..."
gcloud alloydb users create "${SA_EMAIL}" \
  --cluster="${CLUSTER_ID}" \
  --region="${REGION}" \
  --type=IAM_BASED \
  --project="${PROJECT_ID}" || true

echo ">>> 8. Building & Deploying AlloyPulse AI to Cloud Run with Direct VPC Egress..."
gcloud run deploy "${SERVICE_NAME}" \
  --source=. \
  --region="${REGION}" \
  --service-account="${SA_EMAIL}" \
  --network="${NETWORK}" \
  --subnet="${NETWORK}" \
  --vpc-egress=private-ranges-only \
  --memory=2Gi \
  --cpu=2 \
  --min-instances=0 \
  --max-instances=10 \
  --allow-unauthenticated \
  --set-env-vars="ALLOYDB_MODE=alloydb_gcp,GCP_PROJECT_ID=${PROJECT_ID},GCP_REGION=${REGION},ALLOYDB_CLUSTER=${CLUSTER_ID},ALLOYDB_PRIMARY_INSTANCE=${PRIMARY_ID},ALLOYDB_READ_POOL_INSTANCE=${READ_POOL_ID},ALLOYDB_DATABASE=${DB_NAME},ALLOYDB_IAM_AUTH=true,ALLOYDB_DB_USER=${SA_NAME}@${PROJECT_ID}.iam" \
  --project="${PROJECT_ID}"

echo ">>> Deployment Complete!"

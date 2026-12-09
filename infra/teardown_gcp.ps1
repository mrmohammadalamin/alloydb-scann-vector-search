# ==============================================================================
# AlloyPulse AI — One-Command Teardown Script (Windows PowerShell)
# Deletes Cloud Run service, AlloyDB instances, and AlloyDB cluster so billing stops immediately.
# ==============================================================================
$ErrorActionPreference = "Continue"

$PROJECT_ID = "construction-464020"
$REGION = "us-central1"
$CLUSTER_ID = "alloypulse-cluster"
$SERVICE_NAME = "alloypulse-ai"

Write-Host ">>> 1. Deleting Cloud Run service & bootstrap job..." -ForegroundColor Yellow
gcloud run services delete $SERVICE_NAME --region=$REGION --project=$PROJECT_ID --quiet
gcloud run jobs delete alloypulse-bootstrap --region=$REGION --project=$PROJECT_ID --quiet

Write-Host ">>> 2. Deleting AlloyDB cluster and all instances ($CLUSTER_ID) with --force..." -ForegroundColor Yellow
gcloud alloydb clusters delete $CLUSTER_ID --region=$REGION --project=$PROJECT_ID --force --quiet

Write-Host ">>> 3. Deleting Artifact Registry repo (alloypulse-repo)..." -ForegroundColor Yellow
gcloud artifacts repositories delete alloypulse-repo --location=$REGION --project=$PROJECT_ID --quiet

Write-Host ">>> 4. Verifying no AlloyDB clusters remain..." -ForegroundColor Cyan
gcloud alloydb clusters list --region=$REGION --project=$PROJECT_ID

Write-Host ">>> Teardown Complete! AlloyDB hourly compute billing has stopped." -ForegroundColor Green

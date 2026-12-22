#!/bin/bash
# Sets up the worker's Cloud Run job for one environment, then runs it twice: `ingest` and `stale`.
# In Cloud Shell, signed in as the project owner:  bash apps/worker/setup.sh test|prod
# The key must already be in Secret Manager as supabase-service-role-<environment>; it is never printed.
# Safe to run again. Creates no schedule (see README.md).
set -euo pipefail
export CLOUDSDK_CORE_DISABLE_PROMPTS=1 # a question hidden by >/dev/null would look like a freeze
cd "$(dirname "$0")/../.."

E=${1:-}; P=tanmaysaachi-web; R=asia-south1
case $E in
  test) DB=https://xrexpxuliwuvsegkaxdj.supabase.co; SITE=https://test.tanmaysaachi.org ;;
  prod) DB=https://yvrkzyzsltyfemzsgrqk.supabase.co; SITE=https://tanmaysaachi.org ;;
  *) echo "Usage: bash apps/worker/setup.sh test|prod"; exit 2 ;;
esac
JOB=tanmaysaachi-worker-$E
SA=worker-$E@$P.iam.gserviceaccount.com
IMAGE=$R-docker.pkg.dev/$P/worker/tanmaysaachi-worker:$E
gcloud config set project "$P"

# Google needs up to 7 minutes before a new account or permission works everywhere.
retry() {
  for i in 1 2 3 4 5 6 7 8; do "$@" && return; echo "Not ready yet, trying again in a minute ($i of 8)" >&2; sleep 60; done
  echo "STOPPED: still refused. The last ERROR above says why." >&2; return 1
}

echo "== 1/5 Checking the key"
KEY=$(gcloud secrets versions access latest --secret "supabase-service-role-$E") ||
  { echo "STOPPED: could not read supabase-service-role-$E. The key is not the problem, do not make a new one. Use the project owner's Google account and click Authorize, then run this again."; exit 1; }
[[ $KEY =~ ^sb_secret_[^[:space:]]+$ ]] ||
  { echo "STOPPED: the saved value is not a secret key. It must start with sb_secret_ and have no space or line break."; exit 1; }
# From stdin, so the key is in no command line. Only this database's secret key can read this table.
FLAGS=$(printf 'apikey: %s' "$KEY" | curl -fsS -H @- "$DB/rest/v1/feature_flags?select=key&enabled=is.true") ||
  { echo "STOPPED: 401 above means the key belongs to another database than $DB. Anything else: the key is not the problem, do not make a new one."; exit 1; }
echo "The key works. Switched on in this database: $FLAGS"
if [[ $E != prod && $FLAGS =~ live_ingestion|outbound_alerts|retention_job|rank_tracking ]]; then
  echo "STOPPED: switch off live_ingestion, outbound_alerts, retention_job and rank_tracking in the admin settings first"; exit 1
fi

echo "== 2/5 Account and image store"
gcloud services enable run.googleapis.com artifactregistry.googleapis.com iam.googleapis.com
gcloud artifacts repositories describe worker --location "$R" >/dev/null 2>&1 ||
  gcloud artifacts repositories create worker --location "$R" --repository-format docker
gcloud iam service-accounts describe "$SA" >/dev/null 2>&1 ||
  gcloud iam service-accounts create "worker-$E" --display-name "Worker ($E)"
HAVE=$(gcloud secrets list --format='value(name.basename())')
SECRETS=
for pair in SUPABASE_SERVICE_ROLE_KEY=supabase-service-role REVALIDATE_SECRET=revalidate-secret UNSUBSCRIBE_SECRET=unsubscribe-secret \
  RAZORPAY_KEY_ID=razorpay-key-id RAZORPAY_KEY_SECRET=razorpay-key-secret \
  DATAFORSEO_LOGIN=dataforseo-login DATAFORSEO_PASSWORD=dataforseo-password; do
  name=${pair#*=}-$E
  grep -qx "$name" <<< "$HAVE" || { echo "No secret $name: optional, the worker runs without ${pair%%=*}"; continue; }
  retry gcloud secrets add-iam-policy-binding "$name" --member "serviceAccount:$SA" --role roles/secretmanager.secretAccessor >/dev/null
  SECRETS+=${SECRETS:+,}${pair%%=*}=$name:latest
done

echo "== 3/5 Building (2 to 5 minutes)"
git --no-pager log -1 --format='Version %h of %cs'
gcloud auth configure-docker "$R-docker.pkg.dev"
docker build -f apps/worker/Dockerfile -t "$IMAGE" .
# Cloud Shell is sometimes refused by the image store ("connection refused"); Cloud Build uploads from Google's side.
docker push "$IMAGE" || docker push "$IMAGE" || {
  echo "The upload from Cloud Shell was refused. Building in Cloud Build instead (2 to 4 minutes)."
  gcloud builds submit . --region "$R" --config apps/worker/cloudbuild.yaml --substitutions "_IMAGE=$IMAGE"
}

echo "== 4/5 Creating the job"
retry gcloud run jobs deploy "$JOB" --region "$R" --image "$IMAGE" --service-account "$SA" \
  --update-env-vars "SUPABASE_URL=$DB,SITE_URL=$SITE" --update-secrets "$SECRETS" --max-retries 0 --task-timeout 60m

echo "== 5/5 The job is set up. Two first runs (ingest reads nothing while live_ingestion is off)"
gcloud run jobs execute "$JOB" --region "$R" --wait
gcloud run jobs execute "$JOB" --region "$R" --args stale --wait
echo "WORKER_DONE $E"

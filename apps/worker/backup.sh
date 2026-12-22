#!/bin/bash
# Sets up a nightly copy of the database for one environment, and takes the first one now (TDD §7.6).
# In Cloud Shell, signed in as the project owner:  bash apps/worker/backup.sh test|prod
# Asks once for the database's connection string: Supabase, Connect, Session pooler, with the password filled in.
# It is typed hidden, kept in Secret Manager and never printed. Safe to run again.
# Not copied: pictures and PDFs in Supabase Storage. How to restore: docs/operations.md.
set -euo pipefail
export CLOUDSDK_CORE_DISABLE_PROMPTS=1

E=${1:-}; P=tanmaysaachi-web; R=asia-south1
case $E in
  test) REF=xrexpxuliwuvsegkaxdj ;;
  prod) REF=yvrkzyzsltyfemzsgrqk ;;
  *) echo "Usage: bash apps/worker/backup.sh test|prod"; exit 2 ;;
esac
JOB=tanmaysaachi-backup-$E; SECRET=supabase-db-url-$E; BUCKET=$P-backup-$E
SA=backup-$E@$P.iam.gserviceaccount.com
gcloud config set project "$P"

# Google needs up to 7 minutes before a new account or permission works everywhere.
retry() {
  for i in 1 2 3 4 5 6 7 8; do "$@" && return; echo "Not ready yet, trying again in a minute ($i of 8)" >&2; sleep 60; done
  echo "STOPPED: still refused. The last ERROR above says why." >&2; return 1
}

echo "== 1/4 The connection string"
gcloud services enable run.googleapis.com secretmanager.googleapis.com storage.googleapis.com iam.googleapis.com cloudscheduler.googleapis.com
if ! gcloud secrets describe "$SECRET" >/dev/null 2>&1; then
  read -rsp "Paste the Session pooler connection string (nothing will show), then Enter: " URL; echo
  # The direct address is IPv6 only, which Cloud Run cannot reach; the transaction pooler (6543) cannot be copied from.
  [[ $URL =~ ^postgres(ql)?://postgres\.$REF:[^@[:space:]]+@[a-z0-9.-]+\.pooler\.supabase\.com:5432/postgres$ && $URL != *YOUR-PASSWORD* ]] ||
    { echo "STOPPED: not the Session pooler address (port 5432) of the $E database with its password. A password with symbols must be percent-encoded."; exit 1; }
  printf %s "$URL" | gcloud secrets create "$SECRET" --data-file=-
fi

echo "== 2/4 Private storage, copies are deleted after 30 days"
gcloud storage buckets describe "gs://$BUCKET" >/dev/null 2>&1 ||
  gcloud storage buckets create "gs://$BUCKET" --location "$R" --uniform-bucket-level-access --public-access-prevention
gcloud storage buckets update "gs://$BUCKET" --lifecycle-file=<(echo '{"rule":[{"action":{"type":"Delete"},"condition":{"age":30}}]}')
gcloud iam service-accounts describe "$SA" >/dev/null 2>&1 ||
  gcloud iam service-accounts create "backup-$E" --display-name "Database copy ($E)"
retry gcloud secrets add-iam-policy-binding "$SECRET" --member "serviceAccount:$SA" --role roles/secretmanager.secretAccessor >/dev/null
# The role Google asks for to write to a mounted bucket. The bucket's own soft delete keeps a removed copy 7 more days.
retry gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" --member "serviceAccount:$SA" --role roles/storage.objectUser >/dev/null

echo "== 3/4 The job"
# Our own schemas whole; from Supabase's, only the staff sign-ins ours depend on.
# Read back before it is stored, so a broken copy fails the run.
COPY='export PGSSLMODE=require; umask 077; N=$(date -u +%Y-%m-%d-%H%M)
pg_dump "$DATABASE_URL" -Fc -n public -n app -f /tmp/site.dump
pg_dump "$DATABASE_URL" -Fc -a -t auth.users -t auth.identities -t auth.mfa_factors -f /tmp/accounts.dump
pg_restore -l /tmp/site.dump | grep -q "TABLE DATA public organisation_record"
pg_restore -l /tmp/accounts.dump | grep -q "TABLE DATA auth users"
cp /tmp/site.dump "/backup/$N-site.dump"; cp /tmp/accounts.dump "/backup/$N-accounts.dump"
ls -l /backup | tail -n 2; echo BACKUP_OK'
retry gcloud run jobs deploy "$JOB" --region "$R" --image docker.io/library/postgres:17-alpine --service-account "$SA" \
  --update-secrets "DATABASE_URL=$SECRET:latest" --memory 1Gi --max-retries 1 --task-timeout 30m \
  --add-volume "name=backup,type=cloud-storage,bucket=$BUCKET" --add-volume-mount "volume=backup,mount-path=/backup" \
  --command sh --args "^@@^-ec@@$COPY"
gcloud run jobs execute "$JOB" --region "$R" --wait
gcloud storage ls -l "gs://$BUCKET"

echo "== 4/4 Every night at 01:00 IST"
gcloud run jobs add-iam-policy-binding "$JOB" --region "$R" --member "serviceAccount:$SA" --role roles/run.invoker >/dev/null
gcloud scheduler jobs describe "$JOB" --location "$R" >/dev/null 2>&1 ||
  gcloud scheduler jobs create http "$JOB" --location "$R" --schedule "0 1 * * *" --time-zone Asia/Kolkata --http-method POST \
    --oauth-service-account-email "$SA" --uri "https://run.googleapis.com/v2/projects/$P/locations/$R/jobs/$JOB:run"
echo "BACKUP_DONE $E"

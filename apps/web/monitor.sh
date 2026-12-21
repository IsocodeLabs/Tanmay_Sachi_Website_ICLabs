#!/bin/bash
# Emails someone when the site is down, failing or slow, or a scheduled job fails (TDD §15.2).
# In Cloud Shell, signed in as the project owner:  bash apps/web/monitor.sh test|prod <email address>
# Safe to run again: what exists is left as it is. To change a limit, edit it in the console (Monitoring, Alerting).
set -euo pipefail
export CLOUDSDK_CORE_DISABLE_PROMPTS=1

E=${1:-}; MAIL=${2:-}; P=tanmaysaachi-web
case $E in
  test) HOST=test.tanmaysaachi.org; SVC=tanmaysaachi-web-test ;;
  prod) HOST=tanmaysaachi.org; SVC=tanmaysaachi-web ;;
  *) MAIL= ;;
esac
[[ $MAIL == ?*@?*.?* ]] || { echo "Usage: bash apps/web/monitor.sh test|prod <email address>"; exit 2; }
gcloud config set project "$P"
gcloud services enable monitoring.googleapis.com

echo "== 1/3 Who is emailed"
channel() { gcloud beta monitoring channels list --filter "type=email AND labels.email_address=\"$MAIL\"" --format 'value(name)' --limit 1; }
CHANNEL=$(channel)
if [[ -z $CHANNEL ]]; then
  gcloud beta monitoring channels create --display-name "Website alerts" --type email --channel-labels "email_address=$MAIL"
  CHANNEL=$(channel)
fi
[[ -n $CHANNEL ]] || { echo "STOPPED: the email address was not saved"; exit 1; }

echo "== 2/3 Pages looked at every 5 minutes from several continents"
CHECKS=$(gcloud monitoring uptime list-configs --format 'value(displayName)')
for path in /en /hi /en/schemes /api/health; do
  name="$HOST$path"
  grep -qxF "$name" <<< "$CHECKS" ||
    gcloud monitoring uptime create "$name" --resource-type uptime-url --resource-labels "host=$HOST,project_id=$P" \
      --protocol https --validate-ssl true --path "$path" --period 5 --timeout 30
done

echo "== 3/3 The alerts"
POLICIES=$(gcloud monitoring policies list --format 'value(displayName)')
# policy <name> <filter> <aligner> <reducer> <group by> <window s> <limit> <lasting s> <what to do>
policy() {
  grep -qxF "$1" <<< "$POLICIES" && return
  gcloud monitoring policies create --notification-channels "$CHANNEL" --policy-from-file <(cat <<JSON
{"displayName": "$1", "combiner": "OR", "documentation": {"mimeType": "text/markdown", "content": "$9"},
 "conditions": [{"displayName": "$1", "conditionThreshold": {"filter": "${2//\"/\\\"}",
  "aggregations": [{"alignmentPeriod": "$6s", "perSeriesAligner": "$3", "crossSeriesReducer": "$4", "groupByFields": ["$5"]}],
  "comparison": "COMPARISON_GT", "thresholdValue": $7, "duration": "$8s", "trigger": {"count": 1}}}]}
JSON
)
}
DOC="See 'The site is down' in docs/operations.md in the repository."
RUN="resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"$SVC\" AND metric.type=\"run.googleapis.com"
policy "$HOST is down" "metric.type=\"monitoring.googleapis.com/uptime_check/check_passed\" AND resource.type=\"uptime_url\" AND resource.labels.host=\"$HOST\"" \
  ALIGN_NEXT_OLDER REDUCE_COUNT_FALSE metric.label.check_id 1200 1 300 "$DOC"
policy "$HOST answers with errors" "$RUN/request_count\" AND metric.labels.response_code_class=\"5xx\"" \
  ALIGN_DELTA REDUCE_SUM resource.label.service_name 600 5 0 "More than 5 failed answers in 10 minutes. $DOC"
policy "$HOST is slow" "$RUN/request_latencies\"" \
  ALIGN_PERCENTILE_95 REDUCE_MAX resource.label.service_name 300 5000 900 "One answer in 20 took over 5 seconds, for 15 minutes. $DOC"
policy "A scheduled job failed ($E)" "resource.type=\"cloud_run_job\" AND resource.labels.job_name=ends_with(\"-$E\") AND metric.type=\"run.googleapis.com/job/completed_execution_count\" AND metric.labels.result=\"failed\"" \
  ALIGN_DELTA REDUCE_SUM resource.label.job_name 600 0 0 "Google Cloud console, Cloud Run, Jobs, the job's last execution, Logs. The next scheduled run tries again."
echo "MONITOR_DONE $E: Google sends no test email; docs/operations.md says how to check that one arrives"

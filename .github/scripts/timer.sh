#!/bin/bash
# The light check behind the timer. Starts "Refresh data and publish" when the last run of it began 50 minutes ago or earlier.
# Says wait=yes when the next look can be arranged with the environment "hourly" (README, "A real clock"): it has a wait timer, and
# no other run is waiting there already. Without that wait timer nothing is arranged, because such a chain would never pause.
set -euo pipefail
now=$(date +%s)
runs=$(gh run list --workflow pages.yml --branch main --limit 20 --json status,createdAt)
busy=$(jq '[.[] | select(.status != "completed")] | length' <<< "$runs")
last=$(jq '[.[].createdAt | fromdateiso8601] | max // 0' <<< "$runs")
if [ "$busy" -gt 0 ]; then
  echo "A refresh is running."
elif [ $((now - last)) -lt 3000 ]; then
  echo "The last refresh began $(((now - last) / 60)) minutes ago."
else
  gh workflow run pages.yml --ref main -f timer=true
  echo "Started a refresh."
fi
wait=no
if pause=$(gh api "repos/$GH_REPO/environments/hourly" --jq '[.protection_rules[]? | select(.type == "wait_timer") | .wait_timer] | max // 0' 2>/dev/null) &&
  [[ $pause =~ ^[0-9]+$ ]] && [ "$pause" -ge 20 ] &&
  [ "$(gh run list --workflow timer.yml --status waiting --limit 5 --json databaseId --jq length)" = 0 ]; then
  wait=yes
  echo "The next look is in $pause minutes."
fi
echo "wait=$wait" >> "$GITHUB_OUTPUT"

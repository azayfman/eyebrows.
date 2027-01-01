#!/bin/bash
# GitHub switches the timers of a public repository off after 60 days without a change of the code, and offers to switch them on again.
# From day 40 on every refresh does that by itself. When it does not work any more, the owner gets an issue from day 50 on.
set -euo pipefail
last=$(gh api "repos/$GH_REPO/commits/$GITHUB_SHA" --jq .commit.committer.date)
days=$((($(date +%s) - $(date -d "$last" +%s)) / 86400))
bad=
if [ "$days" -ge 40 ]; then
  for w in pages.yml timer.yml checks.yml; do
    gh api --silent -X PUT "repos/$GH_REPO/actions/workflows/$w/enable" || bad=1
  done
  echo "$days days without a change of the code. Timers switched on again: $([ -n "$bad" ] && echo 'no' || echo 'yes')."
fi
BODY=
if [ -n "$bad" ] && [ "$days" -ge 50 ]; then
  BODY="GitHub switches the timers of this repository off on $(date -u -d "$last + 60 days" +%F), 60 days after the last change of the code, and the site could not renew them by itself. The site stays online, but its copies of news, fires, calls and the rest then stand still. When that has happened, open the **Actions** tab, choose **Refresh data and publish** on the left and press **Enable workflow**, then do the same for **Keep the data fresh**. This issue closes itself when the timers can be renewed again."
fi
export BODY
bash "$(dirname "$0")/issue.sh" "The timers are about to stop" "The timers were renewed."

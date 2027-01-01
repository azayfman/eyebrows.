#!/bin/bash
# GitHub switches the timers of a public repository off after 60 days without a change of the code. That is GitHub's rule, so this
# does not go round it: from day 45 on an issue tells the owner when it will happen and what to press.
set -euo pipefail
last=$(gh api "repos/$GH_REPO/commits/$GITHUB_SHA" --jq .commit.committer.date)
days=$((($(date +%s) - $(date -d "$last" +%s)) / 86400))
BODY=
if [ "$days" -ge 45 ]; then
  BODY="GitHub switches the timers of this repository off on $(date -u -d "$last + 60 days" +%F), 60 days after the last change of the code. The site stays online, but its copies of news, fires, calls and the rest then stand still. To keep them going, open the **Actions** tab after that day, choose **Refresh data and publish** on the left and press **Enable workflow**, then do the same for **Keep the data fresh** and **Weekly checks**. Any change of the code starts the 60 days anew, and this issue then closes itself."
fi
export BODY
bash "$(dirname "$0")/issue.sh" "The timers are about to stop" "The code has changed, so the timers go on."

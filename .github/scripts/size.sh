#!/bin/bash
# size.sh <megabytes of the published site>: warns in time before GitHub's limits. A published site may hold 1 GB, and a repository
# should stay under 1 GB with all older versions of its files, which it keeps for ever.
set -euo pipefail
site=${1:-0}
all=$(($(gh api "repos/$GH_REPO" --jq .size) / 1024))
echo "The site has $site MB, the repository with all older versions $all MB."
BODY=
if [ "$site" -ge 800 ]; then
  BODY="The published site has grown past 800 MB. GitHub publishes at most 1 GB, so the largest files in \`data/universe\` should become smaller before that."
elif [ "$all" -ge 700 ]; then
  BODY="The repository has grown past 700 MB, and GitHub asks to stay under 1 GB. It keeps every version of every file for ever, so the pictures in \`data/universe\` should not be made anew without need. See docs/universe.md, Size."
fi
export BODY
bash "$(dirname "$0")/issue.sh" "The site is getting too large" "The site is small enough again."

#!/bin/bash
# issue.sh <title> <last words>: one issue with this title is open as long as BODY holds a text, and is closed when it is empty.
# GitHub mails the owner once when it is opened.
set -euo pipefail
export TITLE=$1
open=$(gh issue list --state open --app github-actions --limit 100 --json number,title --jq 'map(select(.title == env.TITLE))[0].number // empty')
if [ -n "${BODY:-}" ] && [ -z "$open" ]; then
  gh issue create --title "$TITLE" --body "$BODY"
elif [ -n "${BODY:-}" ]; then
  old=$(gh issue view "$open" --json body --jq .body)
  if [ "$old" != "$BODY" ]; then gh issue edit "$open" --body "$BODY"; fi
elif [ -n "$open" ]; then
  gh issue close "$open" --comment "$2"
fi

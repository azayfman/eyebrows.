#!/bin/bash
# Which code is published by this run, and does it have to be tested first?
# Beside it may lie two notes from the cache: "tested" holds the newest commit that passed the tests, "failed" how often the newest
# commit has failed them. When it failed, the runs of the timer go on with the last good code, so that one fault does not stop the
# news as well. The newest code gets one more try on the way, because a test can fail by bad luck; after that somebody has to look.
# A run that a person started, or started again, always tests the newest code.
# AUTO: "true" for runs of the timer. Writes ref, test (yes or no) and try to GITHUB_OUTPUT.
set -euo pipefail
good=$(cat tested 2>/dev/null || true)
bad=$(cat failed 2>/dev/null || true)
[[ $good =~ ^[0-9a-f]{40}$ ]] || good=
[[ $bad =~ ^[0-9]+$ ]] || bad=0
ref=$GITHUB_SHA
test=yes
if [ "$good" = "$GITHUB_SHA" ]; then
  test=no
elif [ "$bad" -gt 0 ] && [ -n "$good" ] && [ "${AUTO:-}" = true ] && [ "${GITHUB_RUN_ATTEMPT:-1}" = 1 ]; then
  ref=$good
  if [ "$bad" -gt 1 ]; then test=no; fi
fi
if [ "$ref" != "$GITHUB_SHA" ]; then echo "::warning::The newest code failed its tests. This run goes on with $ref."; fi
{
  echo "ref=$ref"
  echo "test=$test"
  echo "try=$((bad + 1))"
} >> "$GITHUB_OUTPUT"

#!/bin/bash
# Names Playwright's own image, which has the browsers and all they need, in the very version of the library that steers them: the
# two only work together when they are of one version. It is read from package-lock.json, so that they cannot drift apart when
# somebody accepts one of GitHub's offers. Writes image to GITHUB_OUTPUT.
set -euo pipefail
version=$(jq -r '.packages["node_modules/playwright"].version' package-lock.json)
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "::error::package-lock.json names no version of playwright: $version"; exit 1; }
echo "image=mcr.microsoft.com/playwright:v$version-noble" | tee -a "$GITHUB_OUTPUT"

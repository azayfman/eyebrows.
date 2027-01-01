#!/bin/bash
# Makes Playwright's image ready for the tests. It has the browsers, but not:
# jq, for tests/publishing.test.mjs; leave for git to read a folder that belongs to another user; and a loudspeaker, because
# Firefox ends the sound of a page when there is nothing to play it on. This one leads nowhere.
git config --global --add safe.directory "$PWD"
# what is kept outside of Git (docs/universe.md, Size)
node scripts/large.mjs get || exit 1
want=(jq)
if [ "$BROWSER" = firefox ]; then want+=(pulseaudio pulseaudio-utils); fi
for try in 1 2 3; do
  timeout --kill-after=10 100 bash -c 'apt-get update -qq && apt-get install -y -qq --no-install-recommends "$@"' _ "${want[@]}" > /dev/null && break
  echo "::warning::Try $try to install ${want[*]} did not work"
  # the copy of Ubuntu's packages close to GitHub's machines is out of reach at times, and then the original is not
  sed -i 's/azure\.archive\.ubuntu/archive.ubuntu/' /etc/apt/sources.list /etc/apt/sources.list.d/*.sources 2> /dev/null
done
if [ "$BROWSER" = firefox ]; then
  pulseaudio --start --exit-idle-time=-1
  pactl load-module module-null-sink sink_name=nowhere
  pactl set-default-sink nowhere
fi

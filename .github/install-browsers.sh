#!/usr/bin/env bash
# Installs Playwright's Chromium and WebKit with their system packages, in two attempts of BROWSERS_LIMIT each (about 35 s normally).
# An attempt hung with no end on 2026-12-24: apt-get stalled downloading from azure.archive.ubuntu.com. `timeout` ends only npx; the
# apt-get it started runs as root and goes on holding /var/lib/dpkg/lock-frontend, so a plain retry failed at once ("Could not get lock").
# Between the attempts the leftover apt-get and dpkg are ended (with sudo) and waited for, and dpkg finishes what was cut off. That is done
# only where the job has the machine to itself: a GitHub-hosted runner, or a self-hosted one inside its own container, never on a host.
# BROWSERS_FIRST_LIMIT cuts the first attempt shorter, to try the retry for real.
set -u

limit="${BROWSERS_LIMIT:-3m}"
first="${BROWSERS_FIRST_LIMIT:-$limit}"
if [ "$(id -u)" = 0 ]; then sudo=(); else sudo=(sudo -n); fi

attempt() { timeout -k 30s "$1" npx playwright install --with-deps chromium webkit; }

# Whether this job has the machine to itself, so that every apt-get and dpkg on it are its own.
own_machine() {
  [ "${RUNNER_ENVIRONMENT:-}" = "github-hosted" ] || [ -f /.dockerenv ] || [ -f /run/.containerenv ]
}

leftovers() { pgrep -x apt-get >/dev/null || pgrep -x dpkg >/dev/null; }

# Ends the apt-get and dpkg the cut-off attempt left running, politely first, and waits until they are gone (false when they aren't).
end_leftovers() {
  local signal tries
  for signal in TERM KILL; do
    "${sudo[@]}" pkill "-$signal" -x apt-get
    "${sudo[@]}" pkill "-$signal" -x dpkg
    for tries in $(seq 20); do
      leftovers || return 0
      sleep 1
    done
  done
  ! leftovers
}

attempt "$first" && exit 0
echo "::warning::The browsers' first install attempt failed or was cut off after $first; trying once more."
if leftovers; then
  if ! own_machine; then
    echo "::error::apt-get or dpkg still runs, and this runner doesn't have the machine to itself: not ending them."
    exit 1
  fi
  pgrep -a -x apt-get
  pgrep -a -x dpkg
  end_leftovers || { echo "::error::apt-get or dpkg didn't end."; exit 1; }
  echo "Ended the leftover apt-get and dpkg."
fi
"${sudo[@]}" env DEBIAN_FRONTEND=noninteractive dpkg --configure -a
attempt "$limit"

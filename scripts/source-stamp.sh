#!/usr/bin/env bash
# Prints one line: the version of the source in this project folder, then a note.
#   <version> <note>
# The version is the Git commit. While there are changes not saved to Git, a short fingerprint of
# the files is added, so any edit gives a new version.
# With --update it first brings in the latest GitHub version, but only when that cannot lose work:
# there must be a GitHub link, no unsaved changes, and GitHub must simply be ahead.
set -euo pipefail
cd "$(dirname "$0")/.."

note=""
if [ "${1:-}" = "--update" ]; then
  if ! git remote get-url origin >/dev/null 2>&1; then
    note="no-remote"
  elif [ -n "$(git status --porcelain)" ]; then
    note="local-changes"
  elif ! git fetch --quiet origin 2>/dev/null; then
    note="offline"
  else
    branch=$(git rev-parse --abbrev-ref HEAD)
    if git merge --ff-only --quiet "origin/$branch" >/dev/null 2>&1; then
      note="in-step"
    else
      note="cannot-fast-forward"
    fi
  fi
fi

commit=$(git rev-parse --verify --quiet --short=12 HEAD || echo none)
if [ -n "$(git status --porcelain)" ]; then
  # Every file Git would track, hashed together. Deleted files simply drop out.
  files=$(git ls-files -co --exclude-standard -z | xargs -0 sha1sum 2>/dev/null | sha1sum | cut -c1-12)
  echo "$commit-$files $note"
else
  echo "$commit $note"
fi

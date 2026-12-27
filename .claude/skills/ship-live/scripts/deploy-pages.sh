#!/usr/bin/env bash
# Puts one folder of the repo on the gh-pages branch, as one new commit on top of the last. No force-push.
# Usage, from the repo root: deploy-pages.sh <folder>
set -euo pipefail
folder=${1:?which folder is the site?}
[ -f "$folder/index.html" ] || { echo "$folder has no index.html"; exit 1; }
[ -z "$(git status --porcelain -- "$folder")" ] || { echo "Commit your changes in $folder first"; exit 1; }
tree=$(git rev-parse "HEAD:$folder")
if git fetch -q origin gh-pages 2>/dev/null; then
  parent=$(git rev-parse FETCH_HEAD)
  [ "$(git rev-parse "$parent^{tree}")" != "$tree" ] || { echo "Already live, nothing to do"; exit 0; }
  commit=$(git commit-tree "$tree" -p "$parent" -m "Site from $(git rev-parse --short HEAD)")
else
  commit=$(git commit-tree "$tree" -m "Site from $(git rev-parse --short HEAD)")
fi
git push origin "$commit:refs/heads/gh-pages"

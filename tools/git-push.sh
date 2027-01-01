#!/usr/bin/env bash
# Stage all work, commit with the given message, and push the current branch.
# Usage: npm run git-push -- "<commit message>"
set -euo pipefail

message="${1:-}"
if [ -z "$message" ] || [ "$message" = "<insert previous message - pause for input>" ]; then
  echo "git-push: a real commit message is required." >&2
  echo "usage: npm run git-push -- \"<commit message>\"" >&2
  exit 2
fi

repo_root="$(git rev-parse --show-toplevel)"
cd "$repo_root"

branch="$(git rev-parse --abbrev-ref HEAD)"
if ! upstream="$(git rev-parse --abbrev-ref --symbolic-full-name '@{u}' 2>/dev/null)"; then
  echo "git-push: branch '$branch' has no upstream; set one before pushing." >&2
  exit 1
fi

git add .

# Refuse to publish environment files, runtime data, or backups.
protected="$(git diff --cached --name-only | grep -E '(^|/)\.env($|\.)|^runtime-data/|(^|/)backups?/|\.(dump|sql|bak)$' | grep -v -E '\.env\.example$' || true)"
if [ -n "$protected" ]; then
  echo "git-push: protected paths are staged; unstaging and aborting:" >&2
  echo "$protected" >&2
  git reset -q
  exit 1
fi

if git diff --cached --quiet; then
  echo "git-push: nothing staged; nothing to commit."
  exit 0
fi

git diff --cached --name-status
git commit -q -m "$message" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
git push origin "HEAD:${upstream#*/}"
git status --short

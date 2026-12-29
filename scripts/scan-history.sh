#!/usr/bin/env bash
# Checks everything that was ever committed: file names first, then content.
# This is the command CI runs. You can run it yourself before a push.
set -uo pipefail

if [ "$(git rev-parse --is-shallow-repository)" != "false" ]; then
  echo "Scan failed: this copy does not have the full history." >&2
  exit 1
fi

failed=0

# git lists the names itself, because gitleaks does not see binary files, empty
# files and renames. "-m" also lists files that were added inside a merge.
if ! git log --all -m --no-renames --diff-filter=d --name-only -z --format= | bash scripts/check-names.sh; then
  echo "Scan failed: the history holds a forbidden file, or could not be read." >&2
  failed=1
fi

if ! gitleaks git --redact --no-banner --ignore-gitleaks-allow --log-opts="--full-history --all -m"; then
  echo "Scan failed: gitleaks found something that looks like a secret, or could not run." >&2
  failed=1
fi
exit "$failed"

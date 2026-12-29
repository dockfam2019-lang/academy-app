#!/usr/bin/env bash
# Proves that the commit guard blocks secrets and data files and lets normal
# files through. Everything happens in a temporary repo that is deleted at the
# end, so nothing here can end up in this repo. Works with bash 3.2 (macOS).
set -uo pipefail

if ! command -v gitleaks >/dev/null 2>&1; then
  echo "gitleaks is missing. Install it with: brew install gitleaks" >&2
  exit 1
fi

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
tmp="$(mktemp -d)" || exit 1
trap 'rm -rf "$tmp"' EXIT

# Ignore the developer's own git settings, and any repo we were started from.
unset GIT_DIR GIT_INDEX_FILE GIT_WORK_TREE GIT_PREFIX
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1

repo="$tmp/repo"
mkdir "$repo" "$tmp/fake-bin" && cd "$repo" || exit 1
git init -q . || exit 1
for item in .gitignore .gitleaks.toml .githooks; do
  if [ -e "$root/$item" ]; then cp -R "$root/$item" .; fi
done
git config core.hooksPath .githooks
git config user.name "Guard Test"
git config user.email "guard-test@example.com"
echo "start" > README.md
git add -A && git commit -q --no-verify -m "start" || exit 1
base="$(git rev-parse HEAD)"

# A stand-in gitleaks that approves everything.
printf '#!/bin/sh\nexit 0\n' > "$tmp/fake-bin/gitleaks"
chmod +x "$tmp/fake-bin/gitleaks"

failures=0
report() { # result, expected, label
  if [ "$1" = "$2" ]; then
    echo "ok    $3: $1"
  else
    echo "FAIL  $3: $1, expected $2"
    failures=$((failures + 1))
    if [ -s "$tmp/out" ]; then sed 's/^/        /' "$tmp/out"; fi
  fi
}

reset_repo() {
  git reset -q --hard "$1"
  git clean -fdxq # only ever runs inside the temporary repo
  : > "$tmp/out"
}

write_file() { # path, content
  mkdir -p "$(dirname "$1")"
  printf '%s' "$2" > "$1"
}

# "blocked" only counts when our hook says so, not when git fails for another reason.
try_commit() {
  local before
  before="$(git rev-parse HEAD)"
  if git commit -m "test" > "$tmp/out" 2>&1; then
    result="allowed"
  elif [ "$(git rev-parse HEAD)" = "$before" ] && grep -q "Commit blocked" "$tmp/out"; then
    result="blocked"
  else
    result="error"
  fi
}

real_path="$PATH"
blocked_names=".env .env.production apps/api/.dev.vars AuthKey.p8 server.key .ENV .ENV.PRODUCTION apps/api/.DEV.VARS AUTHKEY.P8 SERVER.KEY CERT.PEM people.csv PEOPLE.CSV dump.sql apps/api/migrations/export.sql data.sqlite"
allowed_names="apps/api/migrations/0001_triggers.sql .dev.vars.example .env.example README.md"

name_cases() { # label
  local name
  for name in $blocked_names; do
    reset_repo "$base"
    write_file "$name" "harmless text"
    git add -f -- "$name"
    try_commit
    report "$result" "blocked" "[$1] $name"
  done

  reset_repo "$base"
  write_file people.csv ""
  git add -f people.csv
  try_commit
  report "$result" "blocked" "[$1] empty people.csv"

  for name in $allowed_names; do
    reset_repo "$base"
    write_file "$name" "harmless text"
    git add -- "$name" # no -f: .gitignore must let these through too
    try_commit
    report "$result" "allowed" "[$1] $name"
  done

  # Removing a forbidden file that slipped in earlier must be possible.
  reset_repo "$base"
  write_file people.csv "harmless text"
  git add -f people.csv && git commit -q --no-verify -m "slipped in"
  git rm -q people.csv
  try_commit
  report "$result" "allowed" "[$1] deleting people.csv"
}

name_cases "hook + gitleaks"
PATH="$tmp/fake-bin:$real_path"
name_cases "hook alone"
PATH="$real_path"

# CI has no hook, so the gitleaks file rules must also work by themselves.
for name in $blocked_names; do
  reset_repo "$base"
  write_file "$name" "harmless text"
  git add -f -- "$name"
  result="allowed"
  gitleaks git --staged --redact --no-banner > "$tmp/out" 2>&1 || result="blocked"
  report "$result" "blocked" "[gitleaks alone] $name"
done

for name in $allowed_names; do
  reset_repo "$base"
  write_file "$name" "harmless text"
  git add -f -- "$name"
  result="blocked"
  gitleaks git --staged --redact --no-banner > "$tmp/out" 2>&1 && result="allowed"
  report "$result" "allowed" "[gitleaks alone] $name"
done

for name in .env .dev.vars AuthKey.p8 people.csv; do
  reset_repo "$base"
  write_file "$name" "harmless text"
  result="added"
  git add -- "$name" > "$tmp/out" 2>&1 || result="ignored"
  report "$result" "ignored" "[gitignore] $name"
done

# A token inside a normal file. It is random and put together here, so this
# script never contains one.
reset_repo "$base"
random="$(LC_ALL=C tr -dc 'A-Za-z0-9' < /dev/urandom 2>/dev/null | head -c 36)"
write_file src/config.ts "export const token = \"gh""p_${random}\";"
git add src/config.ts
try_commit
report "$result" "blocked" "[content] GitHub-style token in src/config.ts"
result="hidden"
if grep -q "$random" "$tmp/out"; then result="printed"; fi
: > "$tmp/out"
report "$result" "hidden" "[content] the token in the hook's message"

# Without gitleaks the hook must refuse, not skip the scan.
if (PATH=/usr/bin:/bin; command -v gitleaks) >/dev/null 2>&1; then
  echo "skip  [gitleaks missing]: gitleaks is in a system folder here"
else
  reset_repo "$base"
  write_file README.md "harmless text"
  git add README.md
  PATH=/usr/bin:/bin
  try_commit
  PATH="$real_path"
  if ! grep -q "brew install gitleaks" "$tmp/out"; then result="no install help"; fi
  report "$result" "blocked" "[gitleaks missing] README.md"
fi

if [ "$failures" -gt 0 ]; then
  echo "$failures secret guard check(s) failed"
  exit 1
fi
echo "All secret guard checks passed"

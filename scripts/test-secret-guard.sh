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
cp -R "$root/.gitignore" "$root/.gitleaks.toml" "$root/.githooks" . || exit 1
mkdir scripts && cp "$root/scripts/check-names.sh" "$root/scripts/scan-history.sh" scripts/ || exit 1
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
  set -- "$1" "$2" "${3//$'\n'/\\n}" # keep each result on one line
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

# The same command that .github/workflows/ci.yml runs.
ci_command="bash scripts/scan-history.sh"
ci_scan() { # text the output must contain when it blocks
  if $ci_command > "$tmp/out" 2>&1; then
    result="allowed"
  elif grep -q "$1" "$tmp/out"; then
    result="blocked"
  else
    result="error"
  fi
}

real_path="$PATH"
blocked_names=(
  .env .env.production prod.env .envrc apps/api/.dev.vars .ENV .ENV.PRODUCTION apps/api/.DEV.VARS
  AuthKey.p8 server.key key.p12 key.pfx CERT.PEM app.jks upload.keystore id_rsa id_ed25519 id_ecdsa
  people.csv PEOPLE.CSV people.tsv people.xls people.xlsx people.xlsm people.xlsb people.ods
  people.numbers people.csv.gz people.csv.bak people.zip people.tar people.tgz people.7z
  dump.sql dump.sql.gz apps/api/migrations/export.sql
  data.db data.sqlite data.sqlite-wal data.sqlite-shm data.db-journal
  "attendee list.csv" "folder with spaces/people.xlsx" $'two\nlines.csv' $'folder\nname/.env' "naïve.csv"
)
allowed_names=(
  apps/api/migrations/0001_triggers.sql .dev.vars.example .env.example README.md
  "notes with spaces.md" $'two\nlines.md' src/env.ts src/database.ts package.json
)

# Real files of these types are binary, and git treats those differently.
write_binary() { # path
  mkdir -p "$(dirname "$1")"
  printf 'PK\003\004\000\001\377\000binary\000' > "$1"
}

name_cases() { # label
  local name
  for name in "${blocked_names[@]}"; do
    reset_repo "$base"
    write_binary "$name"
    git add -f -- "$name"
    try_commit
    report "$result" "blocked" "[$1] $name"
  done

  reset_repo "$base"
  write_file people.csv ""
  git add -f people.csv
  try_commit
  report "$result" "blocked" "[$1] empty people.csv"

  for name in "${allowed_names[@]}"; do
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

# CI is the only check when someone skips the hook, or uploads on github.com.
result="missing"
if grep -qxF "        run: $ci_command" "$root/.github/workflows/ci.yml"; then result="present"; fi
report "$result" "present" "[CI] ci.yml runs $ci_command"

forbidden="Forbidden file"
for name in "${blocked_names[@]}"; do
  reset_repo "$base"
  write_binary "$name"
  git add -f -- "$name" && git commit -q --no-verify -m "test"
  ci_scan "$forbidden"
  report "$result" "blocked" "[CI] binary $name"
done

for name in "${allowed_names[@]}"; do
  reset_repo "$base"
  write_file "$name" "harmless text"
  git add -f -- "$name" && git commit -q --no-verify -m "test"
  ci_scan "$forbidden"
  report "$result" "allowed" "[CI] $name"
done

reset_repo "$base"
write_file people.csv ""
git add -f people.csv && git commit -q --no-verify -m "test"
ci_scan "$forbidden"
report "$result" "blocked" "[CI] empty people.csv"

git rm -q people.csv && git commit -q --no-verify -m "removed again"
ci_scan "$forbidden"
report "$result" "blocked" "[CI] people.csv that a later commit deleted"

reset_repo "$base"
write_file notes.txt "the same content before and after"
git add notes.txt && git commit -q --no-verify -m "test"
git mv notes.txt people.csv && git commit -q --no-verify -m "rename"
ci_scan "$forbidden"
report "$result" "blocked" "[CI] notes.txt renamed to people.csv"

# Leaves a merge open, so the next commit can add something of its own to it.
start_merge() {
  reset_repo "$base"
  git checkout -q -B side "$base"
  write_file side.md "side" && git add side.md && git commit -q --no-verify -m "side"
  git checkout -q "$main"
  write_file main.md "main" && git add main.md && git commit -q --no-verify -m "main"
  git merge -q --no-ff --no-commit side > /dev/null 2>&1
}
main="$(git symbolic-ref --short HEAD)"

start_merge
git commit -q --no-verify -m "merge"
ci_scan "$forbidden"
report "$result" "allowed" "[CI] an ordinary merge commit"

start_merge
write_binary people.xlsx
git add -f people.xlsx && git commit -q --no-verify -m "merge"
result="no merge"
if git rev-parse -q --verify HEAD^2 > /dev/null; then ci_scan "$forbidden"; fi
report "$result" "blocked" "[CI] binary people.xlsx added inside a merge commit"

# A file on a branch other than the one checked out.
reset_repo "$base"
git checkout -q -B side "$base"
write_binary data.db && git add -f data.db && git commit -q --no-verify -m "side"
git checkout -q "$main"
ci_scan "$forbidden"
report "$result" "blocked" "[CI] data.db on another branch"
git branch -q -D side

# With only part of the history there is nothing to say about the rest.
git clone -q --depth 1 "file://$repo" "$tmp/shallow"
(cd "$tmp/shallow" && $ci_command) > "$tmp/out" 2>&1 && result="allowed" || result="refused"
report "$result" "refused" "[CI] a clone without the full history"

for name in "${blocked_names[@]}"; do
  reset_repo "$base"
  write_file "$name" "harmless text"
  result="added"
  # Upper and lower case differ on Linux but not on a Mac. Test the strict way.
  git -c core.ignorecase=false add -- "$name" > "$tmp/out" 2>&1 || result="ignored"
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

leaks="leaks found"
git commit -q --no-verify -m "test"
ci_scan "$leaks"
report "$result" "blocked" "[CI content] GitHub-style token in src/config.ts"

# A comment must not be able to switch the scan off.
reset_repo "$base"
write_file src/config.ts "export const token = \"gh""p_${random}\"; // gitleaks:allow"
git add src/config.ts
try_commit
report "$result" "blocked" "[content] token with a gitleaks:allow comment"
git commit -q --no-verify -m "test"
ci_scan "$leaks"
report "$result" "blocked" "[CI content] token with a gitleaks:allow comment"

start_merge
write_file src/config.ts "export const token = \"gh""p_${random}\";"
git add src/config.ts && git commit -q --no-verify -m "merge"
ci_scan "$leaks"
report "$result" "blocked" "[CI content] token added inside a merge commit"
git branch -q -D side

# Email addresses in the kinds of files an attendee export would be.
person="made.up.person@not-a-real""-school.zz"
for name in attendees.json attendees.txt apps/api/migrations/0002_people.sql; do
  reset_repo "$base"
  write_file "$name" "Made Up, $person"
  git add -- "$name"
  try_commit
  report "$result" "blocked" "[content] email address in $name"
  git commit -q --no-verify -m "test"
  ci_scan "$leaks"
  report "$result" "blocked" "[CI content] email address in $name"
done
for text in "test.attendee.001@example.com" "./assets/icon@2x.png" "expo@58.1.5"; do
  reset_repo "$base"
  write_file data.json "{\"value\": \"$text\"}"
  git add data.json
  try_commit
  report "$result" "allowed" "[content] $text in data.json"
done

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

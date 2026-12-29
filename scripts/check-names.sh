#!/usr/bin/env bash
# The one list of file names that must never be in this public repo. The commit
# hook and CI both use it. Reads paths separated by NUL characters, so names with
# spaces or line breaks are safe. Exits with 1 if any is forbidden.
# Must work with bash 3.2. When you add a name, add it to .gitignore too.
set -uo pipefail

migration='^apps/api/migrations/[0-9]{4}_[a-z0-9_]+\.sql$'
found=0

while IFS= read -r -d '' path; do
  name="${path##*/}"
  case "$name" in
    .env.example | .dev.vars.example) continue ;;
  esac
  if [[ "$path" =~ $migration ]]; then continue; fi

  reason=""
  case "/$path" in */private/*) reason="the private folder holds real names" ;; esac
  shopt -s nocasematch
  case "$name" in
    .env | .env.* | *.env | .envrc | .dev.vars | .dev.vars.* | *.p8 | *.p12 | *.pfx | *.pem | *.key | \
      *.jks | *.keystore | *.mobileprovision | id_rsa* | id_dsa* | id_ecdsa* | id_ed25519*)
      reason="this kind of file holds passwords or keys" ;;
    *.csv | *.tsv | *.xls | *.xlsx | *.xlsm | *.xlsb | *.ods | *.numbers | \
      *.sql | *.dump | *.sqlite | *.sqlite3 | *.db | *-wal | *-shm | *-journal | \
      *.bak | *.zip | *.gz | *.tar | *.tgz | *.7z | *.rar)
      reason="this kind of file can hold attendee data" ;;
  esac
  shopt -u nocasematch

  if [ -n "$reason" ]; then
    printf 'Forbidden file: %q (%s)\n' "$path" "$reason" >&2
    found=1
  fi
done
exit "$found"

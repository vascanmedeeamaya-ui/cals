#!/usr/bin/env bash
# Runs the database checks on a throwaway local PostgreSQL (16+).
# Usage: npm run test:db   (needs a local PostgreSQL; run as a user that can use `psql` as postgres)
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=karori_test
PSQL=(psql -q -v ON_ERROR_STOP=1)
if [ "$(id -u)" = "0" ]; then run() { su postgres -c "$*"; }; else run() { bash -c "$*"; }; fi
run "psql -q -c 'drop database if exists $DB' -c 'create database $DB'" >/dev/null
files="-f supabase/tests/supabase_shim.sql"
for m in supabase/migrations/*.sql; do files="$files -f $m"; done
for t in supabase/tests/*.test.sql; do files="$files -f $t"; done
run "${PSQL[*]} -d $DB $files" | grep -E "passed|ERROR" || true
run "psql -q -c 'drop database if exists $DB'" >/dev/null

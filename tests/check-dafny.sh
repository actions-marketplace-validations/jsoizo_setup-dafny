#!/usr/bin/env bash
# Usage: tests/check-dafny.sh DAFNY_PATH DAFNY_VERSION [EXPECTED_VERSION] (the action's outputs; EXPECTED_VERSION defaults to 4.11.0)
set -euo pipefail
dir=$(cd "$(dirname "$0")" && pwd)
expected=${3:-4.11.0}

fail() {
  echo "::error::$1"
  exit 1
}

[ "$2" = "$expected" ] || fail "dafny-version output is '$2', expected $expected"
[ "$(command -v dafny)" = "$1" ] || fail "dafny on PATH is '$(command -v dafny)', expected dafny-path output '$1'"
version=$(dafny --version)
echo "dafny --version: $version"
[ "${version%%+*}" = "$expected" ] || fail "dafny --version printed '$version'"
dafny verify "$dir/dafny/verifies.dfy"
status=0
dafny verify "$dir/dafny/fails.dfy" || status=$?
[ "$status" = 4 ] || fail "dafny verify fails.dfy exited with $status, expected 4"

#!/usr/bin/env bash
# Usage: tests/check-dafny.sh DAFNY_PATH DAFNY_VERSION (the action's outputs)
set -euo pipefail
dir=$(cd "$(dirname "$0")" && pwd)

fail() {
  echo "::error::$1"
  exit 1
}

[ "$2" = 4.11.0 ] || fail "dafny-version output is '$2', expected 4.11.0"
[ "$(command -v dafny)" = "$1" ] || fail "dafny on PATH is '$(command -v dafny)', expected dafny-path output '$1'"
version=$(dafny --version)
echo "dafny --version: $version"
[ "${version%%+*}" = 4.11.0 ] || fail "dafny --version printed '$version'"
dafny verify "$dir/dafny/verifies.dfy"
status=0
dafny verify "$dir/dafny/fails.dfy" || status=$?
[ "$status" = 4 ] || fail "dafny verify fails.dfy exited with $status, expected 4"

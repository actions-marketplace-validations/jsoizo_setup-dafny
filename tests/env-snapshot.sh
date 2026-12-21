#!/usr/bin/env bash
# Usage: tests/env-snapshot.sh [DAFNY_DIR]
# Removes a leading DAFNY_DIR entry from PATH so before/after snapshots can be diffed.
set -euo pipefail
path=$PATH
if [ $# -gt 0 ]; then
  case $path in
    "$1:"*) path=${path#"$1:"} ;;
    *) echo "::error::PATH does not start with $1: $PATH"; exit 1 ;;
  esac
fi
echo "PATH=$path"
for tool in dotnet node; do
  if location=$(command -v "$tool"); then
    echo "$tool: $location $("$tool" --version 2>&1 || true)"
  else
    echo "$tool: absent"
  fi
done

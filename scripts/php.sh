#!/usr/bin/env bash
# GP-SMMS shared PHP wrapper (static PHP runtime bundled for local development).
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
exec "$ROOT/.runtime/php/php" -d memory_limit=512M "$@"

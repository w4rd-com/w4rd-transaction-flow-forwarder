#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

failed=0

fail() {
  echo "$1"
  failed=1
}

for path in README.md LICENSE NOTICE package.json config/transaction-flow.env.example; do
  if [[ ! -f "$path" ]]; then
    fail "missing: $path"
  fi
done

if [[ -f .env ]]; then
  if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    if ! git check-ignore -q .env; then
      fail "runtime file is not ignored: .env"
    fi
  else
    echo "runtime file exists locally: .env"
  fi
fi

if rg -n --hidden --glob '!node_modules/**' \
  --glob '!config/transaction-flow.env.example' \
  --glob '!scripts/check-public-ready.sh' \
  --glob '!package-lock.json' \
  'api[_-]?key[[:space:]]*=[[:space:]]*["'\''][^"'\'']+["'\'']|W4RD_JRPC_URL=https?://[^<[:space:]]+|W4RD_AUTH_TOKEN=[^[:space:]]+' .; then
  echo "potential secret material matched above; review before publishing"
  failed=1
fi

if [[ "$failed" -ne 0 ]]; then
  exit 1
fi

echo "public readiness checks passed"

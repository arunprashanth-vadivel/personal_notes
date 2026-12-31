#!/usr/bin/env bash
# Standard checks for the Personal Notes app, in order, stopping at the first failure:
#   type-check → unit tests → Firebase rules + live-channel tests (emulator) → production build → [e2e]
#
# Usage, from anywhere inside the repo:
#   bash .claude/skills/personal-notes/scripts/verify.sh            # everything except e2e
#   bash .claude/skills/personal-notes/scripts/verify.sh --e2e      # also run Playwright in Edge
#   bash .claude/skills/personal-notes/scripts/verify.sh --no-rules # skip the emulator tests
set -euo pipefail

e2e=0
rules=1
for arg in "$@"; do
  case "$arg" in
    --e2e) e2e=1 ;;
    --no-rules) rules=0 ;;
    *) echo "Unknown option: $arg (use --e2e or --no-rules)"; exit 2 ;;
  esac
done

root="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
if [ ! -f "$root/app/package.json" ]; then
  echo "Can't find app/package.json under $root. Run this from inside the Personal Notes repo."
  exit 2
fi
cd "$root/app"

skipped=()
step() { printf '\n==> %s\n' "$1"; }

step "Type-check (tsc --noEmit)"
npx tsc --noEmit

step "Unit tests: encryption + sync engine"
npx vitest run

if [ "$rules" = 1 ]; then
  if command -v firebase >/dev/null 2>&1 && command -v java >/dev/null 2>&1; then
    step "Firebase rules + live-channel tests (local emulator)"
    npm run --silent test:rules
  else
    echo
    echo "!! Skipping the emulator tests: they need the Firebase CLI and Java on PATH."
    skipped+=("emulator tests")
  fi
else
  skipped+=("emulator tests (--no-rules)")
fi

step "Production build (vite build)"
npx vite build --logLevel warn

if [ "$e2e" = 1 ]; then
  step "End-to-end tests (Playwright, Microsoft Edge)"
  npx playwright test
else
  skipped+=("e2e (add --e2e)")
fi

echo
if [ ${#skipped[@]} -eq 0 ]; then
  echo "All checks passed."
else
  list=""
  for s in "${skipped[@]}"; do list="${list:+$list; }$s"; done
  echo "All checks that ran passed. Not run: $list."
fi

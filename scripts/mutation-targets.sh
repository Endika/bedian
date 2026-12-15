#!/usr/bin/env bash
# Comma-separated logic files a PR must leave without surviving mutants: every changed
# source file plus the source file behind every changed test. What boots the app or builds the DOM stays out.
set -euo pipefail
base="$1"
# A deleted test counts too: removing it can leave its source with surviving mutants.
# A moved test does not: relocating it changes nothing about what it kills.
git diff --name-only --find-renames --diff-filter=AMD "$base"...HEAD -- src tests scripts |
  while read -r f; do
    case "$f" in
      tests/scripts/*.test.ts)
        src="scripts/${f#tests/scripts/}"
        src="${src%.test.ts}.mjs"
        [ -f "$src" ] && echo "$src"
        ;;
      tests/*.test.ts | tests/*.test.tsx)
        src="src/${f#tests/}"
        ext="${src##*.}"
        src="${src%.test.*}.$ext"
        [ -f "$src" ] && echo "$src"
        ;;
      scripts/*.mjs)
        # A script no test runs, such as the local bridge, has nothing for Stryker to measure.
        test="tests/${f%.mjs}.test.ts"
        [ -f "$f" ] && [ -f "$test" ] && echo "$f"
        ;;
      *) [ -f "$f" ] && echo "$f" ;;
    esac
  done |
  grep -E '^src/.*\.tsx?$|^scripts/.*\.mjs$' |
  grep -vE '\.d\.ts$|^src/main\.tsx$|^src/ui/' |
  sort -u | paste -sd, -

#!/usr/bin/env bash
# Vercel "Ignored Build Step" (seen-vercel-usage-round2-task.md, phase 2).
# Exit 0 = skip the build, exit 1 = build. Any doubt = build.
#
#   1. A branch other than main or staging: skip.
#   2. Compare with the last successful deployment (VERCEL_GIT_PREVIOUS_SHA),
#      not the commit before: one push can carry several commits.
#      No previous deployment, or not in the (shallow) clone after a deepen: build.
#   3. Every changed file outside the site (docs, tests, release notes, CI,
#      the knowledge graph, root *.md, playwright configs): skip.
#   4. Every changed file a blog post or a site page's text (content/pages,
#      seen-seo-home-landing-pages-task.md), and HEAD's message has [blog-pending]:
#      skip (the sweep builds them together, once).
#   5. Anything else: build.
# It prints only the branch and how many files -- never another variable.
set -u

ref="${VERCEL_GIT_COMMIT_REF:-}"
if [ "$ref" != "main" ] && [ "$ref" != "staging" ]; then
  echo "ignore-build: skip (branch ${ref:-none})"
  exit 0
fi

prev="${VERCEL_GIT_PREVIOUS_SHA:-}"
if [ -z "$prev" ]; then
  echo "ignore-build: build (no previous deployment)"
  exit 1
fi
if ! git cat-file -e "${prev}^{commit}" 2>/dev/null; then
  git fetch --quiet --deepen=50 >/dev/null 2>&1 || true
fi
if ! git cat-file -e "${prev}^{commit}" 2>/dev/null; then
  echo "ignore-build: build (previous deployment not in the clone)"
  exit 1
fi

if ! files="$(git diff --name-only "$prev" HEAD 2>/dev/null)"; then
  echo "ignore-build: build (diff failed)"
  exit 1
fi
if [ -z "$files" ]; then
  echo "ignore-build: build (no changed files)"
  exit 1
fi

total=0
blog=0
site=0
while IFS= read -r f; do
  [ -z "$f" ] && continue
  total=$((total + 1))
  case "$f" in
    content/blog/*|content/pages/*) blog=$((blog + 1)) ;;
    docs/*|e2e/*|supabase/tests/*|scripts/release/*|.github/*|graphify-out/*|playwright*.config.ts) ;;
    */*) site=$((site + 1)) ;;
    *.md) ;;
    *) site=$((site + 1)) ;;
  esac
done <<< "$files"

if [ "$site" -eq 0 ] && [ "$blog" -eq 0 ]; then
  echo "ignore-build: skip (docs only: ${total} files)"
  exit 0
fi
if [ "$site" -eq 0 ] && git log -1 --format=%B HEAD 2>/dev/null | grep -qF '[blog-pending]'; then
  echo "ignore-build: skip (blog pending: ${blog} files)"
  exit 0
fi
echo "ignore-build: build (site: ${site} files, blog: ${blog})"
exit 1

#!/bin/sh
# Build rồi đẩy thư mục dist/ lên nhánh gh-pages
set -e
cd "$(dirname "$0")"
npm test
npm run build
touch dist/.nojekyll
url=$(git remote get-url origin)
rev=$(git rev-parse --short HEAD)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp -r dist/. "$tmp"
git -C "$tmp" init -q -b gh-pages
git -C "$tmp" add -A
git -C "$tmp" commit -q -m "Deploy $rev"
git -C "$tmp" push -f "$url" gh-pages

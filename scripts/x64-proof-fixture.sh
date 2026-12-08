#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p tests/fixtures
npm --cache "$work/cache" pack --silent --pack-destination "$work" @alexaltea/unicorn-js@2.1.4
tar -xOf "$work/alexaltea-unicorn-js-2.1.4.tgz" package/dist/unicorn_x86.js > "$work/unicorn_x86.js"
(cd "$work" && sha256sum -c <<< '643adbbb0c77eadb71182f116c9da0860814221a25194dac3ed561589929ef6d  unicorn_x86.js')
mv "$work/unicorn_x86.js" tests/fixtures/

#!/bin/sh
set -eu
cd "$(dirname "$0")"
for file in *.mjs; do node --check "$file"; done
for file in smoke.mjs accounts-test.mjs cabinet-test.mjs data-test.mjs studio-test.mjs student-test.mjs teacher-test.mjs bench-test.mjs lifecycle-test.mjs management-test.mjs burst-test.mjs fragment-test.mjs rooms-test.mjs backup-test.mjs retry-test.mjs full-test.mjs; do node "$file"; done
python3 check.py
python3 shuffle-test.py

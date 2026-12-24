#!/usr/bin/env bash
# Exercise the same verifier with fixture publication responses. No network.
set -euo pipefail
verifier="$(cd "$(dirname "$0")" && pwd)/verify-published-module.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
mkdir -p candidate/{scripts,styles,lang,assets} bin
cat > candidate/module.json <<'JSON'
{"version":"0.3.13","manifest":"https://raw.githubusercontent.com/test/repo/refs/heads/main/module.json","download":"https://github.com/test/repo/archive/refs/heads/main.zip","esmodules":["scripts/main.js"],"styles":["styles/main.css"],"languages":[{"path":"lang/en.json"}],"readme":"README.md"}
JSON
echo '{"version":"0.3.13"}' > candidate/package.json
for file in scripts/main.js styles/main.css lang/en.json assets/asset.txt README.md; do
  printf 'fixture\n' > "candidate/$file"
done
cat > bin/curl <<'MOCK'
#!/usr/bin/env bash
set -euo pipefail
while [[ "$1" != https://* ]]; do shift; done
url="$1"
[[ "$2" == "-o" ]]
case "$url" in
  "https://raw.githubusercontent.com/test/repo/refs/heads/${EXPECTED_REF}/module.json?atlas-ci=${EXPECTED_SHA}") cp "$PUBLISHED_MANIFEST" "$3";;
  "https://github.com/test/repo/archive/refs/heads/${EXPECTED_REF}.zip?atlas-ci=${EXPECTED_SHA}") cp "$PUBLISHED_ARCHIVE" "$3";;
  *) echo "Unexpected URL: $url" >&2; exit 1;;
esac
MOCK
chmod +x bin/curl
export PATH="$tmp/bin:$PATH"
export EXPECTED_SHA=0123456789abcdef0123456789abcdef01234567
export PUBLISHED_ARCHIVE="$tmp/published.zip" PUBLISHED_MANIFEST="$tmp/published.json"
cp candidate/module.json "$PUBLISHED_MANIFEST"
zip -qr "$PUBLISHED_ARCHIVE" candidate
cd candidate
for ref in main feat/another-branch 'feat/issue#42'; do
  case "$ref" in 'feat/issue#42') export EXPECTED_REF='feat/issue%2342';; *) export EXPECTED_REF="$ref";; esac
  bash "$verifier" test/repo "$ref" "$EXPECTED_SHA"
done
# Stable builds are verified too (the fixture version above has no hyphen).
printf '\n' >> "$PUBLISHED_MANIFEST"
if bash "$verifier" test/repo 'feat/issue#42' "$EXPECTED_SHA"; then
  echo "Unexpected success with stale published manifest." >&2; exit 1
fi
cp module.json "$PUBLISHED_MANIFEST"
printf 'changed asset\n' >> assets/asset.txt
if bash "$verifier" test/repo 'feat/issue#42' "$EXPECTED_SHA"; then
  echo "Unexpected success with mismatched runtime archive." >&2; exit 1
fi
echo "PASS: main, arbitrary branch, encoded ref, stable version, stale manifest and mismatched asset."

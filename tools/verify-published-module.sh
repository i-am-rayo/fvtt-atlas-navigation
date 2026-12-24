#!/usr/bin/env bash
# Validate the actual branch publication, independently of canonical install
# metadata. Run from the checked-out module root.
set -euo pipefail
repository="${1:?repository required}"
ref="${2:?branch ref required}"
sha="${3:?commit SHA required}"
git check-ref-format "refs/heads/$ref"
[[ "$sha" =~ ^[0-9a-f]{40}$ ]]
ref_path="$(node -e 'console.log(process.argv[1].split("/").map(encodeURIComponent).join("/"))' "$ref")"

manifest_url="https://raw.githubusercontent.com/${repository}/refs/heads/${ref_path}/module.json"
archive_url="https://github.com/${repository}/archive/refs/heads/${ref_path}.zip"
main_manifest="https://raw.githubusercontent.com/${repository}/refs/heads/main/module.json"
main_archive="https://github.com/${repository}/archive/refs/heads/main.zip"
# Keep installation links canonical even when verifying a prerelease branch.
node -e 'const assert=require("node:assert/strict"),m=require("./module.json"),p=require("./package.json");assert.equal(m.manifest,process.argv[1]);assert.equal(m.download,process.argv[2]);assert.equal(m.version,p.version);' "$main_manifest" "$main_archive"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
echo "Verifying candidate $ref ($sha): $manifest_url and $archive_url"
# The ref is mutable and GitHub caches raw/archive responses. Key the request to
# the particular build; still require exact contents rather than accepting a
# stale success or falling back to a different ref.
curl --fail --silent --show-error --location --retry 3 --max-time 90 "$manifest_url?atlas-ci=$sha" -o "$tmp/manifest.json"
curl --fail --silent --show-error --location --retry 3 --max-time 180 "$archive_url?atlas-ci=$sha" -o "$tmp/module.zip"
cmp module.json "$tmp/manifest.json"
unzip -tq "$tmp/module.zip"
unzip -q "$tmp/module.zip" -d "$tmp/unpacked"
roots=("$tmp"/unpacked/*)
test "${#roots[@]}" -eq 1
root="${roots[0]}"
cmp module.json "$root/module.json"
cmp package.json "$root/package.json"
# A temporary test installer, when present, must be byte-identical to the
# published file and target this checkout's archive, never the main archive.
if [[ -f test-module.json ]]; then
  test_manifest_url="https://raw.githubusercontent.com/${repository}/refs/heads/${ref_path}/test-module.json"
  node -e 'const assert=require("node:assert/strict"),{manifest,download,...test}=require("./test-module.json"),{manifest:m,download:d,...canonical}=require("./module.json");assert.deepEqual(test,canonical);assert.equal(manifest,process.argv[1]);assert.equal(download,process.argv[2]);' "$test_manifest_url" "$archive_url"
  curl --fail --silent --show-error --location --retry 3 --max-time 90 "$test_manifest_url?atlas-ci=$sha" -o "$tmp/test-manifest.json"
  cmp test-module.json "$tmp/test-manifest.json"
  cmp test-module.json "$root/test-module.json"
  echo "Verified test installer targets $archive_url."
fi
for directory in scripts styles lang assets; do
  diff -qr "$directory" "$root/$directory"
done
node -e 'const fs=require("node:fs"),path=require("node:path"),m=require("./module.json");for(const file of [...m.esmodules,...m.styles,...m.languages.map(x=>x.path),m.readme]){if(!fs.statSync(path.join(process.argv[1],file)).isFile())throw Error("Missing candidate asset: "+file);}' "$root"
echo "Verified candidate manifest, archive, package version and runtime asset contents."

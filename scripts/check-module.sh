#!/usr/bin/env bash
# Validate bookstack-module.json the way BookStack does, and that CHANGELOG.md covers this version.
#   scripts/check-module.sh [tag]   also checks the tag (e.g. v1.5.0) matches the version
set -euo pipefail
cd "$(dirname "$0")/.."

json=bookstack-module.json
[[ -f $json ]] || { echo "Missing $json" >&2; exit 1; }
for key in name description version; do
  value=$(jq -er --arg k "$key" '.[$k] | strings' "$json") || { echo "$json: '$key' must be a string" >&2; exit 1; }
  [[ -n $value || $key == description ]] || { echo "$json: '$key' is empty" >&2; exit 1; }
done
version=$(jq -r .version "$json")
[[ $version =~ ^v?[0-9]+\.[0-9]+\.[0-9]+(-.*)?$ ]] || { echo "$json: version '$version' isn't semantic (x.y.z)" >&2; exit 1; }
grep -qx "## ${version#v}" CHANGELOG.md || { echo "CHANGELOG.md has no '## ${version#v}' section" >&2; exit 1; }
if [[ -n ${1:-} && ${1#v} != "${version#v}" ]]; then
  echo "Tag $1 doesn't match module version $version" >&2; exit 1
fi
echo "OK: $(jq -r .name "$json") $version"

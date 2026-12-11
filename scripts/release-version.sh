#!/bin/sh
# Checks a release tag against package.json and prints the image tags for it.
# Usage: sh scripts/release-version.sh v0.1.0
set -eu
tag=$1
version=${tag#v}
wanted=$(sed -n 's/^  "version": "\(.*\)",$/\1/p' package.json)
if [ "$version" != "$wanted" ]; then
    echo "tag $tag does not match the version $wanted in package.json" >&2
    exit 1
fi
case $version in
    *[!0-9.]*) tags=$version ;;                      # pre-release: only its own tag
    *) tags="$version ${version%.*} latest" ;;
esac
echo "version=$version"
echo "tags=$tags"

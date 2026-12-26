#!/bin/sh
# Checks a release tag against package.json and prints the image tags for it.
# Usage: sh scripts/release-version.sh v0.1.0
# Floating tags (0.4, latest) move only to a version that is the newest of its
# series: a late release or a rerun of an older version must not take them back.
# RELEASE_TAGS can list the existing tags (for tests), otherwise git is asked.
set -eu
tag=$1
version=${tag#v}
wanted=$(sed -n 's/^  "version": "\(.*\)",$/\1/p' package.json)
if [ "$version" != "$wanted" ]; then
    echo "tag $tag does not match the version $wanted in package.json" >&2
    exit 1
fi
stable() { grep -E '^v?[0-9]+\.[0-9]+\.[0-9]+$' | sed 's/^v//'; }
newest() { sort -t. -k1,1n -k2,2n -k3,3n | tail -n 1; }
existing=$(if [ -n "${RELEASE_TAGS+x}" ]; then printf '%s\n' $RELEASE_TAGS; else git tag -l 'v*'; fi | stable)
case $version in
    *[!0-9.]*) tags=$version; npm=next ;;            # pre-release: only its own tag
    *)
        series=${version%.*}
        all=$(printf '%s\n%s\n' "$existing" "$version" | grep . | newest)
        inseries=$(printf '%s\n%s\n' "$existing" "$version" | grep -E "^$(printf %s "$series" | sed 's/\./\\./g')\." | newest)
        tags=$version
        [ "$inseries" = "$version" ] && tags="$tags $series"
        if [ "$all" = "$version" ]; then tags="$tags latest"; npm=latest
        elif [ "$inseries" = "$version" ]; then npm="maint-$series"
        else npm="old-$version"; fi
        ;;
esac
echo "version=$version"
echo "tags=$tags"
echo "npm_tag=$npm"

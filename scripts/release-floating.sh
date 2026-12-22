#!/bin/sh
# Moves the floating image tags (0.4, latest) to a version that is already
# published under its own tag. Usage: sh scripts/release-floating.sh 0.4.2
# Runs after the build, inside the serialised publish job: it asks git for the
# tags again right now, so a release that started earlier but finishes later
# cannot take latest back from a newer one. Prints the npm dist-tag.
# RELEASE_TAGS can list the existing tags (for tests); IMAGES the registries.
set -eu
version=$1
if [ -z "${RELEASE_TAGS+x}" ]; then
    git fetch --quiet --force --tags origin
fi
out=$(sh "$(dirname "$0")/release-version.sh" "v$version")
tags=$(printf '%s\n' "$out" | sed -n 's/^tags=//p')
npm=$(printf '%s\n' "$out" | sed -n 's/^npm_tag=//p')
floating=$(printf '%s\n' $tags | grep -vx "$version" || true)
for image in ${IMAGES:-docker.io/r33net/ghostdrop ghcr.io/r33net/ghostdrop}; do
    for tag in $floating; do
        docker buildx imagetools create -t "$image:$tag" "$image:$version" >&2
    done
done
echo "floating=$(printf '%s ' $floating | sed 's/ $//')"
echo "npm_tag=$npm"

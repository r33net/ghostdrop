#!/bin/sh
# Publishes the command line to npm for a release. Usage: sh scripts/release-npm.sh 0.4.1 latest
# Only an unambiguous "not found" (E404) from the registry counts as missing.
# Any other failure (network, rate limit, registry trouble) is retried and then
# fails the job, so a release never silently skips npm.
set -eu
version=$1
dist=$2
tries=${NPM_TRIES:-3}

# Prints yes or no, or fails.
published() {
    n=0
    while :; do
        n=$((n + 1))
        if out=$(npm view "$1" version 2>&1); then
            if [ -n "$out" ]; then echo yes; else echo no; fi
            return 0
        fi
        case $out in *E404*) echo no; return 0 ;; esac
        if [ "$n" -ge "$tries" ]; then
            echo "npm view $1 failed $n times:" >&2
            printf '%s\n' "$out" >&2
            return 1
        fi
        sleep "${NPM_RETRY_SECONDS:-5}"
    done
}

package=$(published ghostdrop-cli)
if [ "$package" = no ]; then
    # The package exists, so this is a hiccup of the registry.
    echo "::error::npm does not know ghostdrop-cli right now. Run the release again." >&2
    exit 1
fi
# Running the release again must not fail on a version that is out already.
# Assigned first: a failure inside [ ... ] would not stop the script.
have=$(published "ghostdrop-cli@$version")
if [ "$have" = yes ]; then echo "ghostdrop-cli@$version is published already"; exit 0; fi
# npm shows the README.md of the package root. The npm page gets the
# command line text from cli/README.md, the repository keeps its own.
cp cli/README.md README.md
trap 'git checkout -- README.md' EXIT
npm publish --access public --tag "$dist"

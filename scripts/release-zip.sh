#!/bin/sh
# Packs the download for PHP hosts: the tool and the API, ready to unpack into
# a web folder. Usage: sh scripts/release-zip.sh 0.1.0
set -eu
version=$1
name=ghostdrop-$version
rm -rf "$name" "$name.zip" "$name.zip.sha256"
mkdir "$name"
cp -R public/. "$name/"
mkdir "$name/api" "$name/api/data"
cp api/index.php api/lib.php api/cleanup.php api/config.sample.php api/.htaccess "$name/api/"
cp api/data/.htaccess "$name/api/data/"
cp LICENSE NOTICE "$name/"
zip -q -r -X "$name.zip" "$name"
sha256sum "$name.zip" > "$name.zip.sha256"
rm -rf "$name"
echo "$name.zip"

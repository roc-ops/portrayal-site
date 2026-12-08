#!/bin/sh
# PDF.js, vendored rather than fetched from a CDN at runtime: a visitor's
# datasheet is rendered in their own browser, and the page that does it should
# need nothing from a third party to start.
#
# Immutable once fetched. Bump VERSION deliberately, and read the new release's
# external/ folder for what the worker bundles before you do: 4.10.38 carries
# OpenJPEG inside the worker, and THIRD-PARTY-LICENSES says so. From 5.x the
# decoders are separate .wasm files that would have to be vendored beside it.
#
# Not vendored: cmaps/ and standard_fonts/. A PDF that does not embed its fonts
# draws its text in a fallback face; the line work, which is what is measured,
# is unaffected.
set -eu
VERSION=4.10.38
cd "$(dirname "$0")"
base="https://unpkg.com/pdfjs-dist@${VERSION}"
curl -sSfL "$base/build/pdf.min.mjs" -o pdf.min.mjs
curl -sSfL "$base/build/pdf.worker.min.mjs" -o pdf.worker.min.mjs
curl -sSfL "$base/LICENSE" -o LICENSE

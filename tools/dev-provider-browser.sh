#!/bin/sh
set -eu
exec /usr/bin/nice -n 10 /usr/bin/google-chrome-stable "$@"

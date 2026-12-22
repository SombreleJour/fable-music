#!/bin/sh
# Builds main/passkey/webauthn.node from the published sources and extensions.patch.
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
git clone -q --branch v0.2.2 https://github.com/beeper/webauthn-authenticator-napi.git "$work/module"
cd "$work/module"
test "$(git rev-parse HEAD)" = 9e2cafa1bd6ba7869bbe96d88f05a9e7a3227afb
git submodule update --init -q --depth 1
git -C vendor/webauthn-rs apply "$here/extensions.patch"
RUSTFLAGS="--remap-path-prefix=$HOME=/build --remap-path-prefix=$work=/src" cargo build --release --locked --features cable
strip -o "$here/../main/passkey/webauthn.node" target/release/libwebauthn_authenticator.so

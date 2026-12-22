# main/passkey/webauthn.node

Module that talks to the phone for "Sign in with an iPhone". Built from
[beeper/webauthn-authenticator-napi](https://github.com/beeper/webauthn-authenticator-napi) v0.2.2 (MIT), based on
[webauthn-rs](https://github.com/kanidm/webauthn-rs) (MPL-2.0), with `extensions.patch`: it adds the `prf` and
`largeBlob` options to sign-in requests, which Apple's page asks for.

To build it again (Rust, `pkg-config`, `libdbus-1-dev`, `libssl-dev`): `./build.sh`. Licences: `LICENSES.md`.

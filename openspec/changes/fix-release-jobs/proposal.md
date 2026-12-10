# Fix the failed jobs of the v1.91.0 release

## Why

Both publishing jobs of the v1.91.0 release run failed, so the release has no signed static build and no container image.

- The signing step read `.messageSignature.messageSignature` from the cosign bundle. The field is `.messageSignature.signature`, so `jq -e` exited 1.
- The image scan found fixable HIGH vulnerabilities in the base image: libc6 and libc-bin (fixed in 2.41-12+deb13u6), libssl3t64 and openssl-provider-legacy (fixed in 3.5.10).

## What Changes

- The detached signature is read from `.messageSignature.signature`, keeping the `.base64Signature` fallback. A unit test runs the filter of `release.yml` on both bundle formats.
- The `node:26-slim` digest moves to the build that carries OpenSSL 3.5.10. It still ships libc 2.41-12+deb13u5, so both runtime stages upgrade `libc6` and `libc-bin` in the existing `--only-upgrade` step.

The scan keeps its severities, `ignore-unfixed` and exit code.

## Out of scope

- Publishing the missing assets of v1.91.0. The release jobs run only when release-please creates a release, and a re-run uses the workflow file and the tag of the original commit, which still have both faults. The release this fix produces carries the assets and the image.

## Impact

Bounded context: none (release delivery). No relay traffic and no change to the application.

## 1. Release jobs

- [x] 1.1 Read the detached signature from the right bundle field. Verify: `scripts/ci/test/release-signing.test.ts`, and a bundle signed by cosign 3.1.5 passes `cosign verify-blob` with the extracted `.sig`.
- [x] 1.2 Patch the base image packages in every runtime stage. Verify: both targets build and `trivy image --severity CRITICAL,HIGH --ignore-unfixed --exit-code 1` exits 0 on each.

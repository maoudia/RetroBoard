# Tasks

## 1. Delivery

- [x] 1.1 One definition of the browser gate, called by Quality; four shards
- [x] 1.2 The release branch skips the browser jobs when only the version and the changelog move (`scripts/ci/scope.mjs`, unit tests)
- [x] 1.3 Drop the post-merge run of the rest of the suite and the `:workerd` image

## 2. Test matrix

- [x] 2.1 Nightly: one job per engine and device class, Chromium in three shards
- [x] 2.2 One list of screens for the specs that loop over sizes
- [x] 2.3 Docs: quality, roadmap, accessibility, self-hosting, README

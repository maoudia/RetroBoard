# Proposal

## Why

A pull request waits for its browser gate. On 1 January 2027 the four shards took 879, 797, 829 and 479 s with one worker each, although the runners of a public repository have 4 cores; the small jobs then waited up to 30 minutes for a free runner, because each change starts more than 20 jobs and the account runs 20 at a time.

## What Changes

- Three Playwright workers in each shard of the gate, and tests of one file run side by side, so the shards are even.
- The relay checks of the two runtimes share one job.
- A push to main runs the unit tests once (Quality), not twice.

Out of scope: the nightly (one worker per job, WebKit renders in software), the names of the required checks, and the number of runners of the account.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `quality-reporting`: how the browser gate runs.

---
name: Test coverage
description: Ships the tests the task group needs.
workers:
  - implementer
labels:
  - value: pass
    score: 1.0
    description: Meets the rubric fully.
  - value: partial
    score: 0.5
    description: Meets part of the rubric; follow-up fixes needed.
  - value: fail
    score: 0.0
    description: Misses the rubric.
passingScore: 0.8
samplingRate: 100
---
Score the tests in the diff. pass: unit tests for domain and application changes, e2e for user flows,
each new branch exercised, CI test jobs green. partial: tests exist but a flow or branch is missing. fail: behaviour
changed without tests or CI tests fail.

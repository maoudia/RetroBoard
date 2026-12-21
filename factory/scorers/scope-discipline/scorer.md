---
name: Scope discipline
description: Stays inside one OpenSpec task group.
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
Score the scope of the diff. pass: only the files and tasks of the named task group, no unrelated
refactor, no workflow or openspec/config.yaml edit. partial: small unrelated churn. fail: another task group, a
forbidden path or an unasked feature.

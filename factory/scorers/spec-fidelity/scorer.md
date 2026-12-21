---
name: Spec fidelity
description: Delivers what the OpenSpec change asks for the task group.
scopeMode: task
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
Score the whole task against openspec/changes/<change>/. pass: every task of the group is done and ticked, the
behaviour matches the spec delta, the pull request names the change. partial: a task or scenario is missing or the
spec was changed without a reason. fail: the behaviour contradicts the spec or no change is named.

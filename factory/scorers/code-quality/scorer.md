---
name: Code quality
description: Follows the layering, size budgets and conventions of RetroBoard.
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
Score the pull request diff. pass: respects the hard rules of AGENTS.md (pure domain, no server-side
storage, strict CSP, i18n fr/en, design tokens), the layer rules, no new lint warning, files under 300 lines and
functions under 60. partial: one minor breach. fail: a hard rule is broken.

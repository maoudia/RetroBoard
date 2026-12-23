## Decisions

- Sticky, not fixed: a sticky bar keeps its place in the document, never covers the last field (the page keeps its own bottom room) and needs no inline style (strict CSP).
- The advanced bar lives in the page, not the form: the step sections are outside the form, so only a page-wide container lets the bar stick. It submits the form by `form="board-setup-form"` on the last step; the form keeps its own button when it has no step (simple mode, the boards dialog).
- One primary per screen: on the last step Next is replaced by Create.
- Settings stay below the name field instead of collapsing: the short path is a name and one button that is always in view; existing flows and tests keep their controls in place.
- The phone queue is a section of the page, not a modal: a modal covers every action behind it, so no layout of the sheet could keep them reachable.

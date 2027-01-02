# Every window uses the screen

## Why

The owner found windows that scroll for ten screens in a narrow strip while the laptop is empty around them, names cut short and controls out of
shape, one by one. Every window was then opened on a phone and a laptop (77 views) and measured: cut text, content out of its window, controls over
each other, narrow windows that scroll.

## What Changes

- Options, profile and shortcuts read in columns on a laptop.
- On a phone a window takes the whole screen but a thin edge, and a message with a button gives its words the whole width.
- Names of decks, themes, boards and rounds go to a second line instead of being cut.
- An empty library has a drawing.
- Two messages for screen readers that come together are read as one: the second no longer erases the first.
- A button pressed before the code of a page is there is no longer lost: it is held and pressed once when the page answers.

## Out of scope

- The content and the order of the settings.

## Impact

- Bounded contexts: none (presentation). `packages/ui/src/windows.css`, `BaseDialog.vue`, `useLiveAnnouncer.ts`, one inline script in the head (its hash is in the CSP). No relay traffic.

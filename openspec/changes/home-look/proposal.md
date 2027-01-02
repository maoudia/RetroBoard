# Knobs for the look of the home page

## Why

The owner asked for the knobs of maoudia.com on the home page of RetroBoard.

## What Changes

- A panel in the bar of the home page with three knobs: the hour (from day to night, warm at dawn and dusk), the colour and the depth, with "Surprise me"
  and "Original". A knob turns with the hand, the wheel of the keyboard arrows or a screen reader.
- Three materials, as on maoudia.com: glass, soft (moulded in the page) and matte (flat, with outlines).
- Matte is the first material of RetroBoard (one per product: maoudia.com glass, LinkStead soft, RetroBoard matte); a stored choice wins.
- The languages have their flags, in the bar, in the panel (with their whole names) and in the profile.
- The choice stays on the device and applies to every page of the brand.

## Out of scope

- Boards and poker rooms: their theme is the facilitator's.
- The energy and text size knobs of maoudia.com.

## Impact

- Bounded contexts: none (presentation). `packages/ui/src/Dial.vue`, `HomeLook.vue`, `useLook.ts`, `utils/look.ts`. About 4 kB of JavaScript, a lazy panel.

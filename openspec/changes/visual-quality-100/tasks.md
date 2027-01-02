# Tasks

## 1. Entry pages in Studio

- [x] 1.1 Studio and the sky on `/new`, `/new?kind=poker`, `/poker` and the library until a mood is chosen; verify `entry-theme.spec.ts`
- [x] 1.2 The library gets the bar of the application and scrolls; verify `entry-theme.spec.ts`

## 2. Accessibility 100

- [x] 2.1 A target for the skip link on every page and headings in order on the creation pages; verify `entry-theme.spec.ts` and `visual-quality.test.ts`
- [x] 2.2 Lighthouse accessibility budget at 1 for every page; verify `pnpm lighthouse`

## 3. CSS defects

- [x] 3.1 Icons named in scripts are bundled; verify the icon test of `visual-quality.test.ts` and the Present button of `entry-theme.spec.ts`
- [x] 3.2 Folded sections, small buttons, deck previews, fan, export pane, column edge and resize line; verify the audit screenshots on five screen sizes
- [x] 3.3 Design system, guide pictures and launch media; verify `pnpm verify`
- [x] 3.4 A note offers "read more" only when a line is hidden, in Firefox too; verify `note-layout.spec.ts` in Firefox and Chromium
- [x] 3.5 The first paint has the note colours, the raised choice and the corners of Studio before any script; verify `brand-material.test.ts` and the landing page with JavaScript off in WebKit

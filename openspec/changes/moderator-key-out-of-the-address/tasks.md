# Tasks

## 1. The address holds the participant link

- [x] 1.1 Seal the full link for the tab, show the participant link, find the key again after a reload; verify `moderator-link.test.ts`
- [x] 1.2 The share panel and the library work from the full link; verify `poker-moderator-key.spec.ts` and `poker-moderation.spec.ts`
- [x] 1.3 User guide and developer guide; verify `pnpm docs:check`
- [x] 1.4 A dialog that goes away with its page raises no error (the room closed while the confirmation was closing); verify `moderator-link.test.ts` and eight runs of `poker-moderation.spec.ts`
- [x] 1.5 The library never replaces the link that gives a role by the participant link of the same room; verify `library-recents-vault-stores.test.ts` and `poker-moderator-key.spec.ts`

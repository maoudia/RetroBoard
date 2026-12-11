# Sync with a private GitHub repository

The vault is written to a repository of yours as encrypted files. GitHub sees file names that are keyed hashes, their sizes,
and when you sync; it never sees a title, a note or your password.

## What you set up

1. Create a **private** repository used for nothing else (for example `retro-vault`). A public one is refused, and sync stops
   if it becomes public.
2. Settings, Developer settings, Personal access tokens, **Fine-grained tokens**, Generate new token. Repository access: **Only
   select repositories**, that one. Repository permissions: **Contents: Read and write**. Nothing else. Choose an expiry.
3. In RetroBoard, Preferences > Sync, "A server or an account of mine", "A GitHub repository": type `owner/name` and the token.

The token is sealed on your device and sent only to `api.github.com`. When it expires, sync says the sign-in ended: connect
again with a new token.

## How it writes

One sync pass is one commit, with the message `sync`. The branch only moves forward: when another device commits meanwhile, the
pass is run again. Commit times and the account are visible in the history, which is also a history of the encrypted files.
Keep the repository under about 1 GiB; GitHub refuses files over 100 MiB (RetroBoard's are far smaller).

## What only a real account proves

The automated tests run against a fake of the Git Data API. The live check is in [owner-checks](owner-checks.md): a real token,
a real private repository, the CORS answers of `api.github.com`, and the secondary rate limits over a long first sync.

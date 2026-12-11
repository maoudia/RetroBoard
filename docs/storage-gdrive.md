# Sync with Google Drive

The vault is written to the hidden application folder of your Google Drive (scope `drive.appdata`): RetroBoard cannot see your
other files, and you do not see these in Drive. A page with no server and no secret gets a token that lasts **one hour**: after
it, sync says the sign-in ended and one click signs you in again. If that is too often, use the folder of the Google Drive
desktop application instead (a folder target), which needs no sign-in at all.

## For the maintainer (once per deployment, no secret)

1. <https://console.cloud.google.com/>: create a project, then APIs and services, Library, enable the **Google Drive API**.
2. OAuth consent screen: user type **External**; app name, support address, home page, privacy (`/privacy`) and terms (`/terms`)
   URLs of the site; the authorised domain verified. Scopes: only `https://www.googleapis.com/auth/drive.appdata`. Publish the
   app ("In production"), or only listed test users can sign in.
3. Credentials, Create credentials, **OAuth client ID**, type **Web application**. Authorised JavaScript origins: the site.
   Authorised redirect URIs: `https://<host>/storage/callback` and `http://localhost:8787/storage/callback`.
4. Copy the **client ID** into `GDRIVE_CLIENT_ID` (`wrangler.jsonc` `vars`, or the environment of a self-hosted image).

**Go or no-go** (ADR-0051): Google still documents the implicit token flow, which this uses, but only a real sign-in with a new
client proves it for `drive.appdata`. That check is in [owner-checks](owner-checks.md); if it fails, leave `GDRIVE_CLIENT_ID`
empty and the provider is not offered.

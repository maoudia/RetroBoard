# Sync with Dropbox

The vault is written to the application folder of your Dropbox as encrypted files. RetroBoard cannot reach any other file.

## For the person

Preferences > Sync, "A server or an account of mine", "Sign in with Dropbox" (shown only where the deployment set an app key).
Dropbox asks you to allow the app and sends you back; the vault password is then asked as with a folder.

## For the maintainer (once per deployment, no secret)

1. <https://www.dropbox.com/developers/apps>, Create app. **Scoped access**, **App folder**, a name people will recognise (it is
   the folder they see under `Apps/`).
2. Permissions tab: `files.metadata.read`, `files.content.read`, `files.content.write`. Nothing else. Submit.
3. Settings tab: add the redirect URIs `https://<host>/storage/callback` and `http://localhost:8787/storage/callback`. Allow
   public clients (PKCE): the flow uses no app secret, and none is configured.
4. Copy the **App key** into `DROPBOX_CLIENT_ID` (`wrangler.jsonc` `vars`, or the environment of a self-hosted image).
5. A new app is in **development** status with a cap on linked users (shown on the Settings tab): apply for production status
   before offering it widely.

The refresh token is sealed on the device; access tokens stay in the memory of the Dropbox worker. The live check is in
[owner-checks](owner-checks.md).

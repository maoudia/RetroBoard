# Sync with a WebDAV folder

Any WebDAV server you control: the vault is written into the folder whose address you give, as encrypted files.

## What you need

- An **HTTPS** address of a folder (plain HTTP is accepted only for `localhost`).
- A user name and an **app password** made for this, not your account password.
- A server that allows this site across origins (**CORS**). Many do not by default.

## What the server must answer

Browsers send a preflight `OPTIONS` request **without credentials** first. The answer must be a success and carry:

```text
Access-Control-Allow-Origin: https://<the RetroBoard site>
Access-Control-Allow-Methods: GET, HEAD, PUT, DELETE, PROPFIND, MKCOL, MOVE, OPTIONS
Access-Control-Allow-Headers: authorization, content-type, depth, destination, overwrite, if-match, if-none-match
Access-Control-Expose-Headers: ETag, Retry-After
```

The same `Access-Control-Allow-Origin` and `Access-Control-Expose-Headers` are needed on every answer, errors included.

### nginx in front of any WebDAV server

```nginx
location /dav/ {
  add_header Access-Control-Allow-Origin  "https://retroboard.example" always;
  add_header Access-Control-Allow-Methods "GET, HEAD, PUT, DELETE, PROPFIND, MKCOL, MOVE, OPTIONS" always;
  add_header Access-Control-Allow-Headers "authorization, content-type, depth, destination, overwrite, if-match, if-none-match" always;
  add_header Access-Control-Expose-Headers "ETag, Retry-After" always;
  if ($request_method = OPTIONS) { return 204; }
  proxy_pass http://127.0.0.1:8080;
  # MOVE names its destination with the public address.
  proxy_set_header Host $host;
}
```

### Caddy

```caddy
@preflight method OPTIONS
header /dav/* Access-Control-Allow-Origin "https://retroboard.example"
header /dav/* Access-Control-Allow-Methods "GET, HEAD, PUT, DELETE, PROPFIND, MKCOL, MOVE, OPTIONS"
header /dav/* Access-Control-Allow-Headers "authorization, content-type, depth, destination, overwrite, if-match, if-none-match"
header /dav/* Access-Control-Expose-Headers "ETag, Retry-After"
respond @preflight 204
reverse_proxy /dav/* 127.0.0.1:8080
```

### Nextcloud

Nextcloud answers no CORS by default. Use the folder target with the Nextcloud desktop client, or put a proxy like the above in
front of `remote.php/dav`.

## What is tested

| Server | How |
|---|---|
| `rclone serve webdav` | The adapter contract, `apps/web/test/remote-live.test.ts` (set `RB_WEBDAV_URL`) |
| A fake of the protocol | The adapter contract and the end-to-end test of the screens |

`rclone` ignores `If-Match` on a `PUT`. RetroBoard probes that at connect and then merges concurrent changes on the next pass
instead. `rclone serve webdav` sends no CORS headers: put a proxy like the above in front of it to use it from a browser.

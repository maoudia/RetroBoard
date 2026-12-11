# The generic HTTP profile

For anything that can store and serve files and that you control. Implement these requests and RetroBoard works with it.

Every request carries your token in one header you choose (`Authorization: Bearer ...`, `X-Api-Key: ...`). `<base>` is the
HTTPS address you type.

| Request | Answer |
|---|---|
| `GET <base>/?prefix=<p>` | `200` with JSON `[{ "path": "s/abc/one.rbs", "size": 1024, "etag": "\"v1\"" }]`: every object whose path starts with `<p>` |
| `GET <base>/<path>` | `200` with the bytes and an `ETag`, or `404` |
| `PUT <base>/<path>` | `200` or `201` with the new `ETag`. With `If-None-Match: *`: `412` when it exists. With `If-Match: <etag>`: `412` when it differs or is absent |
| `DELETE <base>/<path>` | `204`, or `404` |

Paths are lowercase ASCII, at most three levels and 90 characters. A store with no listing is refused: the vault needs it.

CORS, on every answer: `Access-Control-Allow-Origin` (the site), `Access-Control-Allow-Methods: GET, PUT, DELETE, OPTIONS`,
`Access-Control-Allow-Headers` with your header, `content-type`, `if-match` and `if-none-match`, and
`Access-Control-Expose-Headers: ETag`. The preflight carries no token.

## A reference server

`scripts/storage/http-store.mjs` implements the profile over a folder, with Node and nothing else; the adapter contract runs
against it (`scripts/storage/test/`). Run it behind HTTPS:

```bash
STORE_DIR=./vault STORE_TOKEN='Bearer long-random-text' STORE_ORIGIN=https://retroboard.example node scripts/storage/http-store.mjs
```

`rclone serve` has no JSON listing of this shape: for an rclone remote use `rclone serve webdav` or `rclone serve s3` with the
[WebDAV](storage-webdav.md) or [S3](storage-s3.md) target instead.

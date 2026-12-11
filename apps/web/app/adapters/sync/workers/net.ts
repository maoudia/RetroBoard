/**
 * The worker of the servers a person types in (change user-drive-storage, groups 7 to 9), built to `/sync/net.js`. Its policy
 * allows any HTTPS origin; each adapter builds its addresses from the one that was entered, so credentials go nowhere else.
 */
import { http, s3, webdav } from '../remote/builders'
import { serveRemoteWorker } from '../remote/worker-core'

serveRemoteWorker({ webdav, s3, http }, self as unknown as Parameters<typeof serveRemoteWorker>[1])

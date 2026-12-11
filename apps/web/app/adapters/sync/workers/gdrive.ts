/** The gdrive worker (change user-drive-storage), built to `/sync/gdrive.js` and served with a policy that names only its origins. */
import { gdrive } from '../remote/builders'
import { serveRemoteWorker } from '../remote/worker-core'

serveRemoteWorker({ gdrive }, self as unknown as Parameters<typeof serveRemoteWorker>[1])

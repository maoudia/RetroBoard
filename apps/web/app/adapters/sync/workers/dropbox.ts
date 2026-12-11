/** The dropbox worker (change user-drive-storage), built to `/sync/dropbox.js` and served with a policy that names only its origins. */
import { dropbox } from '../remote/builders'
import { serveRemoteWorker } from '../remote/worker-core'

serveRemoteWorker({ dropbox }, self as unknown as Parameters<typeof serveRemoteWorker>[1])

/** The github worker (change user-drive-storage), built to `/sync/github.js` and served with a policy that names only its origins. */
import { github } from '../remote/builders'
import { serveRemoteWorker } from '../remote/worker-core'

serveRemoteWorker({ github }, self as unknown as Parameters<typeof serveRemoteWorker>[1])

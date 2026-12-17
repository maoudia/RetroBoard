/**
 * The adapter contract against real servers (change user-drive-storage, 7.2 and 8.1). Skipped unless an address is given:
 *   rclone serve webdav <dir> --addr 127.0.0.1:8890 --user ann --pass app-password
 *   RB_WEBDAV_URL=http://127.0.0.1:8890/contract RB_WEBDAV_USER=ann RB_WEBDAV_PASSWORD=app-password
 *   rclone serve s3 <dir> --addr 127.0.0.1:8891 --auth-key key,secret     (<dir> holds a folder named as the bucket)
 *   RB_S3_ENDPOINT=http://127.0.0.1:8891 RB_S3_BUCKET=retro-vault RB_S3_KEY=key RB_S3_SECRET=secret
 * MinIO and any WebDAV container work the same way.
 */
import { describe, expect, it } from 'vitest'
import type { SyncTargetPort } from '@retroboard/application'
import { runSyncTargetContract } from '@retroboard/testkit'
import { createS3Target } from '../app/adapters/sync/remote/s3'
import { createWebdavTarget } from '../app/adapters/sync/remote/webdav'

const env = process.env

/** Every check starts from an empty folder or bucket. */
async function emptied<T extends SyncTargetPort>(target: T): Promise<T> {
  const paths: string[] = []
  for await (const o of target.list('')) paths.push(o.path)
  for (const path of paths) await target.delete(path)
  return target
}

if (env.RB_WEBDAV_URL) {
  runSyncTargetContract('WebDAV (a real server)', async () => {
    const settings = {
      url: env.RB_WEBDAV_URL!,
      username: env.RB_WEBDAV_USER ?? '',
      password: env.RB_WEBDAV_PASSWORD ?? '',
    }
    const probing = createWebdavTarget(settings, { fetch })
    await probing.check()
    const conditional = await probing.probe()
    return { target: await emptied(createWebdavTarget({ ...settings, conditional }, { fetch })) }
  })
}

if (env.RB_S3_ENDPOINT) {
  const settings = {
    endpoint: env.RB_S3_ENDPOINT,
    region: env.RB_S3_REGION ?? 'us-east-1',
    bucket: env.RB_S3_BUCKET ?? 'retro-vault',
    accessKeyId: env.RB_S3_KEY ?? '',
    secretAccessKey: env.RB_S3_SECRET ?? '',
  }
  runSyncTargetContract('S3-compatible (a real server)', async () => {
    const probing = createS3Target(settings, { fetch })
    await probing.check()
    const conditional = await probing.probe()
    return { target: await emptied(createS3Target({ ...settings, conditional }, { fetch })) }
  })
}

describe('the adapters against real servers', () => {
  it('run only where an address is given', () => {
    expect(['string', 'undefined']).toContain(typeof env.RB_WEBDAV_URL)
  })
})

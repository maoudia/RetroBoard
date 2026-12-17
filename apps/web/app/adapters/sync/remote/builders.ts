/** How each kind of connection becomes a target inside its worker (change user-drive-storage, groups 4 to 9). */
import { createDropboxAuth } from './dropbox-auth'
import { createDropboxTarget, DROPBOX_API, DROPBOX_CONTENT } from './dropbox'
import { createGdriveTarget, GDRIVE_API } from './gdrive'
import { createGithubTarget } from './github'
import { createHttpTarget } from './http-store'
import { createS3Target } from './s3'
import { createWebdavTarget } from './webdav'
import type { Builders, TargetBuilder } from './worker-core'
import { TargetError } from '@retroboard/application'

export const github: TargetBuilder<'github'> = (settings, deps) => {
  const target = createGithubTarget(settings, deps)
  return {
    target,
    async check() {
      await target.check()
      return settings
    },
  }
}

export const gdrive: TargetBuilder<'gdrive'> = (settings, deps) => {
  const now = deps.now ?? Date.now
  const token = async () => {
    if (now() >= settings.expiresAt - 60_000) throw new TargetError('auth-expired')
    return settings.accessToken
  }
  const target = createGdriveTarget({ ...deps, token, api: settings.api ?? GDRIVE_API })
  return {
    target,
    async check() {
      await target.check()
      return settings
    },
  }
}

export const dropbox: TargetBuilder<'dropbox'> = (settings, deps, emit) => {
  const api = settings.api ?? DROPBOX_API
  let refreshToken = settings.refreshToken
  const auth = createDropboxAuth({
    ...deps,
    api,
    settings,
    onRefreshToken: (token) => {
      refreshToken = token
      emit({ event: 'refresh-token', refreshToken: token })
    },
  })
  const target = createDropboxTarget({
    ...deps,
    token: auth.token,
    invalidate: auth.invalidate,
    api,
    content: settings.content ?? DROPBOX_CONTENT,
  })
  return {
    target,
    async check() {
      if (!refreshToken) await auth.exchange()
      await target.check()
      // The code and the verifier were used once: they are not kept.
      return {
        clientId: settings.clientId,
        ...(refreshToken ? { refreshToken } : {}),
        ...(settings.api ? { api: settings.api, content: settings.content } : {}),
      }
    },
  }
}

export const webdav: TargetBuilder<'webdav'> = (settings, deps) => {
  const target = createWebdavTarget(settings, deps)
  return {
    target,
    async check() {
      await target.check()
      return { ...settings, conditional: await target.probe() }
    },
  }
}

export const s3: TargetBuilder<'s3'> = (settings, deps) => {
  const target = createS3Target(settings, deps)
  return {
    target,
    async check() {
      await target.check()
      return { ...settings, conditional: await target.probe() }
    },
  }
}

export const http: TargetBuilder<'http'> = (settings, deps) => {
  const target = createHttpTarget(settings, deps)
  return {
    target,
    async check() {
      await target.check()
      return settings
    },
  }
}

export const ALL_BUILDERS: Builders = { github, gdrive, dropbox, webdav, s3, http }

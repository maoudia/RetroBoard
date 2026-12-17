/** The storage providers a deployment offers (change user-drive-storage). */
export interface ProviderSettings {
  /** The public client id of the Entra app registration of this deployment (a GUID). Unset: OneDrive is not offered. */
  ONEDRIVE_CLIENT_ID?: string
  /** The app key of this deployment's Dropbox app (public, no secret). Unset: Dropbox is not offered. */
  DROPBOX_CLIENT_ID?: string
  /** The client id of this deployment's Google OAuth client (public). Unset: Google Drive is not offered. */
  GDRIVE_CLIENT_ID?: string
  /** Extra connect-src origins of the provider worker scripts, comma separated: the fake Graph of the e2e harness. Never set in production. */
  FAKE_PROVIDER_ORIGINS?: string
}

const APP_KEY = /^[a-z0-9]{10,32}$/
const GOOGLE_CLIENT = /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * `/providers.json`: what the page may offer, read at run time because the site is static and a self-hosted image is not rebuilt
 * for each deployment. A client id is public by design (Entra single-page application, no secret). Where a fake provider origin is
 * configured (the e2e harness only), the endpoints point at it and the worker policy allows it.
 */
export function providersResponse(settings: ProviderSettings, head: boolean): Response {
  const clientId = (settings.ONEDRIVE_CLIENT_ID ?? '').trim()
  const dropbox = (settings.DROPBOX_CLIENT_ID ?? '').trim()
  const gdrive = (settings.GDRIVE_CLIENT_ID ?? '').trim()
  const fake = (settings.FAKE_PROVIDER_ORIGINS ?? '').split(',')[0]!.trim()
  const body = {
    ...(GUID.test(clientId)
      ? { onedrive: { clientId, ...(fake ? { authority: `${fake}/consumers`, graph: `${fake}/v1.0` } : {}) } }
      : {}),
    ...(APP_KEY.test(dropbox)
      ? {
          dropbox: {
            clientId: dropbox,
            ...(fake ? { authorize: `${fake}/dropbox/authorize`, api: fake, content: fake } : {}),
          },
        }
      : {}),
    ...(GOOGLE_CLIENT.test(gdrive)
      ? { gdrive: { clientId: gdrive, ...(fake ? { authorize: `${fake}/google/authorize`, api: fake } : {}) } }
      : {}),
    // GitHub needs no registration: only the e2e harness points it elsewhere.
    ...(fake ? { github: { api: fake } } : {}),
  }
  return new Response(head ? null : JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

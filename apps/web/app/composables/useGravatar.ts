import { isGravatarHash } from '~/utils/gravatar'

const cache = new Map<string, Promise<string>>()

/** Asks the Gravatar worker for the picture and hands it back as a data URL (the page policy allows `data:` images). */
function load(hash: string): Promise<string> {
  let hit = cache.get(hash)
  if (!hit) {
    hit = new Promise<string>((resolve) => {
      const worker = new Worker('/sync/gravatar.js')
      const done = (url: string) => {
        worker.terminate()
        resolve(url)
      }
      worker.onerror = () => done('')
      worker.onmessage = (event: MessageEvent<{ blob: Blob | null }>) => {
        if (!event.data.blob) return done('')
        const reader = new FileReader()
        reader.onload = () => done(String(reader.result))
        reader.onerror = () => done('')
        reader.readAsDataURL(event.data.blob)
      }
      worker.postMessage({ url: `https://gravatar.com/avatar/${hash}?s=128&d=404` })
    })
    cache.set(hash, hit)
  }
  return hit
}

/** My own Gravatar picture, or undefined: nothing is loaded and nothing contacted while Gravatar is off. */
export function useGravatar() {
  const settings = useSettingsStore()
  const src = ref<string>()
  /** The hash is set and Gravatar has no picture for it (or could not be reached). */
  const missing = ref(false)
  let wanted = ''
  async function refresh() {
    wanted = settings.s.gravatar
    missing.value = false
    if (!isGravatarHash(wanted)) {
      src.value = undefined
      return
    }
    const hash = wanted
    const url = await load(hash)
    if (hash !== wanted) return
    src.value = url || undefined
    missing.value = !url
  }
  onMounted(() => {
    void refresh()
    watch(
      () => settings.s.gravatar,
      () => void refresh(),
    )
  })
  return { src, missing }
}

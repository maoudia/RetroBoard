<script setup lang="ts">
import { prefersReducedMotion } from '~/utils/fx'
import type { AmbientKind } from '@retroboard/themes'
import { AMBIENT, createFrameBudget, makeParticle, stepParticle, type Particle } from '~/utils/ambient'

/** Background atmosphere drawn on a canvas (effect table and frame budget in utils/ambient.ts). Off for reduced motion, paused while the tab is hidden. */
const theme = useThemeStore()
const settings = useSettingsStore()
const canvas = ref<HTMLCanvasElement | null>(null)
let raf = 0
let last = 0
let stop: (() => void) | undefined

const frameBudget = createFrameBudget()

function start(kind: AmbientKind) {
  stop?.()
  const c = canvas.value
  if (!c || kind === 'none' || prefersReducedMotion()) {
    c?.getContext('2d')?.clearRect(0, 0, c.width, c.height)
    return
  }
  const spec = AMBIENT[kind]
  const ctx = c.getContext('2d')!
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const size = () => {
    c.width = innerWidth * dpr
    c.height = innerHeight * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  size()
  const mk = (initial: boolean): Particle => makeParticle(spec, innerWidth, innerHeight, initial, Math.random)
  const ps = Array.from({ length: spec.count }, () => mk(true))
  frameBudget.reset(ps.length)
  const color = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#fff'
  const frame = (t: number) => {
    raf = requestAnimationFrame(frame)
    if (document.hidden || t - last < 33) return
    last = t
    const t0 = performance.now()
    ctx.clearRect(0, 0, innerWidth, innerHeight)
    const shown = frameBudget.visible()
    for (let i = 0; i < shown; i++) {
      const p = ps[i]!
      stepParticle(spec, p, t)
      if (p.y > innerHeight + 30 || p.x > innerWidth + 40 || p.x < -40 || p.y < -60)
        Object.assign(p, mk(false), spec.entersLeft ? { x: -30, y: Math.random() * innerHeight * 0.6 } : {})
      ctx.save()
      ctx.translate(p.x, p.y)
      if (spec.rotates) ctx.rotate(Math.sin(p.r) * 0.5)
      ctx.globalAlpha = spec.twinkle ? spec.alpha * (0.55 + 0.45 * Math.sin(t / 400 + p.r * 3)) : spec.alpha
      ctx.font = `${p.s}px ${spec.mono ? 'ui-monospace, monospace' : 'system-ui, sans-serif'}`
      if (spec.tinted) ctx.fillStyle = color
      ctx.fillText(p.ch, 0, 0)
      ctx.restore()
    }
    frameBudget.record(performance.now() - t0)
  }
  raf = requestAnimationFrame(frame)
  window.addEventListener('resize', size)
  stop = () => {
    cancelAnimationFrame(raf)
    window.removeEventListener('resize', size)
  }
}

onMounted(() =>
  watch(
    [() => theme.themeId, () => settings.s.ambient, () => settings.s.motion],
    () => start(settings.s.ambient ? theme.theme.motion.ambient : 'none'),
    { immediate: true },
  ),
)
onBeforeUnmount(() => stop?.())
</script>

<template>
  <canvas ref="canvas" class="ambient" aria-hidden="true" />
</template>

<style scoped>
.ambient {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 0;
}
</style>

// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import * as vue from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import JoinScanner from '../app/components/JoinScanner.vue'
import LandingHeroMock from '../app/components/LandingHeroMock.vue'
import PasscodeField from '../app/components/PasscodeField.vue'

vi.mock('~/utils/invite', () => ({ hashFromScan: (t: string) => (t.startsWith('#') ? t : null) }))

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const ToggleSwitch = { template: '<span />' }
const BaseDialog = {
  props: ['open', 'title'],
  emits: ['update:open'],
  template: '<div class="dlg"><button class="shut" @click="$emit(\'update:open\', false)" /><slot /></div>',
}
const Hollow = { props: ['open', 'title'], template: '<div />' }

let readyState = 4
let cursors = true
const copy = vi.fn()

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  vi.useRealTimers()
  for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
  vi.stubGlobal('useT', () => ({ t: (k: string) => k }))
  vi.stubGlobal('useExportAction', () => ({ copy }))
  cursors = true
})

it('LandingHeroMock draws the cursors only when they are enabled', () => {
  const opts = { global: { config: { globalProperties: { cursorsEnabled: () => cursors } } } }
  expect(mount(LandingHeroMock, opts).findAll('.cursor')).toHaveLength(2)
  cursors = false
  const w = mount(LandingHeroMock, opts)
  expect(w.findAll('.cursor')).toHaveLength(0)
  expect(w.findAll('.note')).toHaveLength(7)
  expect(w.findAll('.vote')).toHaveLength(3)
})

it('PasscodeField takes a typed passcode in advanced mode', async () => {
  const w = mount(PasscodeField, {
    props: { modelValue: 'abc', advanced: true, 'onUpdate:modelValue': (v: string) => w.setProps({ modelValue: v }) },
    global: { stubs: { Icon, ToggleSwitch } },
  })
  await w.get('[data-testid=setup-passcode]').setValue('typed-by-hand')
  expect(w.props('modelValue')).toBe('typed-by-hand')
})

// ---- JoinScanner
class Reader {
  static formats: Promise<string[]> = Promise.resolve(['qr_code'])
  static codes: { rawValue: string }[][] | (() => Promise<{ rawValue: string }[]>) = []
  static detect = vi.fn()
  static getSupportedFormats() {
    return Reader.formats
  }
  detect() {
    return Reader.detect()
  }
}
const stopTrack = vi.fn()
const stream = () => ({ getTracks: () => [{ stop: stopTrack }] })
const getUserMedia = vi.fn()

function camera() {
  vi.stubGlobal('BarcodeDetector', Reader)
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })
  Reader.formats = Promise.resolve(['qr_code'])
  Reader.detect.mockReset()
  getUserMedia.mockReset().mockImplementation(async () => stream())
  readyState = 4
  Object.defineProperty(HTMLMediaElement.prototype, 'readyState', { get: () => readyState, configurable: true })
  Object.defineProperty(HTMLMediaElement.prototype, 'srcObject', { value: null, writable: true, configurable: true })
  HTMLMediaElement.prototype.play = vi.fn(async () => {})
}
const scanner = async (props: Record<string, unknown> = {}, base: object = BaseDialog) => {
  const w = mount(JoinScanner, { props, global: { stubs: { BaseDialog: base, Icon } } })
  await flushPromises()
  return w
}
const state = (w: ReturnType<typeof mount>) => w.get('[data-testid=scan-state]').attributes('data-state')

it('JoinScanner hides the button without a reader, a camera or a QR format', async () => {
  vi.stubGlobal('BarcodeDetector', undefined)
  expect((await scanner()).find('[data-testid=join-scan]').exists()).toBe(false)
  camera()
  Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true })
  expect((await scanner()).find('[data-testid=join-scan]').exists()).toBe(false)
  camera()
  Reader.formats = Promise.reject(new Error('no'))
  expect((await scanner()).find('[data-testid=join-scan]').exists()).toBe(false)
  camera()
  Reader.formats = Promise.resolve(['ean_13'])
  expect((await scanner()).find('[data-testid=join-scan]').exists()).toBe(false)
})

it('JoinScanner names each way the camera can fail', async () => {
  camera()
  const w = await scanner()
  const cases: [string, string][] = [
    ['NotAllowedError', 'denied'],
    ['SecurityError', 'denied'],
    ['NotFoundError', 'nocamera'],
    ['OverconstrainedError', 'nocamera'],
    ['AbortError', 'failed'],
  ]
  for (const [name, expected] of cases) {
    getUserMedia.mockRejectedValueOnce(Object.assign(new Error(name), { name }))
    await w.get('[data-testid=join-scan]').trigger('click')
    await flushPromises()
    expect(state(w)).toBe(expected)
    expect(w.get('[data-testid=scan-state]').text()).toBe(`landing.join.scan.${expected}`)
    await w.get('.shut').trigger('click')
  }
})

it('JoinScanner scans until a board code is found', async () => {
  camera()
  vi.useFakeTimers()
  const w = await scanner({ buttonClass: 'big' })
  expect(w.get('[data-testid=join-scan]').classes()).toContain('big')
  expect(w.get('[data-testid=join-scan]').text()).toContain('landing.join.scan')
  await w.get('[data-testid=join-scan]').trigger('click')
  await flushPromises()
  expect(state(w)).toBe('scanning')
  expect(w.get('[data-testid=scan-state]').text()).toBe('landing.join.scan.scanning')
  expect(getUserMedia).toHaveBeenCalledWith({ video: { facingMode: 'environment' }, audio: false })

  readyState = 1
  await vi.advanceTimersByTimeAsync(250)
  expect(Reader.detect).not.toHaveBeenCalled()
  readyState = 4

  Reader.detect.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('frame'))
  await vi.advanceTimersByTimeAsync(250)
  await vi.advanceTimersByTimeAsync(250)
  expect(Reader.detect).toHaveBeenCalledTimes(2)
  expect(state(w)).toBe('scanning')

  Reader.detect.mockResolvedValueOnce([{ rawValue: 'nope' }])
  await vi.advanceTimersByTimeAsync(250)
  expect(w.get('[data-testid=scan-state]').text()).toBe('landing.join.scan.notBoard')

  let release!: (v: { rawValue: string }[]) => void
  Reader.detect.mockReturnValueOnce(new Promise((r) => (release = r)))
  await vi.advanceTimersByTimeAsync(250)
  await vi.advanceTimersByTimeAsync(250)
  expect(Reader.detect).toHaveBeenCalledTimes(4)
  release([{ rawValue: 'x' }, { rawValue: '#room' }])
  await vi.advanceTimersByTimeAsync(0)
  expect(w.emitted('found')).toEqual([['#room']])
  expect(stopTrack).toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1000)
  expect(Reader.detect).toHaveBeenCalledTimes(4)
})

it('JoinScanner uses its own parser, labels and message', async () => {
  camera()
  vi.useFakeTimers()
  const w = await scanner({
    parse: (t: string) => (t === 'ok' ? 'OK!' : null),
    label: 'Scan me',
    hint: 'Hold it',
    other: 'Not mine',
  })
  expect(w.get('[data-testid=join-scan]').classes()).toContain('ghost')
  expect(w.text()).toContain('Scan me')
  expect(w.text()).toContain('Hold it')
  await w.get('[data-testid=join-scan]').trigger('click')
  await flushPromises()
  Reader.detect.mockResolvedValueOnce([{ rawValue: 'bad' }])
  await vi.advanceTimersByTimeAsync(250)
  expect(w.get('[data-testid=scan-state]').text()).toBe('Not mine')
  Reader.detect.mockResolvedValueOnce([{ rawValue: 'ok' }])
  await vi.advanceTimersByTimeAsync(250)
  expect(w.emitted('found')).toEqual([['OK!']])
})

it('JoinScanner stops the camera when the dialog closes or the page goes', async () => {
  camera()
  HTMLMediaElement.prototype.play = vi.fn(async () => {
    throw new Error('blocked')
  })
  const w = await scanner()
  await w.get('[data-testid=join-scan]').trigger('click')
  await flushPromises()
  expect(state(w)).toBe('scanning')
  await w.get('.shut').trigger('click')
  expect(stopTrack).toHaveBeenCalledTimes(1)
  await w.get('[data-testid=join-scan]').trigger('click')
  await flushPromises()
  w.unmount()
  expect(stopTrack).toHaveBeenCalledTimes(2)
})

it('JoinScanner drops a stream that arrives after the dialog was closed or without a video or reader', async () => {
  camera()
  let grant!: (s: unknown) => void
  getUserMedia.mockReturnValueOnce(new Promise((r) => (grant = r)))
  const w = await scanner()
  await w.get('[data-testid=join-scan]').trigger('click')
  expect(state(w)).toBe('starting')
  expect(w.get('[data-testid=scan-state]').text()).toBe('landing.join.scan.starting')
  await w.get('.shut').trigger('click')
  grant(stream())
  await flushPromises()
  expect(stopTrack).toHaveBeenCalledTimes(1)
  expect(state(w)).toBe('starting')

  let grant2!: (s: unknown) => void
  getUserMedia.mockReturnValueOnce(new Promise((r) => (grant2 = r)))
  await w.get('[data-testid=join-scan]').trigger('click')
  vi.stubGlobal('BarcodeDetector', undefined)
  grant2(stream())
  await flushPromises()
  expect(stopTrack).toHaveBeenCalledTimes(2)
  w.unmount()

  camera()
  const hollow = await scanner({}, Hollow)
  await hollow.get('[data-testid=join-scan]').trigger('click')
  await flushPromises()
  expect(stopTrack).toHaveBeenCalledTimes(3)
})

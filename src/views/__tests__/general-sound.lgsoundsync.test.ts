import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { toast as toastify } from 'vue3-toastify'

import GeneralSound from '@/views/sound/general-sound.vue'
import { useAuthStore } from '@/stores/auth'

vi.mock('vue3-toastify', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const stubs = { PageContent: { template: '<div><slot /></div>' }, Icon: true }

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/** The device as seen from the browser: only /lgsoundsync answers. */
const device = (get: () => Response, post: (enabled: boolean) => Response = () => json(500, {})) => {
  const fetchMock = vi.fn(async (url: unknown, init?: RequestInit) => {
    if (!String(url).endsWith('/api/dsptoolkit/lgsoundsync')) return json(404, {})
    return init?.method === 'POST' ? post(JSON.parse(String(init.body)).enabled) : get()
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const mountPage = async () => {
  setActivePinia(createPinia())
  const wrapper = mount(GeneralSound, { global: { stubs } })
  await flushPromises()
  return wrapper
}

const toggle = (w: Awaited<ReturnType<typeof mountPage>>) =>
  w.find<HTMLInputElement>('input[type="checkbox"]')

describe('LG Sound Sync on the general sound page', () => {
  beforeEach(() => {
    vi.mocked(toastify.error).mockClear()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('shows what the device has', async () => {
    device(() => json(200, { enabled: true, supported: true }))
    const w = await mountPage()
    expect(w.text()).toContain('LG Sound Sync')
    expect(toggle(w).element.checked).toBe(true)
  })

  it.each([
    ['the DSP program has no volume register', json.bind(null, 200, { enabled: false, supported: false })],
    ['the DSP toolkit has no such endpoint', json.bind(null, 404, {})],
  ])('is hidden when %s', async (_reason, answer) => {
    device(answer)
    const w = await mountPage()
    expect(w.text()).not.toContain('LG Sound Sync')
  })

  it('sends the new choice to the device', async () => {
    const fetchMock = device(
      () => json(200, { enabled: false, supported: true }),
      (enabled) => json(200, { enabled, supported: true }),
    )
    const w = await mountPage()

    await toggle(w).setValue(true)
    await flushPromises()

    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')
    expect(post?.[1]?.body).toBe(JSON.stringify({ enabled: true }))
    expect(toggle(w).element.checked).toBe(true)
  })

  it('goes back and says so when the device does not accept the change', async () => {
    device(() => json(200, { enabled: false, supported: true }))
    const w = await mountPage()

    await toggle(w).setValue(true)
    await flushPromises()

    expect(toggle(w).element.checked).toBe(false)
    expect(toastify.error).toHaveBeenCalledWith('Failed to switch LG Sound Sync.', {})
  })

  it('goes back quietly when the password prompt is cancelled', async () => {
    device(
      () => json(200, { enabled: false, supported: true }),
      () => json(401, {}),
    )
    const w = await mountPage()
    const auth = useAuthStore()

    await toggle(w).setValue(true)
    await vi.waitFor(() => expect(auth.promptOpen).toBe(true))
    auth.resolvePrompt(false)
    await flushPromises()

    expect(toggle(w).element.checked).toBe(false)
    expect(toastify.error).not.toHaveBeenCalled()
  })
})

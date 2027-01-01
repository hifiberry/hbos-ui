import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useRoute: () => ({ query: {} }),
}))
vi.mock('@/stores/appconfig', () => ({
  useAppConfigStore: () => ({
    getApiBaseUrl: () => 'http://host/api/audiocontrol',
    getConfigApiBaseUrl: () => 'http://host/api/config/v1',
  }),
}))
const { apiFetch } = vi.hoisted(() => ({ apiFetch: vi.fn() }))
vi.mock('@/api/http', () => ({ apiFetch }))

import SystemTools from '@/views/services/system-tools.vue'
import Extensions from '@/views/services/extensions.vue'

type Answer = { status: number; body: unknown }
let answers: Record<string, Answer>
const calls = () => apiFetch.mock.calls.map(([url, init]) => ({
  path: `${init?.method ?? 'GET'} ${String(url).replace('http://host/api/config/v1', '')}`,
  body: init?.body ? JSON.parse(init.body) : undefined,
}))

const global = {
  stubs: {
    Icon: true,
    RouterLink: true,
    PageContent: { template: '<div><slot /></div>' },
    ConfirmationDialog: {
      props: ['isOpen', 'title'],
      emits: ['confirm', 'close'],
      template:
        '<div v-if="isOpen" :data-dialog="title"><button data-test="ok" @click="$emit(\'confirm\')" />' +
        '<button data-test="cancel" @click="$emit(\'close\')" /></div>',
    },
  },
}

const overlay = (extra = {}) => ({
  status: 200,
  body: {
    status: 'success',
    data: {
      available: true, active: false, enabled: false, maintenance: false,
      restart_required: false, warnings: [], ...extra,
    },
  },
})

beforeEach(() => {
  setActivePinia(createPinia())
  vi.spyOn(console, 'error').mockImplementation(() => {})
  answers = {}
  apiFetch.mockReset()
  apiFetch.mockImplementation(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url.replace('http://host/api/config/v1', '')}`
    const { status, body } = answers[key] ?? { status: 404, body: {} }
    return { ok: status < 300, status, json: async () => body }
  })
})

describe('the RAM overlay setting', () => {
  const open = async () => {
    const wrapper = mount(SystemTools, { global })
    await flushPromises()
    return wrapper
  }

  it('is hidden with a configurator that does not know it', async () => {
    expect((await open()).find('[data-test="overlay"]').exists()).toBe(false)
  })

  it('is hidden on an installation that will never have it', async () => {
    answers['GET /system/overlay'] = overlay({
      available: false, unavailable_reason: 'not supported by this installation',
    })
    expect((await open()).find('[data-test="overlay"]').exists()).toBe(false)
  })

  it('says why it is not available, and cannot be switched', async () => {
    answers['GET /system/overlay'] = overlay({
      available: false, unavailable_reason: 'needs more than 1 GB of RAM',
    })
    const card = (await open()).find('[data-test="overlay"]')
    expect(card.text()).toContain('needs more than 1 GB of RAM')
    expect(card.find('input').attributes('disabled')).toBeDefined()
  })

  it('switches on and offers the restart, without restarting by itself', async () => {
    answers['GET /system/overlay'] = overlay()
    answers['POST /system/overlay'] = overlay({ enabled: true, restart_required: true })
    const wrapper = await open()
    await wrapper.find('[data-test="overlay"] input').setValue(true)
    await flushPromises()

    expect(calls()).toContainEqual({ path: 'POST /system/overlay', body: { enabled: true } })
    expect(wrapper.find('[data-test="overlay-restart"]').text()).toContain('On after the next restart')
    expect(calls().some((c) => c.path === 'POST /system/reboot')).toBe(false)

    await wrapper.find('[data-dialog="Restart now?"] [data-test="ok"]').trigger('click')
    expect(calls().some((c) => c.path === 'POST /system/reboot')).toBe(true)
  })

  it('shows a problem and folders that would be lost', async () => {
    answers['GET /system/overlay'] = overlay({
      enabled: true, problem: 'no RAM disk', warnings: ['playlist_directory: /data/x'],
    })
    const text = (await open()).find('[data-test="overlay"]').text()
    expect(text).toContain('no RAM disk')
    expect(text).toContain('/data/x')
  })
})

describe('installing with the RAM overlay on', () => {
  const extension = {
    package: 'hifiberry-x', name: 'X', category: 'tool', summary: '', description: '',
    version: '1', installed_version: null, state: 'available', needs_reboot: 'no',
    icon_url: null, source: 'apt',
  }
  const install = 'POST /extensions/hifiberry-x/install'

  const open = async () => {
    answers['GET /extensions'] = { status: 200, body: { data: { extensions: [extension] } } }
    answers[install] = {
      status: 409, body: { status: 'error', code: 'restart_required', message: 'restarts twice' },
    }
    const wrapper = mount(Extensions, { global })
    await flushPromises()
    await wrapper.find('[data-test="action"]').trigger('click')
    await flushPromises()
    return wrapper
  }

  it('asks first and does nothing on cancel', async () => {
    const wrapper = await open()
    expect(wrapper.find('.extensions-dialog').exists()).toBe(false)
    await wrapper.find('[data-dialog="Restart twice?"] [data-test="cancel"]').trigger('click')
    expect(calls().filter((c) => c.path === install)).toHaveLength(1)
    expect(wrapper.find('[data-dialog]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('does not show the last job while the new one is requested', async () => {
    const done = {
      id: 'r1', package: null, action: 'refresh', phase: 'done', percent: 100,
      exit_code: 0, error: null, started_at: 0, finished_at: 1, log: [],
    }
    answers['POST /extensions/refresh'] = { status: 202, body: { data: { job: done } } }
    answers['GET /extensions/jobs/r1'] = { status: 200, body: { data: { job: done, reboot_required: false } } }
    const wrapper = await open()
    await wrapper.find('[data-dialog="Restart twice?"] [data-test="cancel"]').trigger('click')
    await wrapper.find('.extensions-refresh-btn').trigger('click')
    await flushPromises()

    const answer = apiFetch.getMockImplementation()!
    apiFetch.mockImplementation((url: string, init?: RequestInit) =>
      String(url).endsWith('/install') ? new Promise(() => {}) : answer(url, init))
    await wrapper.find('[data-test="action"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('.extensions-phase').text()).toBe('Starting')
    wrapper.unmount()
  })

  it('repeats the request with the permission and follows the job', async () => {
    const wrapper = await open()
    const job = {
      id: 'j1', package: 'hifiberry-x', action: 'install', phase: 'restarting', percent: 0,
      exit_code: null, error: null, started_at: 0, finished_at: null, log: [],
    }
    answers[install] = { status: 202, body: { data: { job } } }
    answers['GET /extensions/jobs/j1'] = { status: 200, body: { data: { job, reboot_required: false } } }
    await wrapper.find('[data-dialog="Restart twice?"] [data-test="ok"]').trigger('click')
    await flushPromises()

    expect(calls().filter((c) => c.path === install)[1].body).toEqual({ allow_restart: true })
    expect(wrapper.find('.extensions-phase').text()).toContain('Restarting the device')
    expect(wrapper.find('[data-test="restart-note"]').exists()).toBe(true)
    wrapper.unmount()
  })
})

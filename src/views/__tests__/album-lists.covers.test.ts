import { describe, it, expect, vi } from 'vitest'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { category: 'Rock', genre: 'Rock' } }),
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock('@/composables/useLibraryFetch.ts', () => ({
  useLibraryFetch: () => () => ({
    json: async () => ({ error: ref(null), data: ref({ albums: [{ id: '12', name: 'Blue', artists: ['A'] }] }) }),
  }),
}))
vi.mock('@/api/capabilities', () => ({ getCapabilities: async () => ({ images: { sizes: [140, 280] } }) }))
vi.mock('@/stores/appconfig', () => ({ useAppConfigStore: () => ({ getApiBaseUrl: () => '/api' }) }))
vi.mock('@/stores/library.ts', () => ({ useLibraryStore: () => ({ activeLibrary: 'mpd' }) }))

import ByCategory from '@/views/library/albums-by-category.vue'
import ByGenre from '@/views/library/albums-by-genre.vue'

describe('the covers of an album list', () => {
  /** A page of originals is many megabytes, for cells of 140 pixels. */
  it.each([['category', ByCategory], ['genre', ByGenre]])('by %s have the size of the grid', async (_, page) => {
    setActivePinia(createPinia())
    Object.defineProperty(window, 'innerWidth', { value: 1440, configurable: true })
    Object.defineProperty(window, 'devicePixelRatio', { value: 2, configurable: true })
    const grid = { name: 'PosterGrid', props: ['items'], template: '<div />' }
    const w = shallowMount(page, { global: { stubs: { PageContent: { template: '<div><slot /></div>' }, PosterGrid: grid } } })
    await flushPromises()
    expect(w.findComponent(grid).props('items')[0].$cover_src).toBe('/api/library/mpd/image/album:12?size=280')
  })
})

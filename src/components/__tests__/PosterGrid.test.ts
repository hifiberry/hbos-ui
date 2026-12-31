import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { h, nextTick, shallowRef } from 'vue'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/stores/library', () => ({ useLibraryStore: () => ({ isLibraryUpdating: false }) }))

import PosterGrid from '@/components/PosterGrid.vue'

const list = (count: number, title = 'Album') =>
  Array.from({ length: count }, (_, i) => ({ $id: String(i), $title: `${title} ${i}` }))
const grid = (items: unknown[], props = {}) => {
  setActivePinia(createPinia())
  return mount(PosterGrid, { props: { items, loaded: true, ...props } as never, global: { stubs: { Poster: true, Icon: true } } })
}
const shown = (w: ReturnType<typeof grid>) => w.findAll('.poster-item').map((i) => i.attributes('data-id'))

describe('PosterGrid', () => {
  it('draws one part of a long list, and the next at the end of the page', async () => {
    const w = grid(list(120))
    expect(shown(w)).toHaveLength(50)
    for (const count of [100, 120, 120]) {
      window.dispatchEvent(new Event('scroll'))
      await nextTick()
      expect(shown(w)).toHaveLength(count)
    }
    expect(new Set(shown(w)).size).toBe(120)
  })

  it('starts again with a new list', async () => {
    const w = grid(list(120))
    window.dispatchEvent(new Event('scroll'))
    await w.setProps({ items: list(60).reverse() } as never)
    expect(shown(w)).toHaveLength(50)
  })

  /** A list that was asked for again may be new but look the same. */
  it('stays where it is when the albums drawn are the same in a new list', async () => {
    const w = grid(list(170))
    window.dispatchEvent(new Event('scroll'))
    await w.setProps({ items: list(180, 'Renamed') } as never)
    expect(shown(w)).toHaveLength(100)
    expect(w.html()).toContain('Renamed 99')
    window.dispatchEvent(new Event('scroll'))
    await nextTick()
    expect(shown(w)).toHaveLength(150)
    await w.setProps({ items: list(180).reverse() } as never)
    expect(shown(w)).toHaveLength(50)
    await w.setProps({ items: [] } as never)
    expect(shown(w)).toHaveLength(0)
    await w.setProps({ items: list(60) } as never)
    expect(shown(w)).toHaveLength(50)
  })

  /** Looking into each of ten thousand albums takes longer than drawing. */
  it('does not look at the items it does not draw', async () => {
    const read = vi.fn(() => 'x')
    const items = list(100)
    Object.defineProperty(items[99], 'genres', { get: read, enumerable: true })
    const held = shallowRef<unknown[]>([])
    const Page = { render: () => h(PosterGrid as never, { items: held.value, loaded: true }) }
    const w = mount(Page, { global: { stubs: { Poster: true, Icon: true } } })
    held.value = items
    await nextTick()
    expect(w.findAll('.poster-item')).toHaveLength(50)
    expect(read).not.toHaveBeenCalled()
  })
})

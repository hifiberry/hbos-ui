import { describe, it, expect, vi, beforeEach } from 'vitest'
import { isReactive, ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'

const { libraryFetch, library } = vi.hoisted(() => ({
  libraryFetch: vi.fn(),
  library: { activeLibrary: 'mpd', refreshLibraryStatus: vi.fn() },
}))

vi.mock('@/composables/useLibraryFetch.ts', () => ({ useLibraryFetch: () => libraryFetch }))
vi.mock('@/api/capabilities', () => ({ getCapabilities: async () => null }))
vi.mock('@/stores/appconfig', () => ({ useAppConfigStore: () => ({ getApiBaseUrl: () => '/api', apiConfig: () => ({ useProxy: false }) }) }))
vi.mock('@/stores/library.ts', () => ({ useLibraryStore: () => library }))
vi.mock('@/stores/library', () => ({ useLibraryStore: () => library }))

import { useAlbumStore } from '@/stores/album'
import { useArtistStore } from '@/stores/artist'

type Answer = { body: unknown; etag?: string; after?: Promise<void> }
let answers: Record<string, Answer>
const asked = () => libraryFetch.mock.calls.map(([url]) => url)

const later = () => {
  let done = () => {}
  const after = new Promise<void>((resolve) => (done = resolve))
  return { after, done }
}

const album = (id: string, release_date?: string, name = `Album ${id}`, artist = 'Artist') => ({
  id, name, artists: [artist], release_date,
})
const ALBUMS = '/library/:activeLibrary/albums'
const ARTISTS = '/library/:activeLibrary/artists?limit=10000'
const ids = (list: { id: string }[]) => list.map((a) => a.id)

beforeEach(() => {
  setActivePinia(createPinia())
  library.activeLibrary = 'mpd'
  answers = {}
  libraryFetch.mockReset()
  libraryFetch.mockImplementation((url: string) => ({
    json: async () => {
      const { body, etag, after } = answers[url]
      await after
      const response = new Response(null, etag ? { headers: { ETag: etag } } : {})
      return { error: ref(null), data: ref(body), isFinished: ref(true), response: ref(response) }
    },
  }))
})

describe('the album list', () => {
  it('is not made reactive album by album', async () => {
    answers[ALBUMS] = { body: { albums: [album('1')] } }
    const store = useAlbumStore()
    await store.getAlbums()
    expect(isReactive(store.albums[0])).toBe(false)
    expect(isReactive(store.sortedAlbums[0])).toBe(false)
  })

  it('stays the very same while the library has not changed', async () => {
    answers[ALBUMS] = { body: { albums: [album('1')] }, etag: 'W/"albums-1"' }
    const store = useAlbumStore()
    await store.getAlbums()
    const before = store.sortedAlbums
    await store.getAlbums()
    store.clearSearch()
    expect(store.sortedAlbums).toBe(before)

    answers[ALBUMS] = { body: { albums: [album('1'), album('2')] }, etag: 'W/"albums-2"' }
    await store.getAlbums()
    expect(store.sortedAlbums).toHaveLength(2)
  })

  it('is replaced when nothing tells whether it changed', async () => {
    answers[ALBUMS] = { body: { albums: [album('1')] } }
    const store = useAlbumStore()
    await store.getAlbums()
    answers[ALBUMS] = { body: { albums: [album('2')] } }
    await store.getAlbums()
    expect(ids(store.albums)).toEqual(['2'])
  })

  it('is shown while it is asked for again, also after an artist was open', async () => {
    const ofArtist = '/library/:activeLibrary/albums/by-artist-id/7'
    answers[ALBUMS] = { body: { albums: [album('1'), album('2')] } }
    answers[ofArtist] = { body: { albums: [album('2')] } }
    const store = useAlbumStore()
    await store.getAlbums()
    await store.getAlbumByArtistId('7')
    expect(ids(store.albums)).toEqual(['2'])

    const { after, done } = later()
    answers[ALBUMS].after = after
    const again = store.getAlbums()
    expect(ids(store.albums)).toEqual(['1', '2'])
    expect([store.loading, store.loaded]).toEqual([false, true])
    done()
    await again
    expect([store.loading, store.loaded]).toEqual([false, true])
  })

  it('of another library is not shown', async () => {
    answers[ALBUMS] = { body: { albums: [album('1')] }, etag: 'same' }
    const store = useAlbumStore()
    await store.getAlbums()
    library.activeLibrary = 'lms'
    const again = store.getAlbums()
    expect(store.loading).toBe(true)
    await again
    expect(store.albums[0].$cover_src).toContain('/library/lms/')
  })

  it('does not replace the albums of an artist opened meanwhile', async () => {
    const ofArtist = '/library/:activeLibrary/albums/by-artist-id/7'
    const { after, done } = later()
    answers[ALBUMS] = { body: { albums: [album('1'), album('2')] }, after }
    answers[ofArtist] = { body: { albums: [album('2')] } }
    const store = useAlbumStore()
    const all = store.getAlbums()
    await store.getAlbumByArtistId('7')
    done()
    await all
    expect(ids(store.albums)).toEqual(['2'])
    expect(store.loading).toBe(false)
  })

  it('keeps a search typed while it is asked for', async () => {
    const { after, done } = later()
    answers[ALBUMS] = { body: { albums: [album('1', undefined, 'Blue'), album('2', undefined, 'Red')] }, after }
    const store = useAlbumStore()
    const all = store.getAlbums()
    store.setSearchQuery('red')
    done()
    await all
    expect(ids(store.albums)).toEqual(['2'])
  })

  it('becomes empty with the library', async () => {
    answers[ALBUMS] = { body: { albums: [album('1')] } }
    const store = useAlbumStore()
    await store.getAlbums()
    answers[ALBUMS] = { body: { albums: [] } }
    await store.getAlbums()
    expect(store.albums).toEqual([])
  })

  it('is sorted by date and name', async () => {
    answers[ALBUMS] = {
      body: {
        albums: [
          album('b', '1971-01-01', 'beta', 'Zoe'), album('none', undefined, 'none', 'Émile'),
          album('A', '1971-01-01', 'Alpha', 'Adam'), album('new', '2001', 'new', 'eve'),
          album('old', '1950-05-05', 'old', 'Adam'),
        ],
      },
    }
    const store = useAlbumStore()
    await store.getAlbums()
    expect(ids(store.sortedAlbums)).toEqual(['new', 'b', 'A', 'none', 'old'])
    expect(ids(store.sortedAlbumsByReleaseDate)).toEqual(['new', 'A', 'b', 'old', 'none'])
    store.toggleSortOrder()
    expect(ids(store.sortedAlbums)).toEqual(['old', 'none', 'A', 'b', 'new'])
    store.setSortBy('artist')
    expect(ids(store.sortedAlbums)).toEqual(['A', 'old', 'none', 'new', 'b'])
  })
})

describe('while the list is asked for again', () => {
  it('an album opened from it is still loading', async () => {
    answers[ALBUMS] = { body: { albums: [album('1')] } }
    const store = useAlbumStore()
    await store.getAlbums()
    const list = store.getAlbums()
    const { after, done } = later()
    answers['/library/:activeLibrary/album/by-id/1'] = { body: { album: album('1') }, after }
    const one = store.getAlbumByAlbumId('1')
    await list
    expect(store.loadingAlbum).toBe(true)
    done()
    await one
    expect(store.loadingAlbum).toBe(false)
    expect(store.album?.id).toBe('1')
  })

  it('an answer from before a deletion does not bring the album back', async () => {
    const { after, done } = later()
    answers[ALBUMS] = { body: { albums: [album('1'), album('2')] }, after }
    const store = useAlbumStore()
    const early = store.getAlbums()
    await Promise.resolve()
    await vi.waitFor(() => expect(asked()).toHaveLength(1))
    answers[ALBUMS] = { body: { albums: [album('2')] } }
    await store.getAlbums()
    done()
    await early
    store.clearSearch()
    expect(ids(store.albums)).toEqual(['2'])
  })

  it('all albums are kept although an artist was opened', async () => {
    const { after, done } = later()
    answers[ALBUMS] = { body: { albums: [album('1'), album('2')] }, after }
    answers['/library/:activeLibrary/albums/by-artist-id/7'] = { body: { albums: [] } }
    const store = useAlbumStore()
    const all = store.getAlbums()
    await store.getAlbumByArtistId('7')
    expect(store.loaded).toBe(true)
    done()
    await all
    expect(store.allAlbums).toHaveLength(2)
    expect(store.albums).toEqual([])
  })

  it('it is known whether a scan runs before the list becomes empty', async () => {
    answers[ALBUMS] = { body: { albums: [album('1')] } }
    answers[ARTISTS] = { body: { artists: [{ id: '1', name: 'a', album_count: 1 }] } }
    const store = useAlbumStore()
    const artists = useArtistStore()
    await store.getAlbums()
    await artists.getArtists()
    answers[ALBUMS] = { body: { albums: [] } }
    answers[ARTISTS] = { body: { artists: [] } }
    const seen: number[] = []
    library.refreshLibraryStatus.mockImplementation(async () => {
      seen.push(store.albums.length, artists.artists.length)
    })
    await store.getAlbums()
    await artists.getArtists()
    library.refreshLibraryStatus.mockReset()
    expect(seen).toEqual([1, 1, 0, 1])
    expect(artists.artists).toEqual([])
  })
})

describe('the genre filter', () => {
  const of = (genre: string) => `/library/:activeLibrary/albums/by-category/${genre}`

  it('asks for all genres at once', async () => {
    const { after, done } = later()
    answers[of('Rock')] = { body: { albums: [{ id: '1' }] }, after }
    answers[of('Jazz')] = { body: { albums: [{ id: '3' }] } }
    answers[ALBUMS] = { body: { albums: [album('1'), album('2'), album('3')] } }
    const store = useAlbumStore()
    await store.getAlbums()
    const filtered = store.setGenreFilter(['Rock', 'Jazz'])
    expect(asked()).toContain(of('Jazz'))
    done()
    await filtered
    expect(ids(store.albums)).toEqual(['1', '3'])
  })

  it('shows the last choice, whichever answer comes last', async () => {
    const { after, done } = later()
    answers[of('Rock')] = { body: { albums: [{ id: '1' }] }, after }
    answers[of('Jazz')] = { body: { albums: [{ id: '3' }] } }
    answers[ALBUMS] = { body: { albums: [album('1'), album('3')] } }
    const store = useAlbumStore()
    await store.getAlbums()
    const first = store.setGenreFilter(['Rock'])
    await store.setGenreFilter(['Jazz'])
    done()
    await first
    expect(ids(store.albums)).toEqual(['3'])
  })
})

describe('the artist list', () => {
  const artist = (id: string, name = id) => ({ id, name, album_count: 1, thumb_url: ['/a.jpg'] })

  it('stays the very same while the library has not changed, and is quiet', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    answers[ARTISTS] = { body: { artists: [artist('1', 'b'), artist('2', 'A')] }, etag: 'W/"artists-1"' }
    const store = useArtistStore()
    await store.getArtists()
    expect(isReactive(store.artists[0])).toBe(false)
    const before = store.sortedArtists
    expect(ids(before)).toEqual(['2', '1'])

    store.setSearchQuery('b')
    expect(ids(store.artists)).toEqual(['1'])
    const again = store.getArtists()
    store.clearSearch()
    expect(ids(store.sortedArtists)).toEqual(['2', '1'])
    expect([store.loading, store.loaded]).toEqual([false, true])
    const shown = store.sortedArtists
    await again
    expect(store.sortedArtists).toBe(shown)
    expect(log).not.toHaveBeenCalled()
  })
})

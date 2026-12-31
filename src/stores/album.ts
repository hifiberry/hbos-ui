import { ref, shallowRef, computed } from 'vue'
import { defineStore } from 'pinia'
import type {
  Album,
  AlbumByArtistResponse,
  AlbumDetails,
  AlbumResponse,
  AlbumsResponse,
} from '@/types/library'

import { useLibraryFetch } from '@/composables/useLibraryFetch.ts'
import { useToastStore } from '@/stores/toast'
import { useLibraryStore } from '@/stores/library.ts'

import { useAppConfigStore } from '@/stores/appconfig'
import { useCapabilitiesStore } from '@/stores/capabilities'
import { gridImageSize, withImageSize } from '@/api/imagesize'
import { compareText, sortedByKey } from '@/utils/sorted'

/** When an album was released, or null if that is not known. */
const releaseTime = (album: Album): number | null => {
  const time = album.release_date ? Date.parse(album.release_date) : NaN
  return Number.isNaN(time) ? null : time
}

export const useAlbumStore = defineStore('album', () => {
  const configStore = useAppConfigStore()
  const libraryFetch = useLibraryFetch()
  const toastStore = useToastStore()
  const libraryStore = useLibraryStore()
  const capabilitiesStore = useCapabilitiesStore()

  // State
  const loading = ref<boolean>(false)
  const loaded = ref<boolean>(false)
  // Of the single album: the list may still be loading when one is opened
  const loadingAlbum = ref<boolean>(false)
  // Shallow: making thousands of albums reactive takes longer than all the rest.
  // The lists are replaced as a whole and never changed in place.
  const albums = shallowRef<Album[]>([])
  const allAlbums = shallowRef<Album[]>([]) // Store all albums
  // What allAlbums was made from, to keep it while that is still the same
  let heldLibrary: string | null = null
  let heldVersion: string | null = null
  // Counts what was asked for, so that a late answer does not replace a newer one
  let listRequest = 0
  let allRequest = 0
  let genreRequest = 0
  const album = ref<AlbumDetails | null>(null)
  const searchQuery = ref<string>('')
  const sortBy = ref<'release_date' | 'artist' | 'random'>('release_date')
  const sortOrder = ref<'asc' | 'desc'>('desc')
  // Map from album.$id to a random sort key, rebuilt on each shuffle
  const randomKeys = ref<Map<string, number>>(new Map())
  // Genre filter state
  const genres = ref<string[]>([])
  const selectedGenres = ref<string[]>([])
  const genreAlbumIds = ref<Set<string>>(new Set())

  // Getter
  const sortedAlbums = computed(() => {
    const byName = (x: Album, y: Album) => compareText(x.name, y.name)

    if (sortBy.value === 'random') {
      const keys = randomKeys.value
      return sortedByKey(albums.value, (album) => keys.get(album.$id!) ?? 0, (a, b) => a - b)
    }

    // For artist sorting, always use ascending order
    if (sortBy.value === 'artist') {
      return sortedByKey(
        albums.value,
        (album) => album.artists[0] || '',
        (a, b, x, y) => compareText(a, b) || byName(x, y),
      )
    }

    const direction = sortOrder.value === 'desc' ? -1 : 1
    return sortedByKey(
      albums.value,
      (album) => releaseTime(album) ?? 0,
      (a, b, x, y) => direction * (a - b || byName(x, y)),
    )
  })

  // Newest first, albums without a date last
  const sortedAlbumsByReleaseDate = computed(() =>
    sortedByKey(
      albums.value,
      (album) => releaseTime(album) ?? -Infinity,
      (a, b, x, y) => (a === b ? compareText(x.name, y.name) : b - a),
    ),
  )

  // Filter function that updates the albums array directly (applies both search and genre filters)
  const filterAlbums = (query: string) => {
    let filtered = allAlbums.value

    if (genreAlbumIds.value.size > 0) {
      filtered = filtered.filter(a => genreAlbumIds.value.has(a.$id!))
    }

    if (query.trim()) {
      const lowerQuery = query.toLowerCase().trim()
      filtered = filtered.filter(album =>
        album.name.toLowerCase().includes(lowerQuery) ||
        album.artists.some(artist => artist.toLowerCase().includes(lowerQuery))
      )
    }

    albums.value = filtered
  }

  const loadGenres = async () => {
    const { data } = await libraryFetch<{ categories: string[] }>(
      '/library/:activeLibrary/categories',
    ).json()
    if (data.value?.categories) {
      genres.value = data.value.categories
    }
  }

  const setGenreFilter = async (newGenres: string[]) => {
    const request = ++genreRequest
    selectedGenres.value = newGenres
    if (newGenres.length === 0) {
      genreAlbumIds.value = new Set()
    } else {
      const answers = await Promise.all(
        newGenres.map((genre) =>
          libraryFetch<{ albums: Array<{ id: string }> }>(
            `/library/:activeLibrary/albums/by-category/${encodeURIComponent(genre)}`,
          ).json(),
        ),
      )
      if (request !== genreRequest) return

      const ids = new Set<string>()
      for (const { data } of answers) {
        for (const a of data.value?.albums ?? []) ids.add(a.id)
      }
      genreAlbumIds.value = ids
    }
    filterAlbums(searchQuery.value)
  }

  // Action
  /**
   * Load all albums and show them, without search or genre filter.
   *
   * Albums that are already there are shown at once, and stay if the library
   * has not changed.
   */
  const getAlbums = async () => {
    const request = ++listRequest
    const requestOfAll = ++allRequest
    genreRequest++
    selectedGenres.value = []
    genreAlbumIds.value = new Set()
    searchQuery.value = ''

    const held = allAlbums.value.length > 0 && heldLibrary === libraryStore.activeLibrary
    if (held) albums.value = allAlbums.value
    loading.value = !held
    loaded.value = held

    // The ladder gates ?size=, so it has to be known before the URLs are built.
    await capabilitiesStore.ensureLoaded()

    const { error, data, isFinished, response } = await libraryFetch<AlbumsResponse>(
      '/library/:activeLibrary/albums',
    ).json()

    if (requestOfAll !== allRequest) return

    if (error.value) {
      toastStore.showErrorToast(`Get Albums Error: ${error.value}`)
    }

    if (data.value?.albums && data.value.albums.length) {
      const coverSize = gridImageSize()
      const etag = response?.value?.headers.get('ETag')
      const version = etag ? `${etag} ${coverSize}` : null
      const unchanged = held && version !== null && version === heldVersion
      const mappedAlbums = unchanged ? allAlbums.value : data.value.albums.map((album: Album) => {
        return {
          ...album,
          $id: album.id,
          $title: album.name,
          $subtitle: `${album.artists[0]}`,
          $note: `${album.release_date ? album.release_date.substring(0, 4) : 'Unknown year'}`,
          $cover_src: getAlbumCoverById(album.id, coverSize),
        }
      })

      // Store all albums and set the filtered albums
      allAlbums.value = mappedAlbums
      heldLibrary = libraryStore.activeLibrary
      heldVersion = version
      if (request === listRequest) filterAlbums(searchQuery.value)
    } else {
      // No albums found - refresh library status to check if library is still updating
      await libraryStore.refreshLibraryStatus()
      if (!error.value && requestOfAll === allRequest) {
        allAlbums.value = []
        if (request === listRequest) albums.value = []
      }
    }

    if (request !== listRequest) return
    loading.value = false
    loaded.value = isFinished.value
  }

  const getAlbumByAlbumId = async (id: string) => {
    album.value = null
    loadingAlbum.value = true

    const { error, data } = await libraryFetch<AlbumResponse>(
      `/library/:activeLibrary/album/by-id/${id}`,
    ).json()

    if (error.value) {
      toastStore.showErrorToast(error.value)
    }

    if (data.value?.album) {
      album.value = data.value.album
    }

    loadingAlbum.value = false
  }

  const getAlbumByArtistId = async (id: string) => {
    const request = ++listRequest
    genreRequest++
    loading.value = true
    loaded.value = false
    albums.value = []

    await capabilitiesStore.ensureLoaded()

    const { error, data } = await libraryFetch<AlbumByArtistResponse>(
      `/library/:activeLibrary/albums/by-artist-id/${id}`,
    ).json()

    if (request !== listRequest) return

    if (error.value) {
      toastStore.showErrorToast(error.value)
    }

    if (data.value?.albums && data.value.albums.length > 0) {
      const coverSize = gridImageSize()
      // albums.value = data.value.albums
      albums.value = data.value.albums.map((album: Album) => {
        return {
          ...album,
          $id: album.id,
          $title: album.name,
          $subtitle: `${album.artists[0]}`,
          $note: `${album.release_date ? album.release_date.substring(0, 4) : 'Unknown year'}`,
          $cover_src: getAlbumCoverById(album.id, coverSize),
        }
      })
    }

    loading.value = false
    loaded.value = true
  }

  /**
   * Cover art URL for an album.
   *
   * `size` is the number of device pixels the caller will draw it in; omit it
   * for the original. The grids pass one because they draw 50-100 covers in a
   * 140px cell at once; the detail page draws one, so it keeps the original
   * rather than splitting the cache for no gain.
   */
  const getAlbumCoverById = (id: string, size?: number) => {
    const apiBase = configStore.getApiBaseUrl()
    const url = `${apiBase}/library/${libraryStore.activeLibrary}/image/album:${id}`
    return size === undefined ? url : withImageSize(url, size, capabilitiesStore.imageSizes)
  }

  const setSearchQuery = (query: string) => {
    searchQuery.value = query
    filterAlbums(query)
  }

  const clearSearch = () => {
    searchQuery.value = ''
    filterAlbums('')
  }

  const shuffleAlbums = () => {
    const keys = new Map<string, number>()
    for (const album of albums.value) {
      keys.set(album.$id!, Math.random())
    }
    randomKeys.value = keys
    sortBy.value = 'random'
  }

  const setSortBy = (newSortBy: 'release_date' | 'artist' | 'random') => {
    if (newSortBy === 'random') {
      shuffleAlbums()
      return
    }
    sortBy.value = newSortBy

    // When switching to artist sorting, always set to ascending
    if (newSortBy === 'artist') {
      sortOrder.value = 'asc'
    }
  }

  const setSortOrder = (newSortOrder: 'asc' | 'desc') => {
    sortOrder.value = newSortOrder
  }

  const toggleSortOrder = () => {
    sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc'
  }

  return {
    // State
    loading,
    loaded,
    loadingAlbum,
    allAlbums,
    albums,
    album,
    searchQuery,
    sortBy,
    sortOrder,
    genres,
    selectedGenres,

    // Getter
    sortedAlbums,
    sortedAlbumsByReleaseDate,

    // Action
    getAlbums,
    getAlbumByArtistId,
    getAlbumByAlbumId,
    getAlbumCoverById,
    setSearchQuery,
    clearSearch,
    filterAlbums,
    loadGenres,
    setGenreFilter,
    setSortBy,
    setSortOrder,
    toggleSortOrder,
    shuffleAlbums,
  }
})

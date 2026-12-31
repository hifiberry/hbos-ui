import { ref, shallowRef, computed } from 'vue'
import { defineStore } from 'pinia'
import type { Artist, ArtistMetadata } from '@/types/library'
import { useRouter } from 'vue-router'

import { useToastStore } from '@/stores/toast'
import { useLibraryStore } from '@/stores/library'
import { useLibraryFetch } from '@/composables/useLibraryFetch.ts'
import { rewriteImageUrl } from '@/api/utils'
import { gridImageSize, withImageSize } from '@/api/imagesize'
import { useCapabilitiesStore } from '@/stores/capabilities'
import { compareText } from '@/utils/sorted'

export const useArtistStore = defineStore('artist', () => {
  const libraryFetch = useLibraryFetch()
  const toastStore = useToastStore()
  const libraryStore = useLibraryStore()
  const capabilitiesStore = useCapabilitiesStore()
  const router = useRouter()

  const page = ref<number>(1)
  const hasMore = ref<boolean>(true)

  // State
  const loading = ref<boolean>(false)
  const loaded = ref<boolean>(false)
  // Shallow, and kept while the library is the same: see the album store.
  const artists = shallowRef<Artist[]>([])
  const allArtists = shallowRef<Artist[]>([]) // Store all artists
  let heldLibrary: string | null = null
  let heldVersion: string | null = null
  const artistByName = ref<ArtistMetadata | null>(null)
  const searchQuery = ref<string>('')

  // Getter
  const sortedArtists = computed(() => {
    return [...artists.value].sort((a, b) => compareText(a.name, b.name))
  })

  // Get artist by ID from existing data
  const getArtistByIdFromStore = (id: string) => {
    return allArtists.value.find(artist => artist.$id === id) || null
  }

  // Filter function that updates the artists array directly
  const filterArtists = (query: string) => {
    if (!query.trim()) {
      // If no query, show all artists
      artists.value = allArtists.value
    } else {
      // Filter artists by name
      const lowerQuery = query.toLowerCase().trim()
      artists.value = allArtists.value.filter(artist =>
        artist.name.toLowerCase().includes(lowerQuery)
      )
    }
  }

  // Action
  /**
   * Load all artists. Those that are already there are shown at once, and stay
   * if the library has not changed.
   */
  const getArtists = async () => {
    searchQuery.value = ''
    const held = allArtists.value.length > 0 && heldLibrary === libraryStore.activeLibrary
    if (held) artists.value = allArtists.value
    loading.value = !held
    loaded.value = held

    // The ladder gates ?size=, so it has to be known before the URLs are built.
    await capabilitiesStore.ensureLoaded()

    // Load all artists at once by using a large limit parameter
    const { error, data, isFinished, response } = await libraryFetch('/library/:activeLibrary/artists?limit=10000').json()

    if (error.value) {
      toastStore.showErrorToast(`Get Artists Error: ${error.value}`)
    }

    if (data.value?.artists && data.value.artists.length > 0) {
      const coverSize = gridImageSize()
      const etag = response?.value?.headers.get('ETag')
      const version = etag ? `${etag} ${coverSize}` : null
      const unchanged = held && version !== null && version === heldVersion
      const mappedArtists = unchanged ? allArtists.value : data.value.artists.map((artist: Artist) => {
        // Process the cover art URL through the rewrite function
        // The grid draws these in a 140px circle. thumb_url is acr's own
        // artist image route unless a provider filled it in first, which is
        // why the size is applied through withImageSize rather than appended.
        let coverSrc = null
        if (artist.thumb_url && artist.thumb_url.length > 0) {
          coverSrc = withImageSize(
            rewriteImageUrl(artist.thumb_url[0]),
            coverSize,
            capabilitiesStore.imageSizes,
          )
        }

        return {
          ...artist,
          $id: artist.id,
          $title: artist.name,
          $subtitle: `${artist.album_count} album${artist.album_count !== 1 ? 's' : ''}`,
          $cover_src: coverSrc,
        }
      })

      // Store all artists and set the filtered artists
      allArtists.value = mappedArtists
      heldLibrary = libraryStore.activeLibrary
      heldVersion = version
      filterArtists(searchQuery.value)
    } else {
      // No artists found - refresh library status to check if library is still updating
      await libraryStore.refreshLibraryStatus()
      if (!error.value) {
        allArtists.value = []
        artists.value = []
      }
    }

    loading.value = false
    loaded.value = isFinished.value
  }

  const getMoreArtists = async () => {
    if (!hasMore.value || loading.value) return

    const { error, data, isFinished } = await libraryFetch(
      `/library/:activeLibrary/artists?page=${page.value}`,
    ).json()

    if (error.value) {
      toastStore.showErrorToast(`Get Artists Error: ${error.value}`)
    }

    if (data.value?.artists.length) {
      artists.value = [...artists.value, ...data.value.artists]
      page.value++
    } else {
      hasMore.value = false
    }

    loading.value = false
    loaded.value = isFinished.value
  }

  const getArtistByName = async (name: string) => {
    loading.value = true
    loaded.value = false

    const { error, data, isFinished } = await libraryFetch(
      `/library/:activeLibrary/artist/by-name/${name.toLowerCase()}`,
    ).json()

    if (error.value) {
      toastStore.showErrorToast(`Get Artists by Name Error: ${error.value}`)
    }

    if (data.value?.artist) {
      artistByName.value = data.value.artist
      router.push({
        name: 'artist-album',
        params: {
          artistId: data.value.artist.id,
        },
      })
    } else {
      artists.value = []
    }

    loading.value = false
    loaded.value = isFinished.value
  }

  const setSearchQuery = (query: string) => {
    searchQuery.value = query
    filterArtists(query)
  }

  const clearSearch = () => {
    searchQuery.value = ''
    filterArtists('')
  }

  return {
    // State
    loading,
    loaded,
    artists,
    allArtists,
    artistByName,
    searchQuery,

    // Getter
    sortedArtists,

    // Action
    getArtists,
    getArtistByName,
    getArtistByIdFromStore,
    getMoreArtists,
    setSearchQuery,
    clearSearch,
    filterArtists,
  }
})

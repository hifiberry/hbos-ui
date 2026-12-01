import { describe, expect, it } from 'vitest'
import { isPlaylistUrl } from '@/stores/radio'

describe('isPlaylistUrl', () => {
  it('recognises M3U and PLS playlists', () => {
    expect(isPlaylistUrl('http://radio.example/stream/pls/station.pls')).toBe(true)
    expect(isPlaylistUrl('http://radio.example/station.M3U')).toBe(true)
  })

  it('ignores a query string or fragment', () => {
    expect(isPlaylistUrl('http://radio.example/listen.pls?sid=1')).toBe(true)
    expect(isPlaylistUrl('http://radio.example/listen.m3u#top')).toBe(true)
  })

  it('leaves streams alone, including HLS', () => {
    expect(isPlaylistUrl('https://listen.radio.example/station_128k.mp3')).toBe(false)
    expect(isPlaylistUrl('https://radio.example/live/index.m3u8')).toBe(false)
    expect(isPlaylistUrl('http://radio.example/stream?format=pls')).toBe(false)
  })
})

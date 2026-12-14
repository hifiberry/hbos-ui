import { useAppConfigStore } from '@/stores/appconfig'
import { apiFetch } from '@/api/http'

const API_TIMEOUT = 10000
const DSP_PROFILE_DEPLOYMENT_TIMEOUT = 90000 // 90 seconds for DSP profile deployment

// Hardware Detection Types
export interface DetectedDSP {
  detected_dsp: string
  status: 'detected' | 'not_detected'
}

// Metadata Types
export interface DSPMetadata {
  checksum: string
  // Declared by the profile XML, so present on any profile that names them.
  // programID identifies the DSP program; modelName the board it was built
  // for, which is what decides whether another profile may replace it.
  programID?: string
  modelName?: string
  _system?: {
    profileName: string
    profileVersion: string
    sampleRate: number
  }
  [key: string]: unknown
}

// Program Checksum Types
export interface DSPProgramChecksumResponse {
  /** Signature-mode MD5 -- kept for older clients. */
  checksum: string
  format: string
  /** Checksums over the program length (what profile `checksum_sha1` is made of). */
  length?: { md5?: string; sha1?: string }
  /** Checksums up to the program's end signature. */
  signature?: { md5?: string; sha1?: string }
}

// Program Info Types
export interface DSPProgramInfo {
  program_length: number
  checksums: {
    md5: string
    sha1: string
  }
}

// Memory Types
export interface MemoryReadResponse {
  address: string
  values: string[] | number[]
}

export interface MemoryWriteRequest {
  address: string
  value: string | number | (string | number)[]
  store?: boolean
}

export interface MemoryWriteResponse {
  address: string
  values: (string | number)[]
  status: 'success'
  stored?: boolean
}

// Filter Types
export interface FilterCoefficients {
  a0: number
  a1: number
  a2: number
  b0: number
  b1: number
  b2: number
}

export interface PeakingEqFilter {
  type: 'PeakingEq'
  f: number
  db: number
  q: number
}

export interface LowPassFilter {
  type: 'LowPass'
  f: number
  db: number
  q: number
}

export interface HighPassFilter {
  type: 'HighPass'
  f: number
  db: number
  q: number
}

export interface LowShelfFilter {
  type: 'LowShelf'
  f: number
  db: number
  slope: number
  gain: number
}

export interface HighShelfFilter {
  type: 'HighShelf'
  f: number
  db: number
  slope: number
  gain: number
}

export interface VolumeFilter {
  type: 'Volume'
  db: number
}

export interface GenericBiquadFilter {
  type: 'GenericBiquad'
  a0?: number
  a1?: number
  a2?: number
  b0?: number
  b1?: number
  b2?: number
}

export type DSPFilter = PeakingEqFilter | LowPassFilter | HighPassFilter |
                       LowShelfFilter | HighShelfFilter | VolumeFilter | GenericBiquadFilter

export interface BiquadRequest {
  address: string
  offset?: number
  sampleRate?: number
  filter: DSPFilter | FilterCoefficients
}

export interface BiquadResponse {
  status: 'success'
  address: string
  sampleRate: number
  filter?: DSPFilter
  coefficients: FilterCoefficients
}

export interface BankFilterEntry {
  offset: number
  filter: DSPFilter | FilterCoefficients
}

export interface BankWriteRequest {
  address: string
  filters: BankFilterEntry[]
  sampleRate?: number
  /**
   * Profile checksum to file the write under. Left unset by this client: the
   * endpoint falls back to the checksum of the running profile, which is the
   * one we would have sent. Declared because the endpoint accepts it.
   */
  checksum?: string
}

export interface BankWriteResponse {
  status: 'success' | 'partial'
  address: string
  checksum: string
  sampleRate: number
  written: number
  total: number
  results: Array<{ offset: number; address: string }>
  errors?: string[]
}

/**
 * Thrown when the device's sigmatcpserver predates POST /filters/bank.
 * Callers fall back to writing the bank one slot at a time.
 */
export class BankEndpointUnavailableError extends Error {
  constructor() {
    super('This device does not support bulk filter bank writes')
    this.name = 'BankEndpointUnavailableError'
  }
}

// Register Types
export interface RegisterReadResponse {
  address: string
  values: string[]
}

export interface RegisterWriteRequest {
  address: string
  value: string
}

export interface RegisterWriteResponse {
  address: string
  value: string
  status: 'success'
}

// Frequency Response Types
export interface FrequencyResponseRequest {
  filters: DSPFilter[]
  frequencies?: number[]
  pointsPerOctave?: number
}

export interface FrequencyResponseResponse {
  frequencies: number[]
  response: number[]
}

// Cache Types
export interface CacheStatus {
  profile: {
    cached: boolean
    path: string
    name: string
  }
  metadata: {
    cached: boolean
    keyCount: number
    system: {
      profileName: string
      profileVersion: string
      sampleRate: number
    }
  }
}

// Profiles Types
export interface DSPProfile {
  sampleRate: string
  profileName: string
  profileVersion: string
  programID: string
  modelName: string
  checksum: string
  /**
   * Who made the profile, from `<metadata type="author">`. Set on profiles
   * contributed by users; HiFiBerry's own profiles leave it out.
   */
  author?: string
  /** Optional link to the author, from `<metadata type="authorURL">`. */
  authorURL?: string
  _system: {
    profileName: string
    profileVersion: string
    sampleRate: number
    filename: string
    filepath: string
  }
  [key: string]: unknown
}

export interface DSPProfilesMetadataResponse {
  profiles: Record<string, DSPProfile>
  count: number
  directory: string
}

export interface DSPProfileUpdateRequest {
  xml?: string
  file?: string
  url?: string
}

export interface DSPProfileUpdateResponse {
  status: 'success'
  message: string
  checksum: {
    memory: string
    profile: string
    match: boolean
  }
}

// Filter Store Types
export interface StoredFilter {
  address: string
  offset: number
  filter: DSPFilter | FilterCoefficients
  timestamp: number
}

export interface FilterStoreResponse {
  checksum?: string
  current?: boolean
  filters: Record<string, StoredFilter>
  profiles?: Record<string, Record<string, StoredFilter>>
}

export interface FilterStoreRequest {
  checksum?: string
  filters: Array<{
    address: string
    offset?: number
    filter: DSPFilter | FilterCoefficients
  }>
}

export interface FilterStoreDeleteResponse {
  status: 'success'
  message: string
}

// Filter Bypass Types
export interface FilterBypassSetRequest {
  address: string
  bypassed: boolean
  offset?: number
  checksum?: string
  bank?: boolean  // New parameter for bank-level bypass
}

export interface FilterBypassSetResponse {
  status: 'success'
  message: string
  checksum: string
  address: string
  offset?: number
  bypassed: boolean
  bank_mode?: boolean     // New field for bank mode response
  total_filters?: number  // New field for total filters in bank
  successful?: number     // New field for successful bypass operations
}

// API Functions
async function apiRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const appConfigStore = useAppConfigStore()
  const baseUrl = appConfigStore.getDSPToolkitApiBaseUrl()
  const url = `${baseUrl}${endpoint}`

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT)

  try {
    const response = await apiFetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      }
    })

    clearTimeout(timeoutId)

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`)
    }

    // Check if response is actually JSON by looking at content type
    const contentType = response.headers.get('content-type')
    if (!contentType || !contentType.includes('application/json')) {
      // Try to read as text to check if it's HTML
      const text = await response.text()
      if (text.trim().startsWith('<!DOCTYPE') || text.trim().startsWith('<html')) {
        throw new Error('HiFiBerry DSP software not available')
      }
      throw new Error('Invalid response format from DSP service')
    }

    return await response.json()
  } catch (error) {
    clearTimeout(timeoutId)

    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('Request timeout')
    }

    // Check for JSON parsing errors that might indicate HTML response
    if (error instanceof SyntaxError && error.message.includes('Unexpected token')) {
      throw new Error('HiFiBerry DSP software not available')
    }

    throw error
  }
}

// Long-running API request function for operations like DSP profile deployment
async function longApiRequest<T>(endpoint: string, options: RequestInit = {}, timeout: number = DSP_PROFILE_DEPLOYMENT_TIMEOUT): Promise<T> {
  const appConfigStore = useAppConfigStore()
  const baseUrl = appConfigStore.getDSPToolkitApiBaseUrl()
  const url = `${baseUrl}${endpoint}`

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeout)

  try {
    const response = await apiFetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      }
    })

    clearTimeout(timeoutId)

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`)
    }

    // Check if response is actually JSON by looking at content type
    const contentType = response.headers.get('content-type')
    if (!contentType || !contentType.includes('application/json')) {
      // Try to read as text to check if it's HTML
      const text = await response.text()
      if (text.trim().startsWith('<!DOCTYPE') || text.trim().startsWith('<html')) {
        throw new Error('HiFiBerry DSP software not available')
      }
      throw new Error('Invalid response format from DSP service')
    }

    return await response.json()
  } catch (error) {
    clearTimeout(timeoutId)

    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error(`Request timeout (exceeded ${timeout / 1000} seconds)`)
    }

    // Check for JSON parsing errors that might indicate HTML response
    if (error instanceof SyntaxError && error.message.includes('Unexpected token')) {
      throw new Error('HiFiBerry DSP software not available')
    }

    throw error
  }
}

// Hardware Detection API
export async function getDetectedDSP(): Promise<DetectedDSP> {
  return apiRequest<DetectedDSP>('/hardware/dsp')
}

// Metadata API
export async function getMetadata(params?: {
  start?: string
  filter?: 'biquad'
}): Promise<DSPMetadata> {
  const queryParams = new URLSearchParams()

  if (params?.start) {
    queryParams.append('start', params.start)
  }

  if (params?.filter) {
    queryParams.append('filter', params.filter)
  }

  const query = queryParams.toString()
  const endpoint = query ? `/metadata?${query}` : '/metadata'

  return apiRequest<DSPMetadata>(endpoint)
}

// Memory Access API
export async function readMemory(
  address: string,
  length?: number,
  format?: 'hex' | 'int' | 'float'
): Promise<MemoryReadResponse> {
  const queryParams = new URLSearchParams()

  if (format) {
    queryParams.append('format', format)
  }

  const query = queryParams.toString()
  const lengthPath = length ? `/${length}` : ''
  const endpoint = query
    ? `/memory/${address}${lengthPath}?${query}`
    : `/memory/${address}${lengthPath}`

  return apiRequest<MemoryReadResponse>(endpoint)
}

export async function writeMemory(request: MemoryWriteRequest): Promise<MemoryWriteResponse> {
  return apiRequest<MemoryWriteResponse>('/memory', {
    method: 'POST',
    body: JSON.stringify(request)
  })
}

// Biquad Filter API
export async function setBiquadFilter(request: BiquadRequest): Promise<BiquadResponse> {
  return apiRequest<BiquadResponse>('/biquad', {
    method: 'POST',
    body: JSON.stringify(request)
  })
}

/**
 * Write a complete filter bank in one request.
 *
 * `filters` must cover every slot of the bank -- send a transparent biquad
 * ({a0:1,a1:0,a2:0,b0:1,b1:0,b2:0}) for slots that should be empty. Writing a
 * bank one setBiquadFilter() call at a time is what left banks half applied
 * when a request was dropped mid-sequence (hifiberry-os#626).
 */
export async function setFilterBank(request: BankWriteRequest): Promise<BankWriteResponse> {
  let response: BankWriteResponse
  try {
    response = await apiRequest<BankWriteResponse>('/filters/bank', {
      method: 'POST',
      body: JSON.stringify(request)
    })
  } catch (error) {
    if (error instanceof Error && /HTTP 404/.test(error.message)) {
      throw new BankEndpointUnavailableError()
    }
    throw error
  }

  if (response.status === 'partial') {
    throw new Error(
      `Filter bank only partially written (${response.written}/${response.total}): ` +
      `${(response.errors ?? []).join('; ')}`
    )
  }

  return response
}

// Register Access API
export async function readRegister(
  address: string,
  length?: number
): Promise<RegisterReadResponse> {
  const lengthPath = length ? `/${length}` : ''
  const endpoint = `/register/${address}${lengthPath}`

  return apiRequest<RegisterReadResponse>(endpoint)
}

export async function writeRegister(request: RegisterWriteRequest): Promise<RegisterWriteResponse> {
  return apiRequest<RegisterWriteResponse>('/register', {
    method: 'POST',
    body: JSON.stringify(request)
  })
}

// Frequency Response API
export async function calculateFrequencyResponse(
  request: FrequencyResponseRequest
): Promise<FrequencyResponseResponse> {
  return apiRequest<FrequencyResponseResponse>('/frequency-response', {
    method: 'POST',
    body: JSON.stringify(request)
  })
}

// Cache Management API
export async function getCacheStatus(): Promise<CacheStatus> {
  return apiRequest<CacheStatus>('/cache')
}

export async function clearCache(): Promise<{ status: string }> {
  return apiRequest<{ status: string }>('/cache/clear', {
    method: 'POST'
  })
}

export async function getDSPProfile(): Promise<string> {
  const appConfigStore = useAppConfigStore()
  const baseUrl = appConfigStore.getDSPToolkitApiBaseUrl()
  const response = await apiFetch(`${baseUrl}/dspprofile`)
  return response.text()
}

export async function updateDSPProfile(request: DSPProfileUpdateRequest): Promise<DSPProfileUpdateResponse> {
  return longApiRequest<DSPProfileUpdateResponse>('/dspprofile', {
    method: 'POST',
    body: JSON.stringify(request)
  })
}

// Profiles API
export async function getDSPProfilesMetadata(): Promise<DSPProfilesMetadataResponse> {
  return apiRequest<DSPProfilesMetadataResponse>('/profiles/metadata')
}

// Program Checksum API
export async function getDSPProgramChecksum(): Promise<DSPProgramChecksumResponse> {
  return apiRequest<DSPProgramChecksumResponse>('/checksum')
}

export async function getDSPProgramInfo(): Promise<DSPProgramInfo> {
  return apiRequest<DSPProgramInfo>('/program-info')
}

// Filter Store API
export async function getStoredFilters(params?: {
  checksum?: string
  current?: boolean
}): Promise<FilterStoreResponse> {
  const queryParams = new URLSearchParams()

  if (params?.checksum) {
    queryParams.append('checksum', params.checksum)
  }

  if (params?.current) {
    queryParams.append('current', 'true')
  }

  const query = queryParams.toString()
  const endpoint = query ? `/filters?${query}` : '/filters'

  return apiRequest<FilterStoreResponse>(endpoint)
}

export async function storeFilters(request: FilterStoreRequest): Promise<FilterStoreDeleteResponse> {
  return apiRequest<FilterStoreDeleteResponse>('/filters', {
    method: 'POST',
    body: JSON.stringify(request)
  })
}

export async function deleteStoredFilters(params: {
  checksum?: string
  address?: string
  all?: boolean
}): Promise<FilterStoreDeleteResponse> {
  const queryParams = new URLSearchParams()

  if (params.checksum) {
    queryParams.append('checksum', params.checksum)
  }

  if (params.address) {
    queryParams.append('address', params.address)
  }

  if (params.all) {
    queryParams.append('all', 'true')
  }

  const query = queryParams.toString()
  const endpoint = `/filters?${query}`

  return apiRequest<FilterStoreDeleteResponse>(endpoint, {
    method: 'DELETE'
  })
}

// Filter Bypass API
export async function setFilterBypassState(request: FilterBypassSetRequest): Promise<FilterBypassSetResponse> {
  return apiRequest<FilterBypassSetResponse>('/filters/bypass', {
    method: 'POST',
    body: JSON.stringify(request)
  })
}

// Convenience function for bypassing entire filter banks
// This is more efficient than bypassing individual filters as it operates on the whole bank at once
export async function setFilterBankBypassState(
  bankAddress: string,
  bypassed: boolean,
  checksum?: string
): Promise<FilterBypassSetResponse> {
  return setFilterBypassState({
    address: bankAddress,
    bank: true,
    bypassed,
    checksum
  })
}

// Convenience function for bypassing individual filters within a filter bank
export async function setIndividualFilterBypassState(
  bankAddress: string,
  filterOffset: number,
  bypassed: boolean,
  checksum?: string
): Promise<FilterBypassSetResponse> {
  return setFilterBypassState({
    address: bankAddress,
    offset: filterOffset,
    bypassed,
    checksum
  })
}

// Channel Settings API — convenience wrappers around readMemory/writeMemory
// for per-channel delay, level, invert, and channel-select registers

export async function readChannelDelay(address: number): Promise<number> {
  const res = await readMemory(String(address), undefined, 'int')
  return Number(res.values[0])
}

export async function writeChannelDelay(address: number, samples: number): Promise<void> {
  await writeMemory({ address: String(address), value: Math.round(samples) })
}

export async function readChannelLevel(address: number): Promise<number> {
  const res = await readMemory(String(address), undefined, 'float')
  return Number(res.values[0])
}

export async function writeChannelLevel(address: number, linearGain: number): Promise<void> {
  // The DSP toolkit interprets integer JSON values (e.g. 1) as raw memory words,
  // not floats. Nudge exact integers so JSON serializes with a decimal (e.g. 1.0000001).
  const value = Number.isInteger(linearGain) ? linearGain + 1e-7 : linearGain
  await writeMemory({ address: String(address), value })
}

export async function readChannelInvert(address: number): Promise<boolean> {
  const res = await readMemory(String(address), undefined, 'int')
  return Number(res.values[0]) !== 0
}

export async function writeChannelInvert(address: number, inverted: boolean): Promise<void> {
  await writeMemory({ address: String(address), value: inverted ? 1 : 0 })
}

export async function readChannelSelect(address: number): Promise<number> {
  const res = await readMemory(String(address), undefined, 'int')
  return Number(res.values[0])
}

export async function writeChannelSelect(address: number, mode: number): Promise<void> {
  await writeMemory({ address: String(address), value: mode })
}

// Speaker Presets API — a preset describes one loudspeaker as four DSP
// channels and is applied server-side as a unit.

export interface SpeakerPresetSummary {
  id: string
  name: string
  description?: string | null
  requiredProfile: string
  sampleRate: number
  readOnly: boolean
  filterCounts: Record<string, number>
  compatible: boolean
  incompatibleReason: string | null
}

export interface SpeakerPresetChannel {
  role: string
  level: number
  delayMs: number
  invert: boolean
  enabled: boolean
  filters: FilterCoefficients[]
}

export interface SpeakerPreset extends SpeakerPresetSummary {
  schemaVersion: number
  minProfileVersion: number
  channels: Record<string, SpeakerPresetChannel>
}

export interface SpeakerPresetListResponse {
  presets: SpeakerPresetSummary[]
  current: string | null
}

export interface SpeakerPresetApplyResponse {
  status: 'success' | 'partial'
  preset: string
  banksWritten: number
  filtersWritten: number
  registersWritten: number
}

/**
 * Answer to DELETE /presets/current. `cleared` is the id of the preset that
 * was applied, or null when there was nothing to clear.
 */
export interface SpeakerPresetClearResponse {
  status: 'success'
  cleared: string | null
  // Only sent when something was actually cleared: with no preset applied
  // the server returns early, before it writes any bank. Optional so the
  // type says that, rather than promising a number that isn't there.
  banksCleared?: number
  filtersCleared?: number
}

export async function listSpeakerPresets(): Promise<SpeakerPresetListResponse> {
  return apiRequest<SpeakerPresetListResponse>('/presets')
}

export async function getSpeakerPreset(id: string): Promise<SpeakerPreset> {
  return apiRequest<SpeakerPreset>(`/presets/${encodeURIComponent(id)}`)
}

export async function applySpeakerPreset(
  id: string
): Promise<SpeakerPresetApplyResponse> {
  return apiRequest<SpeakerPresetApplyResponse>(
    `/presets/${encodeURIComponent(id)}/apply`,
    { method: 'POST' }
  )
}

/**
 * Return all four channels to no filters and forget the recorded selection.
 *
 * The server writes transparent biquads to every bank, clears their stored
 * filters and bypass state, and deliberately leaves the per-channel
 * role/level/delay/polarity registers alone — those are not filters.
 */
export async function clearSpeakerPreset(): Promise<SpeakerPresetClearResponse> {
  return apiRequest<SpeakerPresetClearResponse>('/presets/current', {
    method: 'DELETE'
  })
}

// LG Sound Sync API
export interface LgSoundSyncStatus {
  enabled: boolean
  supported: boolean
}

export async function getLgSoundSync(): Promise<LgSoundSyncStatus> {
  return apiRequest<LgSoundSyncStatus>('/lgsoundsync')
}

export async function setLgSoundSync(enabled: boolean): Promise<LgSoundSyncStatus> {
  // The write can stop at the password prompt, which takes longer than apiRequest waits
  return longApiRequest<LgSoundSyncStatus>('/lgsoundsync', {
    method: 'POST',
    body: JSON.stringify({ enabled })
  })
}

// DSP Toolkit Status Check
export type DSPToolkitStatus = 'yes' | 'no' | 'backend_error'

export async function check_dsp_toolkit(): Promise<DSPToolkitStatus> {
  try {
    const result = await getDetectedDSP()
    return result.status === 'detected' ? 'yes' : 'no'
  } catch (error) {
    // Check if it's a backend communication error
    if (error instanceof Error) {
      if (error.message.includes('HiFiBerry DSP software not available') ||
          error.message.includes('Request timeout') ||
          error.message.includes('fetch') ||
          error.message.includes('HTTP 5')) {
        return 'backend_error'
      }
    }
    return 'backend_error'
  }
}

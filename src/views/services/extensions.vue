<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import PageContent from '@/components/PageContent.vue'
import ConfirmationDialog from '@/components/ConfirmationDialog.vue'
import ExtensionCard from '@/components/ExtensionCard.vue'
import StatusBlock from '@/components/StatusBlock.vue'
import { useInstallJob } from '@/composables/useInstallJob'
import { useToastStore } from '@/stores/toast'
import {
  installExtension,
  listExtensions,
  needsRestart,
  refreshExtensions,
  uninstallExtension,
  type Extension,
  type ExtensionCategory,
  type JobPhase,
} from '@/api/extensions'
import { sortByUpgradeFirst } from '@/utils/extension-order'

const route = useRoute()
const toast = useToastStore()

const extensions = ref<Extension[]>([])
const loading = ref(false)
const loadError = ref<string | null>(null)
const search = ref('')
const category = ref<ExtensionCategory | 'all'>('all')

const dialogOpen = ref(false)
const dialogExtension = ref<Extension | null>(null)
const showLog = ref(false)
/** An operation waiting for the user to agree to the restarts. */
const pendingRestart = ref<{ pkg: string; run: typeof installExtension } | null>(null)
const restarts = ref(false)

const job = useInstallJob()

const categories: Array<{ value: ExtensionCategory | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'player', label: 'Players' },
  { value: 'dsp', label: 'DSP' },
  { value: 'tool', label: 'Tools' },
]

const filtered = computed(() => {
  const term = search.value.trim().toLowerCase()
  const matches = extensions.value.filter((extension) => {
    if (category.value !== 'all' && extension.category !== category.value) return false
    if (!term) return true
    return (
      extension.name.toLowerCase().includes(term) ||
      extension.summary.toLowerCase().includes(term) ||
      extension.package.toLowerCase().includes(term)
    )
  })
  return sortByUpgradeFirst(matches)
})

// The API's phase is a lowercase machine enum ("downloading"). Rendered raw
// it put a bare token in front of the user as the dialog's only status line.
const PHASE_LABELS: Record<JobPhase, string> = {
  queued: 'Queued',
  restarting: 'Restarting the device',
  downloading: 'Downloading',
  installing: 'Installing',
  configuring: 'Configuring',
  done: 'Done',
  failed: 'Failed',
}

const phaseLabel = computed(() => {
  const phase = job.phase.value
  if (!phase) return 'Starting'
  const label = PHASE_LABELS[phase] ?? phase
  return job.isRunning.value ? `${label}\u2026` : label
})

const busyPackage = computed(() =>
  job.isRunning.value ? (job.job.value?.package ?? null) : null,
)

async function load() {
  loading.value = true
  loadError.value = null
  try {
    const response = await listExtensions()
    extensions.value = response.data.extensions
  } catch (e) {
    loadError.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
}

async function onRefresh() {
  try {
    const response = await refreshExtensions()
    job.track(response.data.job.id)
  } catch (e) {
    toast.showErrorToast(e instanceof Error ? e.message : String(e))
  }
}

async function start(pkg: string, run: typeof installExtension, allowRestart = false) {
  dialogExtension.value = extensions.value.find((e) => e.package === pkg) ?? null
  dialogOpen.value = true
  showLog.value = false
  restarts.value = allowRestart
  job.reset()
  try {
    const response = await run(pkg, allowRestart)
    job.track(response.data.job.id, allowRestart)
  } catch (e) {
    dialogOpen.value = false
    if (needsRestart(e)) {
      pendingRestart.value = { pkg, run }
      return
    }
    toast.showErrorToast(e instanceof Error ? e.message : String(e))
  }
}

const onInstall = (pkg: string) => start(pkg, installExtension)
const onUninstall = (pkg: string) => start(pkg, uninstallExtension)

function onConfirmRestart() {
  const pending = pendingRestart.value
  pendingRestart.value = null
  if (pending) void start(pending.pkg, pending.run, true)
}

function closeDialog() {
  dialogOpen.value = false
  dialogExtension.value = null
}

// Refresh the catalog whenever a job reaches a terminal state, so the card
// reflects reality. Failure matters as much as success here: when a job is
// abandoned because config-server restarted mid-install, the package has
// usually installed fine, and only a reload will show that.
watch(
  () => job.isDone.value || job.isFailed.value,
  (finished) => {
    if (finished) void load()
  },
)

onMounted(async () => {
  await load()
  const requested = route.query.install
  if (typeof requested === 'string' && requested) {
    const match = extensions.value.find((e) => e.package === requested)
    if (match && match.state !== 'installed') void onInstall(requested)
  }
})
</script>

<template>
  <PageContent title="Extensions" :backrouterLink="{ name: 'services' }">
    <div class="extensions-header">
      <p>Browse and install optional software packages for players, DSP and system tools.</p>
    </div>

    <div class="extensions-toolbar">
      <input v-model="search" type="search" placeholder="Search extensions" class="extensions-search" />
      <select v-model="category" class="extensions-category">
        <option v-for="entry in categories" :key="entry.value" :value="entry.value">
          {{ entry.label }}
        </option>
      </select>
      <button
        type="button"
        class="btn btn-secondary btn-sm extensions-refresh-btn"
        :disabled="job.isRunning.value"
        @click="onRefresh"
      >
        Refresh
      </button>
      <router-link
        :to="{ name: 'extension-sources' }"
        class="btn btn-ghost btn-sm extensions-sources-link"
      >
        Sources
      </router-link>
    </div>

    <p v-if="loading">Loading extensions&hellip;</p>
    <StatusBlock v-else-if="loadError" variant="error" class="extensions-error">{{ loadError }}</StatusBlock>
    <p v-else-if="!extensions.length">
      No extensions found. Add a source to see extensions here.
    </p>
    <p v-else-if="!filtered.length">No extensions match this filter.</p>

    <div v-else class="extensions-list">
      <ExtensionCard
        v-for="extension in filtered"
        :key="extension.package"
        :extension="extension"
        :busy="busyPackage === extension.package"
        @install="onInstall"
        @uninstall="onUninstall"
      />
    </div>

    <div v-if="dialogOpen" class="extensions-dialog-overlay">
      <div class="extensions-dialog">
        <h3 class="extensions-dialog-title">{{ dialogExtension?.name ?? 'Working' }}</h3>

        <div class="extensions-status">
          <span class="extensions-phase">{{ phaseLabel }}</span>
          <span v-if="job.isRunning.value" class="extensions-percent">{{ job.percent.value }}%</span>
        </div>
        <progress :value="job.percent.value" max="100" class="extensions-progress" />

        <StatusBlock v-if="job.isFailed.value" variant="error" class="extensions-error">
          Failed: {{ job.error.value }}
        </StatusBlock>

        <p v-if="restarts && job.isRunning.value" class="extensions-note" data-test="restart-note">
          The device restarts twice for this, at the start and at the end. Keep it powered on.
          This page continues by itself.
        </p>
        <p v-else-if="restarts && (job.isDone.value || job.isFailed.value)" class="extensions-note">
          The device restarts once more now and is back in about a minute.
        </p>
        <p v-else-if="job.isDone.value && job.rebootRequired.value" class="extensions-note">
          This change needs a reboot to take effect.
        </p>

        <pre v-if="showLog" class="extensions-log">{{ job.log.value.join('\n') }}</pre>

        <div class="extensions-dialog-actions">
          <button type="button" class="btn btn-ghost btn-sm" @click="showLog = !showLog">
            {{ showLog ? 'Hide' : 'Show' }} details
          </button>
          <button
            type="button"
            class="btn btn-primary btn-sm extensions-dialog-close"
            :disabled="job.isRunning.value"
            @click="closeDialog"
          >
            Close
          </button>
        </div>
      </div>
    </div>

    <ConfirmationDialog
      :is-open="pendingRestart !== null"
      title="Restart twice?"
      message="The RAM overlay is on, which keeps the system unchanged. For this change the device restarts without it, does the work, and restarts again.

Playback stops. It usually takes a few minutes. Keep the device powered on."
      confirm-button-text="Restart and continue"
      cancel-button-text="Cancel"
      icon="tabler/refresh"
      @close="pendingRestart = null"
      @confirm="onConfirmRestart"
    />
  </PageContent>
</template>

<style scoped lang="scss">
.extensions-header {
  margin-bottom: 32px;

  p {
    margin: 0;
    color: var(--color-body-secondary);
  }
}

.extensions-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  margin-bottom: 24px;
}

// input[type="search"] and select are stripped bare by _reset.scss
// (background: transparent, border: none), so without an explicit
// appearance here the search box renders as loose text rather than a
// field.
//
// --color-button-border, NOT --color-border: the two are different jobs and
// colors.scss says so -- one is the outline of a control, the other the
// separator between two surfaces. --color-border is #f5f5f5, which on this
// page's #fafafa body is about 1.02:1, and it is defined as `transparent` in
// dark, so the field had no visible outline in either theme.
// --color-button-border is the control outline, picked by measurement at
// 3.02:1 on #fafafa and 3.15:1 on #fff for WCAG 1.4.11, and it keeps a stroke
// in both themes precisely because a control has no other affordance.
//
// The fill is --background-card, not --background-body: the latter IS the
// page, so the field was the same colour as what it sat on. Card gives it the
// same figure/ground relation the cards have, and #333-on-#000 in dark rather
// than black on black. (.btn-secondary next to it already does both.)
.extensions-search,
.extensions-category {
  padding: 8px 12px;
  border: 1px solid var(--color-button-border);
  border-radius: 8px;
  background: var(--background-card);
  color: var(--color-body);
  font: inherit;
  font-size: 14px;
  outline: none;
  transition: border-color 0.2s;
  box-sizing: border-box;

  &:focus {
    border-color: var(--primary);
  }
}

.extensions-search {
  // Grow into free space, but stop well short of the full row: at flex: 1
  // with no cap the field swallowed the whole toolbar and stranded the
  // other three controls against the right edge.
  flex: 1 1 220px;
  max-width: 360px;
  min-width: 180px;
}

.extensions-category {
  // Native selects ignore the shared padding unless the arrow is re-added,
  // so keep the platform control and just size it consistently.
  min-width: 132px;
  cursor: pointer;
}

.extensions-sources-link {
  // Sources leaves this page; the filters act on it. Push it to the far
  // edge so the grouping reflects that rather than reading as a fourth
  // filter control.
  margin-left: auto;
  text-decoration: none;
  // btn-ghost's neutral body colour makes a right-aligned label read as
  // static text; keep the button metrics but the link's affordance.
  color: var(--primary);

  &:hover {
    color: var(--primary);
  }
}

.extensions-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

// Spacing only - StatusBlock carries the tint, the border and the icon. Two
// consumers: the page-level load error, which sits on --background-body, and
// the install dialog's failure line, which sits on --background-card.
.extensions-error {
  margin: 12px 0;
}

.extensions-dialog-overlay {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: rgba(0, 0, 0, 0.5);
  z-index: 1000;
}

.extensions-dialog {
  // --color-background is undefined, so the #fff fallback rendered in BOTH
  // themes while the dialog's text follows body's --color-body, which is
  // #fff in dark: white on white, 1.00:1 - the whole install/progress
  // dialog and its job log were unreadable. --background-card is defined,
  // theme-aware (#fff / #333) and equal to the old fallback in light, so
  // light is unchanged and dark becomes a legible #333 dialog.
  background-color: var(--background-card);
  border-radius: 8px;
  padding: 24px;
  min-width: 320px;
  max-width: 480px;
  // The dialog stacked bare elements with only their default margins, so the
  // two footer buttons -- both unstyled, both inline -- rendered flush
  // against each other and read as one run-on word, "Show detailsClose".
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.extensions-dialog-title {
  margin: 0;
}

// Default element margins would compound with the flex gap above.
.extensions-note {
  margin: 0;
  color: var(--color-body-secondary);
}

.extensions-status {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.extensions-phase {
  font-weight: 500;
}

.extensions-percent {
  color: var(--color-body-secondary);
  // Stop the readout jittering as the width of the digits changes.
  font-variant-numeric: tabular-nums;
}

.extensions-dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.extensions-progress {
  width: 100%;
  height: 6px;
  accent-color: var(--primary);
}

.extensions-log {
  max-height: 16rem;
  overflow: auto;
  font-family: monospace;
  font-size: 0.8em;
  background-color: var(--background-secondary);
  padding: 12px;
  border-radius: 6px;
}
</style>

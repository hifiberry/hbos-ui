<template>
  <aside class="sidebar">
    <div v-if="isPlayerControls" class="sidebar-controls">
      <SongControlInfo isOnSticky />
    </div>

    <div class="nav">
      <template v-for="route in routes" :key="route.name">
        <!-- existing nav code -->
        <div v-if="route.children && route.children.length" :class="['nav-item__parent']">
          <router-link :to="{ name: route.name }" :class="['nav-item']">
            <span class="nav-item__icon">
              <Icon :icon="route.icon" />
            </span>
            <span class="nav-item__title">{{ route.title }}</span>
            <span class="nav-item__arrow">
              <Icon icon="caret-down" />
            </span>
          </router-link>

          <div class="nav-item__dropdown">
            <router-link
              v-for="childrenRoute in route.children"
              :key="childrenRoute.name"
              :to="{ name: childrenRoute.name }"
              class="nav-item"
            >
              <span class="nav-item__icon">
                <Icon :icon="childrenRoute.icon" />
              </span>
              <span class="nav-item__title">{{ childrenRoute.title }}</span>
            </router-link>
          </div>
        </div>

        <router-link v-else :to="{ name: route.name }" :class="['nav-item']">
          <span class="nav-item__icon">
            <Icon :icon="route.icon" />
          </span>
          <span class="nav-item__title">{{ route.title }}</span>
        </router-link>
      </template>
    </div>

    <div v-if="settingsStore.getVuMeterEnabled && settingsStore.isVuMeterSupported" class="sidebar-vu-meter">
      <VuMeter />
    </div>

    <div class="sidebar-footer">
      <div class="sidebar-logo">
        <img :src="logoUrl" alt="Logo" />
      </div>
      <div class="sidebar-logo-small">
        <img :src="logoSmallUrl" alt="Logo" />
      </div>
    </div>

  </aside>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import Icon from '@/components/Icon.vue'
import SongControlInfo from '@/components/SongControlInfo.vue'
import VuMeter from '@/components/VuMeter.vue'
import { usePlayerStore } from '@/stores/player'
import { useSettingsStore } from '@/stores/settings'

const logoUrl = computed(() => `${import.meta.env.BASE_URL}images/logo.svg`)
const logoSmallUrl = computed(() => `${import.meta.env.BASE_URL}images/logo-small.svg`)

interface SidebarProps {
  isPlayerControls?: boolean
}
const { isPlayerControls = true } = defineProps<SidebarProps>()

const playerStore = usePlayerStore()
const settingsStore = useSettingsStore()
const { playerCapabilities } = storeToRefs(playerStore)

interface Route {
  name?: string
  title: string
  icon: string
  children?: Route[]
}

const routes = computed(() => {
  const baseRoutes: Route[] = [
    {
      name: 'now-playing',
      title: 'Now Playing',
      icon: 'tabler/player-play',
      children: [
        // Only include Queue if player supports it
        ...(playerCapabilities.value.hasQueue ? [{
          name: 'playlist',
          title: 'Queue',
          icon: 'tabler/playlist',
        }] : []),
      ],
    },
    {
      name: 'library',
      title: 'Music Library',
      icon: 'tabler/playlist',
      children: [
        {
          name: 'albums',
          title: 'Albums',
          icon: 'cd',
        },
        {
          name: 'artists',
          title: 'Artists',
          icon: 'tabler/users',
        },
        {
          name: 'radio',
          title: 'Radio',
          icon: 'radio-wave',
        },
        {
          name: 'podcasts',
          title: 'Podcasts',
          icon: 'tabler/podcast',
        },
      ],
    },
    {
      name: 'sound',
      title: 'Sound',
      icon: 'tabler/volume',
      children: [
        {
          name: 'general-sound',
          title: 'General',
          icon: 'tabler/adjustments',
        },
        {
          name: 'speaker-equalizer',
          title: 'Speaker Eq',
          icon: 'tabler/speaker',
        },
        {
          name: 'crossover-design',
          title: 'Crossover',
          icon: 'tabler/crossover',
        },
        {
          name: 'speaker-presets',
          title: 'Presets',
          icon: 'tabler/stack',
        },
        {
          name: 'room-acoustics',
          title: 'Room Eq',
          icon: 'tabler/armchair',
        },
      ],
    },
    {
      name: 'services',
      title: 'Settings',
      icon: 'gear',
      children: [
        {
          name: 'players',
          title: 'Players',
          icon: 'tabler/player-play',
        },
        {
          name: 'web-services',
          title: 'Web Services',
          icon: 'tabler/cloud',
        },
        {
          name: 'music-files',
          title: 'Music Files',
          icon: 'nas',
        },
        {
          name: 'dsp-backends',
          title: 'DSP Backends',
          icon: 'tabler/server',
        },
        {
          name: 'dsp-programs',
          title: 'DSP Programs',
          icon: 'tabler/download',
        },
        {
          name: 'system-info',
          title: 'System Info',
          icon: 'computer',
        },
        {
          name: 'display',
          title: 'Display',
          icon: 'tv',
        },
        {
          name: 'bluetooth-settings',
          title: 'Bluetooth',
          icon: 'tabler/bluetooth',
        },
        {
          name: 'system-tools',
          title: 'System Tools',
          icon: 'tool',
        },
        {
          name: 'extensions',
          title: 'Extensions',
          icon: 'puzzle',
        },
        {
          name: 'security',
          title: 'Security',
          icon: 'lock',
        },
      ],
    },
  ]

  return baseRoutes
})
</script>

<style scoped lang="scss">
.sidebar {
  width: 56px;
  height: 100%;
  background-color: var(--background-sidebar);
  border-right: 1px solid var(--color-sidebar-border);
  position: fixed;
  left: 0;
  bottom: 0;
  top: 0;
  padding: 80px 0 0;
  display: flex;
  flex-direction: column;
  transition: all 0.2s linear;
  z-index: 5;

  @include media-down(lg) {
    display: block;
    top: auto;
    background-color: var(--background-body);
    width: 100% !important;
    height: auto;
    padding: 20px 15px;
  }

  &:hover {
    width: 200px;

    .nav-item__arrow {
      opacity: 1;
    }
  }

  &:not(&:hover) {
    .nav-item {
      &.router-link-active {
        &+.nav-item__dropdown {
          padding: 0 0 0 12px;
          max-height: 0;
          overflow: hidden;
          opacity: 0;
          transition:
            max-height 0.2s linear,
            padding-top 0.2s linear,
            opacity 0.2s linear;
        }
      }
    }
  }

  &:not(:hover) .nav {
    scrollbar-width: none;
  }

  .nav {
    flex: 1;
    min-height: 0;
    padding: 20px 12px;
    overflow-y: auto;
    overflow-x: hidden;
    scrollbar-width: thin;
    scrollbar-color: var(--color-body-secondary) transparent;

    @include media-down(lg) {
      flex: none;
      padding: 0;
      overflow: visible;
      display: flex;
      align-items: center;
      justify-content: space-around;
      flex-wrap: nowrap;
    }

    &>* {
      &:not(:last-child) {
        margin-bottom: 32px;

        @include media-down(lg) {
          margin: 0;
        }
      }
    }

    .nav-item {
      @include media-down(lg) {
        display: flex;
        flex-direction: column;
      }

      &.router-link-active {
        color: $color-sidebar-item-active;
        background-color: $background-sidebar-item-active;

        @include media-down(lg) {
          background-color: transparent;
          color: $primary;
        }

        .nav-item__icon,
        .nav-item__arrow {
          svg {
            color: $color-sidebar-item-active;
          }
        }

        .nav-item__icon {
          @include media-down(lg) {
            background-color: $background-sidebar-item-active;
          }
        }

        .nav-item__title {
          font-weight: 600;
        }

        &+.nav-item__dropdown {
          // Must exceed the tallest submenu's content height, because the
          // sibling rule pairs this with overflow: hidden to animate the
          // expand. It is a magic number only because max-height cannot
          // transition to auto -- but an outgrown one silently TRUNCATES the
          // menu rather than scrolling it, with no visual hint that entries
          // exist below. That is exactly what happened at 400px: Settings
          // reached 11 children (~39px each + 12px padding = ~441px) and its
          // last two, Extensions and Security, simply vanished from the UI
          // while still being present in the DOM and routable by URL.
          // 1200px is ~30 entries; .nav above scrolls if a menu ever passes
          // the viewport, so overshooting costs nothing but a slightly
          // faster-than-0.2s perceived open.
          max-height: 1200px;
          padding-top: 12px;
          opacity: 1;

          @include media-down(lg) {
            display: none;
          }
        }

        .nav-item__arrow {
          transform: rotate(180deg);
          top: 6px;
        }
      }
    }

    &-item {
      border-radius: 5px;
      display: flex;
      align-items: center;
      overflow: hidden;
      cursor: pointer;
      gap: 2px;
      color: var(--color-sidebar);
      transition: all 0.2s linear;

      &:hover {
        color: $color-sidebar-hover;
        background-color: $background-sidebar-item-hover;

        @include media-down(lg) {
          color: var(--color-sidebar);
          background-color: transparent;
        }

        .nav-item__icon,
        .nav-item__arrow {
          svg {
            color: $color-sidebar-hover;

            @include media-down(lg) {
              color: var(--color-sidebar);
            }
          }
        }
      }

      &__icon {
        width: 32px;
        height: 32px;
        border-radius: 5px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex: none;
        transition: fill 3s linear;
      }

      &__parent {
        &>.nav {
          &-item {
            position: relative;

            .nav-item__arrow {
              position: absolute;
              top: 8px;
              right: 7px;
              transition: transform 0.2s linear;

              svg {
                width: 16px;
                height: 16px;
              }
            }
          }
        }
      }

      &__title {
        white-space: nowrap;
        flex: 1;
        padding-right: 5px;

        @include media-down(lg) {
          font-size: 10px;
          padding: 5px 0 0;
        }
      }

      &__dropdown {
        padding: 0 0 0 12px;
        max-height: 0;
        overflow: hidden;
        opacity: 0;
        transition:
          max-height 0.2s linear,
          padding-top 0.2s linear,
          opacity 0.2s linear;

        .nav-item {
          &:not(:last-child) {
            margin-bottom: 12px;
          }

          &.router-link-active {
            color: $color-sidebar-hover;
            background-color: $background-sidebar-item-hover;

            .nav-item__icon {
              svg {
                color: $color-sidebar-hover;
              }
            }
          }
        }
      }

      &__arrow {
        opacity: 0;

        @include media-down(lg) {
          display: none;
        }
      }
    }
  }

  &-controls {
    display: none;
    margin-bottom: 12px;

    &:deep(.app-audio-controls) {
      width: auto;
    }

    @include media-down(lg) {
      display: block;
    }
  }
}

.sidebar-vu-meter {
  position: absolute;
  bottom: 120px;
  left: 0;
  width: 56px;
  display: flex;
  justify-content: center;
  align-items: center;
  transition: opacity 0.2s linear;

  .sidebar:hover & {
    opacity: 0;
    pointer-events: none;
  }

  :deep(.vu-meter) {
    transform: rotate(-90deg);
    transform-origin: center center;
    width: 200px;
  }

  @include media-down(lg) {
    display: none !important;
  }
}

.sidebar-footer {
  position: relative;
  flex-shrink: 0;
  height: 72px;
  overflow: hidden;

  @include media-down(lg) {
    display: none;
  }
}

.sidebar-logo {
  position: absolute;
  bottom: 20px;
  left: 0;
  width: 100%;
  display: flex;
  justify-content: center;

  /* Hidden by default */
  opacity: 0;
  pointer-events: none;
  transform: translateY(5px);
  transition: opacity 0.2s linear, transform 0.2s linear;

  img {
    width: 120px; // expanded size
    height: auto;
  }

  /* ✔ Show only when sidebar is expanded */
  .sidebar:hover & {
    opacity: 1;
    transform: translateY(0);
    pointer-events: auto;
  }
}

.sidebar-logo-small {
  position: absolute;
  bottom: 20px;
  left: 0;
  width: 100%;
  display: flex;
  justify-content: center;

  opacity: 1;
  transform: translateY(0);
  pointer-events: auto;

  /* Hidden by default */
  transition: opacity 0.2s linear, transform 0.2s linear;

  img {
    width: 32px; // expanded size
  }

  .sidebar:hover & {
    opacity: 0;
    pointer-events: none;
    transform: translateY(5px);
  }
}
</style>

/// <reference types="vite/client" />

import type { ArcadeHostApi } from '@shared/types'

declare global {
  interface Window {
    arcadeHost: ArcadeHostApi
  }
}

export {}

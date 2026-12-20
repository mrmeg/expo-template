import type { ComponentType } from 'react'

import type { ImageFit } from '@mrmeg/web-ui/kit/Image'
import type { VideoControls, VideoFit } from '@mrmeg/web-ui/kit/Video'

import type { MediaFixture } from './mediaFixtures'

export type ImagePosition = 'center' | 'top' | 'bottom' | 'left' | 'right'
export type ImageSizing = 'ratio' | 'auto' | 'fill' | 'style'
export type RadiusKey = 'none' | 'sm' | 'md' | 'lg'
export type VideoControlsMode = VideoControls
export type AudioVariant = 'compact' | 'full'
export type WidthPreset = 'full' | 375 | 768 | 1280

export interface PlaygroundState {
  imageFit: ImageFit
  imagePosition: ImagePosition
  imageSizing: ImageSizing
  maxHeight: boolean
  radius: RadiusKey
  videoControls: VideoControlsMode
  videoFit: VideoFit
  autoplayMuted: boolean
  loop: boolean
  poster: boolean
  audioVariant: AudioVariant
  width: WidthPreset
}

export type Availability = 'checking' | 'available' | 'not-generated' | 'unreachable' | 'no-origin'
export type ProbeResult = 'available' | 'not-generated' | 'unreachable'
export type SectionId = 'image' | 'video' | 'audio' | 'viewer'

export interface LabEntry {
  fixture: MediaFixture
  availability: Availability
  uri: string | null
}

export interface SourceKindEntry {
  id: 'bundled' | 'public' | 'remote' | 'data-uri' | 'picked'
  label: string
  uri: string | null
}

export interface SectionRendererProps {
  section: SectionId
  entries: LabEntry[]
  unavailable: LabEntry[]
  allEntries: LabEntry[]
  filtered: Record<SectionId, LabEntry[]>
  playground: PlaygroundState
  sourceKinds: SourceKindEntry[]
}

export type SectionRenderer = ComponentType<SectionRendererProps>
export type { ImageFit, VideoFit }

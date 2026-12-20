import type { CSSProperties, ReactElement } from 'react'

import { CtaBannerBlock } from './CtaBannerBlock'
import { FaqSectionBlock } from './FaqSectionBlock'
import { FeatureGridBlock } from './FeatureGridBlock'
import { HeroBlock } from './HeroBlock'
import { SignInFormBlock } from './SignInFormBlock'
import { StatRowBlock } from './StatRowBlock'

export interface BlockStageProps {
  className?: string
  style?: CSSProperties
}

export const BLOCK_STAGES: Record<string, (props: BlockStageProps) => ReactElement> = {
  hero: props => <HeroBlock {...props} />,
  'feature-grid': props => <FeatureGridBlock {...props} />,
  'stat-row': props => <StatRowBlock {...props} />,
  'cta-banner': props => <CtaBannerBlock {...props} />,
  'faq-section': props => <FaqSectionBlock {...props} />,
  'sign-in-form': props => <SignInFormBlock {...props} />,
}

export function renderBlockStage(id: string, props: BlockStageProps = {}): ReactElement | null {
  const stage = BLOCK_STAGES[id]
  return stage ? stage(props) : null
}

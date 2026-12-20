import type { CSSProperties } from 'react'

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger, cx, SectionHeader, Text } from '@mrmeg/web-ui'

import styles from './FaqSectionBlock.module.css'

export interface FaqSectionItem {
  question: string
  answer: string
}

export interface FaqSectionBlockProps {
  title?: string
  description?: string
  items?: FaqSectionItem[]
  className?: string
  style?: CSSProperties
}

const DEFAULT_ITEMS: FaqSectionItem[] = [
  {
    question: "What's the difference between a block and a template?",
    answer: 'A template is a full screen with routing and state. A block is one section of a screen. A template is mostly blocks in a column.',
  },
  {
    question: 'Can I use blocks outside the template app?',
    answer: 'Yes. Blocks are open code: copy the folder into your project. They only import from @mrmeg/expo-ui, which publishes to npm.',
  },
  {
    question: 'Do blocks work on web?',
    answer: 'Yes. Every block registers its themed styles at module scope so the server-rendered HTML ships fully styled.',
  },
]

export function FaqSectionBlock({
  title = 'Common questions',
  description,
  items = DEFAULT_ITEMS,
  className,
  style,
}: FaqSectionBlockProps) {
  return (
    <div className={cx(styles.container, className)} style={style}>
      <SectionHeader align="center" as="h3" title={title} description={description} className={styles.header} />

      <div className={styles.accordion}>
        <Accordion type="single" collapsible>
          {items.map((item, index) => (
            <AccordionItem key={item.question} value={String(index)}>
              <AccordionTrigger headingLevel="h4">{item.question}</AccordionTrigger>
              <AccordionContent>
                <Text className={styles.answer}>{item.answer}</Text>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </div>
  )
}

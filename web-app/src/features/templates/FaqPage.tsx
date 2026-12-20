import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Button,
  SectionHeader,
  Text,
} from '@mrmeg/web-ui'

import styles from './FaqPage.module.css'

const ITEMS = [
  {
    question: 'Is there a free plan?',
    answer: 'Yes. The free plan covers up to 3 projects with core features included, and needs no credit card.',
  },
  {
    question: 'Can I cancel anytime?',
    answer: 'You can cancel or downgrade your plan at any time from account settings. Changes take effect at the end of your current billing period.',
  },
  {
    question: 'Do you offer a discount for annual billing?',
    answer: 'Yes. Switching to annual billing saves 20% compared to paying monthly, applied automatically at checkout.',
  },
  {
    question: 'What platforms are supported?',
    answer: 'The app runs on iOS, Android, and web from a single codebase, sharing the same components and business logic.',
  },
  {
    question: 'How do I migrate an existing project?',
    answer: 'Follow the migration guide in the docs. It walks through a tiered assessment and a recommended order for adopting each piece.',
  },
  {
    question: 'Where can I get support?',
    answer: 'Use the contact button below, or reach out through the community channels linked in the docs footer.',
  },
]

export function FaqPage() {
  return (
    <div className={styles.screen} data-testid="faq-screen">
      <SectionHeader
        as="h1"
        title="Frequently asked questions"
        description="Everything you need to know before you get started."
        className={styles.header}
      />

      <div className={styles.accordion}>
        <Accordion type="single" collapsible>
          {ITEMS.map((item, index) => (
            <AccordionItem key={item.question} value={String(index)}>
              <AccordionTrigger>
                <Text as="span" semantic="body" className={styles.question}>
                  {item.question}
                </Text>
              </AccordionTrigger>
              <AccordionContent>
                <Text semantic="body" className={styles.answer}>
                  {item.answer}
                </Text>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>

      <div className={styles.footer}>
        <SectionHeader
          align="center"
          title="Still need help?"
          description="Send us your question and we'll reply by email."
        />
        <Button
          preset="outline"
          onClick={() => window.alert('Contact support')}
          className={styles.footerButton}
        >
          Contact support
        </Button>
      </div>
    </div>
  )
}

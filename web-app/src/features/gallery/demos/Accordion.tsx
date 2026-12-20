import { Text } from '@mrmeg/web-ui'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@mrmeg/web-ui/kit/Accordion'

import { Example } from '../Example'

export default function AccordionDemo() {
  return (
    <>
      <Example title="One open at a time" description="type=&quot;single&quot; with collapsible: opening one closes the others, and the open one closes again." layout="column">
        <Accordion type="single" collapsible defaultValue="billing">
          <AccordionItem value="billing">
            <AccordionTrigger>How does billing work?</AccordionTrigger>
            <AccordionContent>
              <Text tone="dim">Monthly or yearly. You can change the plan from settings at any time.</Text>
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="cancel">
            <AccordionTrigger>Can I cancel anytime?</AccordionTrigger>
            <AccordionContent>
              <Text tone="dim">Yes, from settings. The plan runs to the end of the period you paid for.</Text>
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="invoices">
            <AccordionTrigger>Where do I find invoices?</AccordionTrigger>
            <AccordionContent>
              <Text tone="dim">Under Billing, one for each payment, ready to download.</Text>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </Example>

      <Example title="Several open" description="type=&quot;multiple&quot; keeps each item's own state." layout="column">
        <Accordion type="multiple" defaultValue={['shipping']}>
          <AccordionItem value="shipping">
            <AccordionTrigger>Shipping</AccordionTrigger>
            <AccordionContent>
              <Text tone="dim">Orders leave the warehouse on the next working day.</Text>
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="returns">
            <AccordionTrigger>Returns</AccordionTrigger>
            <AccordionContent>
              <Text tone="dim">Send an item back within the return window shown on its order.</Text>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </Example>

      <Example title="Disabled" description="A disabled item keeps its place and does not open." layout="column">
        <Accordion type="single" collapsible>
          <AccordionItem value="profile">
            <AccordionTrigger>Profile</AccordionTrigger>
            <AccordionContent>
              <Text tone="dim">Your name and photo.</Text>
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="team" disabled>
            <AccordionTrigger>Team settings</AccordionTrigger>
            <AccordionContent>
              <Text tone="dim">Only owners can change these.</Text>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </Example>
    </>
  )
}

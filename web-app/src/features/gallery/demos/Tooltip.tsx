import { Button, IconButton, notify } from '@mrmeg/web-ui'
import { Tooltip, type TooltipVariant } from '@mrmeg/web-ui/kit/Tooltip'

import { Example } from '../Example'

const VARIANTS: readonly TooltipVariant[] = ['default', 'dark', 'light']
const SIDES = ['top', 'right', 'bottom', 'left'] as const

function capitalized(value: string): string {
  return value[0]!.toUpperCase() + value.slice(1)
}

export default function TooltipDemo() {
  return (
    <>
      <Example
        title="On a button"
        description="Hover or focus the button. The tooltip adds to its name and never replaces it."
      >
        <Tooltip>
          <Tooltip.Trigger asChild>
            <Button preset="outline" onClick={() => notify.success('Sample link copied')}>Copy link</Button>
          </Tooltip.Trigger>
          <Tooltip.Content>Anyone with the link can view</Tooltip.Content>
        </Tooltip>
      </Example>
      <Example
        title="On an icon button"
        description="The icon button keeps its own name. A touch screen shows no tooltip, so it holds nothing the user needs."
      >
        <Tooltip>
          <Tooltip.Trigger asChild>
            {/* Without `title`, the browser draws no second tooltip of its own. */}
            <IconButton icon="refresh-cw" label="Sync now" title={undefined} onClick={() => notify.info('Sample sync started')} />
          </Tooltip.Trigger>
          <Tooltip.Content side="bottom">Syncs every 15 minutes on its own</Tooltip.Content>
        </Tooltip>
      </Example>
      <Example title="Variants" description="dark and light keep their look in either color scheme.">
        {VARIANTS.map(variant => (
          <Tooltip key={variant}>
            <Tooltip.Trigger asChild>
              <Button preset="outline" size="sm">{capitalized(variant)}</Button>
            </Tooltip.Trigger>
            <Tooltip.Content variant={variant}>The {variant} variant</Tooltip.Content>
          </Tooltip>
        ))}
      </Example>
      <Example title="Sides" description="Moving from one trigger to the next shows the next at once.">
        {SIDES.map(side => (
          <Tooltip key={side}>
            <Tooltip.Trigger asChild>
              <Button preset="outline" size="sm">{capitalized(side)}</Button>
            </Tooltip.Trigger>
            <Tooltip.Content side={side}>Shows to the {side}</Tooltip.Content>
          </Tooltip>
        ))}
      </Example>
      <Example title="No delay" description="delayDuration={0} for a toolbar where the hint is the point.">
        <Tooltip delayDuration={0}>
          <Tooltip.Trigger asChild>
            <Button preset="ghost" size="sm">Shortcuts</Button>
          </Tooltip.Trigger>
          <Tooltip.Content>Opens the sample shortcut list</Tooltip.Content>
        </Tooltip>
      </Example>
    </>
  )
}

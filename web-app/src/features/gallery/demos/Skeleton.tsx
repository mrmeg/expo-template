import { useState } from 'react'

import { Button, Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle, Skeleton, Text } from '@mrmeg/web-ui'
import { Avatar } from '@mrmeg/web-ui/kit/Avatar'

import { Example } from '../Example'

const LINE = { height: '1lh', display: 'flex', alignItems: 'center' } as const

/** Rows that load: the skeleton has the rows' shape, so nothing moves when they arrive. */
function LoadingRows() {
  const [loaded, setLoaded] = useState(false)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)', alignItems: 'stretch' }}>
      <ItemGroup aria-busy={!loaded}>
        {['Sample user', 'Guest'].map(name => (
          <Item key={name}>
            <ItemMedia>{loaded ? <Avatar name={name} /> : <Skeleton width={40} height={40} radius="full" />}</ItemMedia>
            <ItemContent>
              {loaded
                ? (
                    <>
                      <ItemTitle>{name}</ItemTitle>
                      <ItemDescription>{`${name.toLowerCase().replace(' ', '.')}@example.com`}</ItemDescription>
                    </>
                  )
                : (
                    <>
                      {/* Each bar sits in a line box of the text it stands for (ItemTitle's role, then ItemDescription's), so the row keeps its height. */}
                      <Text as="div" semantic="label" weight="regular" size="body" style={LINE}>
                        <Skeleton width="40%" height="0.9em" />
                      </Text>
                      <Text as="div" semantic="caption" size="base" style={LINE}>
                        <Skeleton width="60%" height="0.9em" />
                      </Text>
                    </>
                  )}
            </ItemContent>
          </Item>
        ))}
      </ItemGroup>
      <Button preset="outline" size="sm" style={{ alignSelf: 'flex-start' }} onClick={() => setLoaded(current => !current)}>
        {loaded ? 'Show loading' : 'Show loaded'}
      </Button>
    </div>
  )
}

export default function SkeletonDemo() {
  return (
    <>
      <Example title="Radii" description="xs, sm (the default), lg and full: the radius of what it stands for.">
        <Skeleton width={64} height={40} radius="xs" />
        <Skeleton width={64} height={40} radius="sm" />
        <Skeleton width={64} height={40} radius="lg" />
        <Skeleton width={40} height={40} radius="full" />
      </Example>

      <Example title="Lines of text" description="One per line, the last one shorter, each the height of the line it stands for." layout="column">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)', maxWidth: 420 }}>
          <Skeleton height={16} />
          <Skeleton height={16} />
          <Skeleton height={16} width="70%" />
        </div>
      </Example>

      <Example title="A tile" description="The shape of a card that is loading." layout="column">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-smd)', maxWidth: 320 }}>
          <Skeleton height={160} radius="lg" />
          <Skeleton height={18} width="60%" />
          <Skeleton height={14} width="40%" />
        </div>
      </Example>

      <Example title="In the shape of the content" description="Sample rows. Swap between the two states: nothing shifts." layout="column">
        <LoadingRows />
      </Example>
    </>
  )
}

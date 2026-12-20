/**
 * `/looks`: style references for the base design system (`client/showcase/LooksScreen.tsx`).
 *
 * Each tile shows the look's own palette (light and dark) and opens its detail
 * page, where the look applies across the whole app. The Tools group below
 * links the ported styling labs.
 */
import { Link } from '@tanstack/react-router'

import { LOOK_TOOLS } from '@/client/showcase/filters'
import { DEMO_LOOKS } from '@/client/showcase/looks'
import { refinedLook } from '@mrmeg/expo-ui/state'

import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Icon,
  Item,
  ItemActions,
  ItemChevron,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  StackHeader,
  Text,
} from '@mrmeg/web-ui'
import type { IconName } from '@mrmeg/web-ui'

import styles from './LooksPage.module.css'
import { LookSwatchStrip } from './LookSwatches'

/** Tools ported to web-app so every row in the Tools group lands on a real page. */
const PORTED_TOOL_ROUTES: Readonly<
  Record<string, '/looks/themed-showcase' | '/looks/surface-lab' | '/looks/material-lab'>
> = {
  'themed-showcase': '/looks/themed-showcase',
  'surface-lab': '/looks/surface-lab',
  'material-lab': '/looks/material-lab',
}

export function LooksPage() {
  const tools = LOOK_TOOLS.filter(tool => tool.id in PORTED_TOOL_ROUTES)

  return (
    <div className={styles.screen} data-testid="looks-gallery">
      <StackHeader title="Looks" backTo="/" className={styles.mobileHeader} />

      <div className={styles.scrollContent}>
        <div className={styles.column}>
          <Text size="base" tone="dim">
            Style references for the base design system. Refined is the default. Open one to
            preview it across the app, or use the tools to test your own palette.
          </Text>

          <div className={styles.grid} data-testid="looks-grid">
            {DEMO_LOOKS.map(({ look }) => (
              <Link
                key={look.id}
                to="/looks/$id"
                params={{ id: look.id }}
                className={styles.tileLink}
                aria-label={`${look.name}, ${look.description ?? ''}`}
                data-testid={`look-${look.id}`}
              >
                <Card className={styles.tileCard}>
                  <CardHeader>
                    <div className={styles.nameRow}>
                      <CardTitle>{look.name}</CardTitle>
                      {look.id === refinedLook.id && <Badge variant="secondary">Default</Badge>}
                    </div>
                    {look.description !== undefined && look.description !== '' && (
                      <CardDescription>{look.description}</CardDescription>
                    )}
                  </CardHeader>
                  <CardContent className={styles.swatches}>
                    <LookSwatchStrip look={look} scheme="light" />
                    <LookSwatchStrip look={look} scheme="dark" />
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>

          <ItemGroup title="Tools" data-testid="looks-tools">
            {tools.map((tool) => {
              const to = PORTED_TOOL_ROUTES[tool.id]
              if (to === undefined) return null
              return (
                <Item key={tool.id} asChild data-testid={`looks-tool-${tool.id}`}>
                  <Link to={to} aria-label={`${tool.label}, ${tool.description}`}>
                    <ItemMedia>
                      <Icon name={tool.icon as IconName} size={20} />
                    </ItemMedia>
                    <ItemContent>
                      <ItemTitle>{tool.label}</ItemTitle>
                      <ItemDescription>{tool.description}</ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <ItemChevron />
                    </ItemActions>
                  </Link>
                </Item>
              )
            })}
          </ItemGroup>
        </div>
      </div>
    </div>
  )
}

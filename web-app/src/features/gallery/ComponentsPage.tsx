/** `/components`: the catalog, grouped by category. Each row opens the component's page. */
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { Item, ItemActions, ItemChevron, ItemContent, ItemDescription, ItemGroup, ItemTitle, Page, PageHeader, Text } from '~/kit'

import { CATEGORIES, GALLERY } from './components'

export function ComponentsPage() {
  const { t } = useTranslation()
  return (
    <Page>
      <PageHeader title={t('web.gallery.title')} description={t('web.gallery.description')} />
      {CATEGORIES.map((category) => {
        const components = GALLERY.filter(component => component.category === category)
        if (components.length === 0) return null
        return (
          <ItemGroup key={category} title={t(`web.gallery.categories.${category}`)}>
            {components.map(component => (
              <Item key={component.id} asChild>
                <Link to="/components/$id" params={{ id: component.id }}>
                  <ItemContent>
                    <ItemTitle>{component.name}</ItemTitle>
                    {component.purpose !== undefined && <ItemDescription>{component.purpose.useFor}</ItemDescription>}
                  </ItemContent>
                  <ItemActions>
                    {component.Demo === undefined && (
                      <Text as="span" semantic="caption">
                        {t('web.gallery.notBuilt')}
                      </Text>
                    )}
                    <ItemChevron />
                  </ItemActions>
                </Link>
              </Item>
            ))}
          </ItemGroup>
        )
      })}
    </Page>
  )
}

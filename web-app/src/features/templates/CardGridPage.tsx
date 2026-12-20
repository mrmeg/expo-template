import { useMemo, useState } from 'react'

import { Card, EmptyState, Icon, Text, ToggleGroup, ToggleGroupItem } from '@mrmeg/web-ui'

import styles from './CardGridPage.module.css'

interface Product {
  id: string
  title: string
  price: string
  category: string
}

const ALL_PRODUCTS: Product[] = [
  { id: '1', title: 'Wireless Headphones', price: '$79.99', category: 'electronics' },
  { id: '2', title: 'Cotton T-Shirt', price: '$24.99', category: 'clothing' },
  { id: '3', title: 'Ceramic Vase', price: '$34.99', category: 'home' },
  { id: '4', title: 'Bluetooth Speaker', price: '$49.99', category: 'electronics' },
  { id: '5', title: 'Linen Pants', price: '$59.99', category: 'clothing' },
  { id: '6', title: 'Desk Lamp', price: '$42.99', category: 'home' },
  { id: '7', title: 'USB-C Hub', price: '$29.99', category: 'electronics' },
  { id: '8', title: 'Wool Sweater', price: '$89.99', category: 'clothing' },
]

const CATEGORIES = [
  { key: 'all', label: 'All' },
  { key: 'electronics', label: 'Electronics' },
  { key: 'clothing', label: 'Clothing' },
  { key: 'home', label: 'Home' },
]

export function CardGridPage() {
  const [selectedCategory, setSelectedCategory] = useState('all')

  const filteredProducts = useMemo(
    () => (selectedCategory === 'all' ? ALL_PRODUCTS : ALL_PRODUCTS.filter(p => p.category === selectedCategory)),
    [selectedCategory],
  )

  return (
    <div className={styles.screen} data-testid="card-grid-screen">
      <div className={styles.categories}>
        <ToggleGroup
          type="single"
          variant="chip"
          size="lg"
          value={selectedCategory}
          onValueChange={(next) => {
            if (next) setSelectedCategory(next)
          }}
          aria-label="Categories"
        >
          {CATEGORIES.map(cat => (
            <ToggleGroupItem key={cat.key} value={cat.key}>
              {cat.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      {filteredProducts.length === 0 ? (
        <EmptyState
          icon="package"
          title="No products"
          description="No products found in this category."
        />
      ) : (
        <div className={styles.grid} data-testid="card-grid-list">
          {filteredProducts.map(item => (
            <Card key={item.id} className={styles.card}>
              <div className={styles.cardImage}>
                <Icon name="package" size={28} />
              </div>
              <div className={styles.cardBody}>
                <Text as="span" size="base" className={styles.cardTitle}>
                  {item.title}
                </Text>
                <Text as="span" size="body" weight="bold">
                  {item.price}
                </Text>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

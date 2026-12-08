import { useState } from 'react'
import { Minus, Plus, Search } from 'lucide-react'
import { adjustStock, toggleAvailability } from '../../store/actions.ts'
import type { Product, ProductCategory } from '../../types/service.ts'
import { categoryLabels, money } from './format.ts'

type Props = {
  products: Product[]
  canOrder: boolean
  onAdd: (productId: string) => void
}

export function Catalog({ products, canOrder, onAdd }: Props) {
  const [mode, setMode] = useState<'menu' | 'stock'>('menu')
  const [category, setCategory] = useState<'all' | ProductCategory>('all')
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()
  const visible = products.filter((product) => (category === 'all' || product.category === category) && product.name.toLowerCase().includes(needle))

  return <aside className="catalog-panel">
    <div className="catalog-heading">
      <div className="seg">
        <button className={mode === 'menu' ? 'active' : ''} onClick={() => setMode('menu')}>Carta</button>
        <button className={mode === 'stock' ? 'active' : ''} onClick={() => setMode('stock')}>Stock</button>
      </div>
      <label className="catalog-search"><Search size={16} /><input value={query} placeholder="Buscar" aria-label="Buscar producto" onChange={(event) => setQuery(event.target.value)} /></label>
    </div>
    <div className="category-strip">
      <button className={category === 'all' ? 'active' : ''} onClick={() => setCategory('all')}>Todos</button>
      {(Object.keys(categoryLabels) as ProductCategory[]).map((id) => <button key={id} className={`cat-${id} ${category === id ? 'active' : ''}`} onClick={() => setCategory(id)}>{categoryLabels[id]}</button>)}
    </div>
    <div className={`product-grid ${mode}`}>
      {visible.map((product) => mode === 'menu'
        ? <button key={product.id} className={`product-card cat-${product.category}`} disabled={!canOrder || !product.available || product.stock <= 0} onClick={() => onAdd(product.id)}>
          <strong>{product.name}</strong>
          <span className="product-price">{money.format(product.price)}</span>
          {!product.available ? <span className="product-low">Fuera de carta</span> : product.stock <= product.minimumStock && <span className="product-low">Quedan {product.stock}</span>}
        </button>
        : <div key={product.id} className={`stock-card ${product.stock <= product.minimumStock ? 'low' : ''}`}>
          <div><strong>{product.name}</strong><small>Mínimo {product.minimumStock} · {product.available ? 'en carta' : 'fuera de carta'}</small></div>
          <div className="stock-control">
            <button aria-label={`Restar stock de ${product.name}`} onClick={() => adjustStock(product.id, -1)}><Minus size={12} /></button>
            <strong>{product.stock}</strong>
            <button aria-label={`Sumar stock de ${product.name}`} onClick={() => adjustStock(product.id, 1)}><Plus size={12} /></button>
          </div>
          <button className={`availability-toggle ${product.available ? 'on' : ''}`} aria-label={`${product.available ? 'Quitar de' : 'Poner en'} carta: ${product.name}`} onClick={() => toggleAvailability(product.id)}><i /></button>
        </div>)}
    </div>
  </aside>
}

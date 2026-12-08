import type { Product } from '../types/service.ts'

/** La Esquina's menu. Prices include VAT (10 % hospitality rate in Spain). */
export const demoProducts: Product[] = [
  { id: 'drink-beer', name: 'Caña de barril', category: 'drinks', price: 2.7, taxRate: 10, stock: 48, minimumStock: 18, available: true, accent: '#d39a3d', allergens: ['Gluten'], modifiers: [{ name: 'Sin alcohol', price: 0 }, { name: 'Con limón', price: 0 }, { name: 'Jarra grande', price: 2 }] },
  { id: 'drink-wine', name: 'Copa de Ribera', category: 'drinks', price: 3.6, taxRate: 10, stock: 22, minimumStock: 8, available: true, accent: '#8b3042' },
  { id: 'drink-water', name: 'Agua mineral', category: 'drinks', price: 2.2, taxRate: 10, stock: 36, minimumStock: 12, available: true, accent: '#4b8da1' },
  { id: 'drink-vermouth', name: 'Vermut de la casa', category: 'drinks', price: 4.2, taxRate: 10, stock: 11, minimumStock: 6, available: true, accent: '#a65c31' },
  { id: 'starter-croquette', name: 'Croqueta de jamón', category: 'starters', price: 1.9, taxRate: 10, stock: 64, minimumStock: 20, available: true, accent: '#be8037', allergens: ['Gluten', 'Leche', 'Huevo'], modifiers: [{ name: 'Sin salsa', price: 0 }, { name: 'Ración de 6', price: 7.5 }] },
  { id: 'starter-bravas', name: 'Patatas bravas', category: 'starters', price: 7.9, taxRate: 10, stock: 18, minimumStock: 8, available: true, accent: '#c45b3d', allergens: ['Huevo'], modifiers: [{ name: 'Sin picante', price: 0 }, { name: 'Salsa aparte', price: 0 }, { name: 'Extra salsa', price: .8 }] },
  { id: 'starter-salad', name: 'Ensaladilla rusa', category: 'starters', price: 8.5, taxRate: 10, stock: 9, minimumStock: 5, available: true, accent: '#7c9a55' },
  { id: 'starter-ham', name: 'Tabla de ibéricos', category: 'starters', price: 18.5, taxRate: 10, stock: 7, minimumStock: 4, available: true, accent: '#91473f' },
  { id: 'main-burger', name: 'Burger La Esquina', category: 'mains', price: 13.9, taxRate: 10, stock: 12, minimumStock: 5, available: true, accent: '#9b5c35', allergens: ['Gluten', 'Leche', 'Huevo'], modifiers: [{ name: 'Poco hecha', price: 0 }, { name: 'Al punto', price: 0 }, { name: 'Muy hecha', price: 0 }, { name: 'Extra queso', price: 1.5 }, { name: 'Sin gluten', price: 1 }] },
  { id: 'main-cod', name: 'Bacalao confitado', category: 'mains', price: 17.5, taxRate: 10, stock: 6, minimumStock: 4, available: true, accent: '#4f8292', allergens: ['Pescado', 'Leche'], modifiers: [{ name: 'Sin guarnición', price: 0 }, { name: 'Verduras extra', price: 2 }] },
  { id: 'main-rice', name: 'Arroz meloso', category: 'mains', price: 15.5, taxRate: 10, stock: 8, minimumStock: 4, available: true, accent: '#b98235' },
  { id: 'menu-daily', name: 'Menú del día', category: 'menus', price: 16.9, taxRate: 10, stock: 30, minimumStock: 8, available: true, accent: '#6f1d36' },
  { id: 'menu-tasting', name: 'Menú degustación', category: 'menus', price: 32, taxRate: 10, stock: 16, minimumStock: 5, available: true, accent: '#a1753e' },
  { id: 'menu-kids', name: 'Menú infantil', category: 'menus', price: 10.5, taxRate: 10, stock: 18, minimumStock: 6, available: true, accent: '#668b78' },
  { id: 'dessert-cheesecake', name: 'Tarta de queso', category: 'desserts', price: 6.5, taxRate: 10, stock: 9, minimumStock: 5, available: true, accent: '#b68b68', allergens: ['Leche', 'Huevo', 'Gluten'], modifiers: [{ name: 'Sin coulis', price: 0 }, { name: 'Extra helado', price: 1.5 }] },
  { id: 'dessert-chocolate', name: 'Coulant de chocolate', category: 'desserts', price: 6.9, taxRate: 10, stock: 5, minimumStock: 4, available: true, accent: '#69443d' },
  { id: 'dessert-coffee', name: 'Café espresso', category: 'desserts', price: 1.8, taxRate: 10, stock: 80, minimumStock: 24, available: true, accent: '#765446' },
]

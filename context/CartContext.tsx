'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
} from 'react';
import type { CartContextValue, CartItem, Product } from '@/types';
import { calcItemSubtotal, getEffectivePrice } from '@/lib/pricing';

export { calcItemSubtotal };

// ── State & Reducer ───────────────────────────────────────────

interface CartState {
  items: CartItem[];
}

type CartAction =
  | { type: 'ADD_ITEM'; product: Product }
  | { type: 'REMOVE_ITEM'; productId: string }
  | { type: 'UPDATE_QUANTITY'; productId: string; quantity: number }
  | { type: 'CLEAR' }
  | { type: 'HYDRATE'; items: CartItem[] }
  | { type: 'REFRESH_PRICES'; products: RefreshedPrice[] };

interface RefreshedPrice {
  id: string;
  precio: number | null;
  descuento: number | null;
  promo_label: string | null;
  activo: boolean;
}

function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case 'ADD_ITEM': {
      const existing = state.items.find((i) => i.id === action.product.id);
      if (existing) {
        return {
          items: state.items.map((i) =>
            i.id === action.product.id ? { ...i, quantity: i.quantity + 1 } : i
          ),
        };
      }
      const newItem: CartItem = {
        id: action.product.id,
        nombre: action.product.nombre,
        categoria: action.product.categoria,
        precio: getEffectivePrice(action.product.precio, action.product.descuento),
        kg: action.product.kg,
        imagen: action.product.imagen,
        quantity: 1,
        promo_label: action.product.promo_label,
      };
      return { items: [...state.items, newItem] };
    }
    case 'REMOVE_ITEM':
      return { items: state.items.filter((i) => i.id !== action.productId) };
    case 'UPDATE_QUANTITY': {
      if (action.quantity <= 0) {
        return { items: state.items.filter((i) => i.id !== action.productId) };
      }
      return {
        items: state.items.map((i) =>
          i.id === action.productId ? { ...i, quantity: action.quantity } : i
        ),
      };
    }
    case 'CLEAR':
      return { items: [] };
    case 'HYDRATE':
      return { items: action.items };
    case 'REFRESH_PRICES': {
      const byId = new Map(action.products.map((p) => [p.id, p]));
      return {
        items: state.items
          .filter((i) => {
            const p = byId.get(i.id);
            return !p || p.activo;
          })
          .map((i) => {
            const p = byId.get(i.id);
            if (!p) return i;
            return {
              ...i,
              precio: getEffectivePrice(p.precio, p.descuento),
              promo_label: p.promo_label,
            };
          }),
      };
    }
    default:
      return state;
  }
}

const STORAGE_KEY = 'huellitas_cart';

// ── Context ───────────────────────────────────────────────────

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(cartReducer, { items: [] });
  // Evita que la primera corrida del efecto de persistencia pise lo
  // guardado antes de que corra el HYDRATE (borra el carrito en StrictMode).
  const skipPersist = useRef(true);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const items: CartItem[] = JSON.parse(stored);
        dispatch({ type: 'HYDRATE', items });
        if (items.length > 0) {
          fetch('/api/products/prices', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ids: items.map((i) => i.id) }),
          })
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
              if (data?.products) dispatch({ type: 'REFRESH_PRICES', products: data.products });
            })
            .catch(() => {});
        }
      }
    } catch {
      // Ignore parse errors
    }
  }, []);

  useEffect(() => {
    if (skipPersist.current) {
      skipPersist.current = false;
      return;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.items));
  }, [state.items]);

  const addItem = useCallback(
    (product: Product) => dispatch({ type: 'ADD_ITEM', product }),
    []
  );
  const removeItem = useCallback(
    (productId: string) => dispatch({ type: 'REMOVE_ITEM', productId }),
    []
  );
  const updateQuantity = useCallback(
    (productId: string, quantity: number) =>
      dispatch({ type: 'UPDATE_QUANTITY', productId, quantity }),
    []
  );
  const clearCart = useCallback(() => dispatch({ type: 'CLEAR' }), []);

  const total = state.items.reduce(
    (sum, i) => sum + calcItemSubtotal(i.precio, i.quantity, i.promo_label),
    0
  );
  const itemCount = state.items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <CartContext.Provider
      value={{ items: state.items, total, addItem, removeItem, updateQuantity, clearCart, itemCount }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}

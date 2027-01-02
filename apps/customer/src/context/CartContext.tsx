import React, { createContext, useContext, useEffect, useState } from 'react';
import { CartItemInput } from '@decuise/shared-types';

const CART_STORAGE_KEY = 'decuise_cart_v1';

interface StoredCart {
  restaurantId: string | null;
  restaurantName: string | null;
  items: LocalCartItem[];
}

function loadStoredCart(): StoredCart {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return { restaurantId: null, restaurantName: null, items: [] };
    const parsed = JSON.parse(raw) as Partial<StoredCart>;
    if (!Array.isArray(parsed.items)) return { restaurantId: null, restaurantName: null, items: [] };
    return {
      restaurantId: typeof parsed.restaurantId === 'string' ? parsed.restaurantId : null,
      restaurantName: typeof parsed.restaurantName === 'string' ? parsed.restaurantName : null,
      items: parsed.items,
    };
  } catch {
    return { restaurantId: null, restaurantName: null, items: [] };
  }
}

export interface LocalCartItem extends CartItemInput {
  name: string;
  unit_price_minor: number;
}

interface CartContextValue {
  restaurantId: string | null;
  restaurantName: string | null;
  items: LocalCartItem[];
  addItem: (restaurantId: string, restaurantName: string, item: LocalCartItem) => void;
  replaceCart: (restaurantId: string, restaurantName: string, nextItems: LocalCartItem[]) => void;
  updateQty: (index: number, quantity: number) => void;
  removeItem: (index: number) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initial = loadStoredCart();
  const [restaurantId, setRestaurantId] = useState<string | null>(initial.restaurantId);
  const [restaurantName, setRestaurantName] = useState<string | null>(initial.restaurantName);
  const [items, setItems] = useState<LocalCartItem[]>(initial.items);

  useEffect(() => {
    try {
      if (items.length === 0) {
        localStorage.removeItem(CART_STORAGE_KEY);
      } else {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ restaurantId, restaurantName, items }));
      }
    } catch {
      // ignore storage errors
    }
  }, [restaurantId, restaurantName, items]);

  const addItem = (restId: string, restName: string, item: LocalCartItem) => {
    if (restaurantId && restaurantId !== restId) {
      setItems([item]);
    } else {
      setItems((prev) => [...prev, item]);
    }
    setRestaurantId(restId);
    setRestaurantName(restName);
  };

  const replaceCart = (restId: string, restName: string, nextItems: LocalCartItem[]) => {
    setRestaurantId(nextItems.length > 0 ? restId : null);
    setRestaurantName(nextItems.length > 0 ? restName : null);
    setItems(nextItems);
  };

  const updateQty = (index: number, quantity: number) => {
    if (quantity <= 0) {
      removeItem(index);
      return;
    }
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, quantity } : it)));
  };

  const removeItem = (index: number) => {
    setItems((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (next.length === 0) {
        setRestaurantId(null);
        setRestaurantName(null);
      }
      return next;
    });
  };

  const clearCart = () => {
    setItems([]);
    setRestaurantId(null);
    setRestaurantName(null);
  };

  return (
    <CartContext.Provider
      value={{ restaurantId, restaurantName, items, addItem, replaceCart, updateQty, removeItem, clearCart }}
    >
      {children}
    </CartContext.Provider>
  );
};

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}

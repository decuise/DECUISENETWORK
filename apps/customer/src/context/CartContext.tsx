import React, { createContext, useContext, useState } from 'react';
import { CartItemInput } from '@decuise/shared-types';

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
  const [restaurantId, setRestaurantId] = useState<string | null>(null);
  const [restaurantName, setRestaurantName] = useState<string | null>(null);
  const [items, setItems] = useState<LocalCartItem[]>([]);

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

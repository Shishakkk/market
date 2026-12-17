import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from 'react';
import { api } from './api';
import { useToast } from './toast';
import type { CartLine, Product } from '../types';

const CART_KEY = 'kt_cart_v1';

interface CartContextValue {
  items: CartLine[];
  count: number;
  subtotal: number;
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  add: (product: Product, qty?: number) => boolean;
  remove: (productId: string) => void;
  setQty: (productId: string, qty: number) => void;
  clear: () => void;
  isInCart: (productId: string) => boolean;
}

const CartContext = createContext<CartContextValue | null>(null);

function loadCart(): CartLine[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(CART_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) =>
        item &&
        typeof item.productId === 'string' &&
        typeof item.price === 'number' &&
        typeof item.qty === 'number'
    );
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartLine[]>(loadCart);
  const [isOpen, setIsOpen] = useState(false);
  const toast = useToast();

  useEffect(() => {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
  }, [items]);

  useEffect(() => {
    document.body.classList.toggle('no-scroll', isOpen);
    return () => document.body.classList.remove('no-scroll');
  }, [isOpen]);

  const add = useCallback(
    (product: Product, qty = 1) => {
      if (product.stock <= 0) {
        toast.error('Этого товара пока нет в наличии');
        return false;
      }
      const existing = items.find((item) => item.productId === product.id);
      const maxQty = Math.min(product.stock, 10);
      if (existing && existing.qty >= maxQty) {
        toast.info('Больше добавить нельзя — это максимум на складе');
        setIsOpen(true);
        return false;
      }
      if (existing) {
        setItems((current) =>
          current.map((item) =>
            item.productId === product.id
              ? {
                  ...item,
                  qty: Math.min(item.qty + qty, maxQty),
                  stock: product.stock,
                  price: product.price
                }
              : item
          )
        );
      } else {
        setItems((current) => [
          ...current,
          {
            productId: product.id,
            title: product.title,
            brand: product.brand,
            image: product.image,
            price: product.price,
            qty: Math.min(qty, maxQty),
            stock: product.stock
          }
        ]);
      }
      api.track('cart.add', { productId: product.id, qty, price: product.price });
      toast.success(`${product.title} — в корзине`);
      setIsOpen(true);
      return true;
    },
    [items, toast]
  );

  const remove = useCallback(
    (productId: string) => {
      setItems((current) => current.filter((item) => item.productId !== productId));
      api.track('cart.remove', { productId });
      toast.info('Товар удалён из корзины');
    },
    [toast]
  );

  const setQty = useCallback((productId: string, qty: number) => {
    setItems((current) =>
      current
        .map((item) =>
          item.productId === productId
            ? { ...item, qty: Math.min(Math.max(qty, 1), Math.min(item.stock, 10)) }
            : item
        )
        .filter((item) => item.qty > 0)
    );
  }, []);

  const clear = useCallback(() => {
    setItems([]);
    localStorage.removeItem(CART_KEY);
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      count: items.reduce((sum, item) => sum + item.qty, 0),
      subtotal: items.reduce((sum, item) => sum + item.price * item.qty, 0),
      isOpen,
      openCart: () => setIsOpen(true),
      closeCart: () => setIsOpen(false),
      add,
      remove,
      setQty,
      clear,
      isInCart: (productId) => items.some((item) => item.productId === productId)
    }),
    [items, isOpen, add, remove, setQty, clear]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used inside CartProvider');
  return context;
}

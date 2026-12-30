import type { ProductItem } from '../data/siteConfig';

export interface CartEntry {
  productId: string;
  quantity: number;
  addedAt: string;
}

const CART_KEY = 'domodachi_shop_cart_v1';
const WISHLIST_KEY = 'domodachi_shop_wishlist_v1';
const SHOP_EVENT = 'domodachi_shop_lists_change';

export function loadCart(): CartEntry[] {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is CartEntry =>
          Boolean(item) &&
          typeof item.productId === 'string' &&
          typeof item.quantity === 'number' &&
          item.quantity > 0
      )
      .map((item) => ({
        productId: item.productId,
        quantity: Math.max(1, Math.floor(item.quantity)),
        addedAt: typeof item.addedAt === 'string' ? item.addedAt : new Date().toISOString(),
      }));
  } catch {
    return [];
  }
}

export function saveCart(entries: CartEntry[]): void {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(entries));
    window.dispatchEvent(new Event(SHOP_EVENT));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadWishlist(): string[] {
  try {
    const raw = localStorage.getItem(WISHLIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(new Set(parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)));
  } catch {
    return [];
  }
}

export function saveWishlist(productIds: string[]): void {
  try {
    localStorage.setItem(WISHLIST_KEY, JSON.stringify(Array.from(new Set(productIds))));
    window.dispatchEvent(new Event(SHOP_EVENT));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function subscribeShopLists(listener: () => void): () => void {
  const onCustom = () => listener();
  const onStorage = (e: StorageEvent) => {
    if (e.key === CART_KEY || e.key === WISHLIST_KEY) {
      listener();
    }
  };
  window.addEventListener(SHOP_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(SHOP_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

export function resolveCartProducts(
  entries: CartEntry[],
  products: ProductItem[]
): { product: ProductItem; quantity: number }[] {
  const map = new Map(products.map((p) => [p.id, p]));
  const result: { product: ProductItem; quantity: number }[] = [];
  for (const entry of entries) {
    const product = map.get(entry.productId);
    if (product && product.status !== 'borrador') {
      const maxQty = product.slotsAvailable > 0 ? product.slotsAvailable : entry.quantity;
      result.push({
        product,
        quantity: Math.max(1, Math.min(entry.quantity, maxQty)),
      });
    }
  }
  return result;
}

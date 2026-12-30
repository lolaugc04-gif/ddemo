import { useState } from 'react';
import {
  ArrowRight,
  Heart,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import type { ProductItem } from '../data/siteConfig';
import { formatMxn } from '../utils/storage';
import { SmartImage } from './SmartImage';

interface CartDrawerProps {
  open: boolean;
  isSignedIn: boolean;
  items: { product: ProductItem; quantity: number }[];
  onClose: () => void;
  onUpdateQty: (productId: string, nextQty: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  onCheckout: (paymentMode: 'completo' | 'apartado') => void;
  onGoToLogin: () => void;
}

export function CartDrawer({
  open,
  isSignedIn,
  items,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onCheckout,
  onGoToLogin,
}: CartDrawerProps) {
  const [paymentMode, setPaymentMode] = useState<'apartado' | 'completo'>('apartado');

  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.product.priceMxn * item.quantity, 0);
  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-black/70"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-md h-full bg-surface border-l border-outline-variant flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="px-5 py-4 border-b border-outline-variant flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-primary-container text-primary inline-flex items-center justify-center">
              <ShoppingCart className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="cart-drawer-title" className="text-[16px] font-bold text-on-surface leading-tight">
                Tu carrito
              </h2>
              <span className="text-[12px] text-on-surface-variant tabular-nums">
                {totalCount} {totalCount === 1 ? 'artículo' : 'artículos'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <button
                type="button"
                onClick={onClearCart}
                className="text-[12px] font-semibold text-on-surface-variant hover:text-error cursor-pointer px-2 py-1"
              >
                Vaciar
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar carrito"
              className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-3">
          {items.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 py-12">
              <span className="w-12 h-12 rounded-2xl bg-surface-container border border-outline-variant inline-flex items-center justify-center text-on-surface-variant">
                <ShoppingCart className="w-6 h-6" aria-hidden="true" />
              </span>
              <h3 className="text-[16px] font-semibold text-on-surface">
                Tu carrito está vacío
              </h3>
              <p className="text-[13px] text-on-surface-variant max-w-xs">
                Agrega álbumes, merch o pre-órdenes desde el catálogo para armar tu pedido.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-1 px-5 py-2 rounded-full border border-outline text-[13px] font-semibold text-on-surface hover:border-primary cursor-pointer"
              >
                Explorar catálogo
              </button>
            </div>
          ) : (
            items.map(({ product, quantity }) => {
              const maxQty = Math.max(1, product.slotsAvailable || quantity);
              return (
                <article
                  key={product.id}
                  className="bg-surface-container rounded-xl border border-outline-variant p-3 flex gap-3"
                >
                  <div className="w-20 h-20 rounded-lg overflow-hidden bg-surface shrink-0">
                    <SmartImage
                      src={product.imageUrl}
                      alt={product.title}
                      fallbackLabel={product.title}
                    />
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col gap-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-[13px] font-semibold text-on-surface line-clamp-2 leading-snug">
                        {product.title}
                      </h3>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(product.id)}
                        aria-label={`Quitar ${product.title}`}
                        className="p-1 text-on-surface-variant hover:text-error shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <span className="text-[11px] text-on-surface-variant truncate">
                      {product.store} · {formatMxn(product.priceMxn)} c/u
                    </span>
                    <div className="mt-auto pt-1.5 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1 rounded-lg bg-surface border border-outline px-1 py-0.5">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(product.id, quantity - 1)}
                          aria-label="Disminuir cantidad"
                          className="p-1 text-on-surface-variant hover:text-primary cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center text-[12px] font-semibold tabular-nums text-on-surface">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          disabled={product.slotsAvailable > 0 && quantity >= maxQty}
                          onClick={() => onUpdateQty(product.id, quantity + 1)}
                          aria-label="Aumentar cantidad"
                          className="p-1 text-on-surface-variant hover:text-primary disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="text-[14px] font-bold text-primary tabular-nums">
                        {formatMxn(product.priceMxn * quantity)}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {items.length > 0 && (
          <footer className="p-5 border-t border-outline-variant bg-surface flex flex-col gap-3.5">
            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-on-surface-variant">
                Modalidad de pago
              </span>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-surface-container rounded-xl border border-outline-variant">
                <button
                  type="button"
                  onClick={() => setPaymentMode('apartado')}
                  className={`py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer ${
                    paymentMode === 'apartado'
                      ? 'bg-surface text-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Apartado
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMode('completo')}
                  className={`py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer ${
                    paymentMode === 'completo'
                      ? 'bg-surface text-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Pago completo
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-on-surface">
              <span className="text-[13px] text-on-surface-variant">Subtotal estimado</span>
              <span className="text-[20px] font-bold text-primary tabular-nums">
                {formatMxn(subtotal)}
              </span>
            </div>

            {isSignedIn ? (
              <button
                type="button"
                onClick={() => onCheckout(paymentMode)}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-primary text-on-primary text-[14px] font-semibold hover:opacity-95 cursor-pointer"
              >
                <span>Confirmar pedido</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => onCheckout(paymentMode)}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-primary text-on-primary text-[14px] font-semibold hover:opacity-95 cursor-pointer"
                >
                  <span>Aceptar reglas y pedir</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToLogin();
                  }}
                  className="w-full text-center text-[12px] font-semibold text-primary hover:underline cursor-pointer py-1"
                >
                  Ya tengo cuenta · Iniciar sesión
                </button>
              </div>
            )}
          </footer>
        )}
      </aside>
    </div>
  );
}

interface WishlistDrawerProps {
  open: boolean;
  products: ProductItem[];
  onClose: () => void;
  onMoveToCart: (product: ProductItem) => void;
  onMoveAllToCart: (products: ProductItem[]) => void;
  onRemove: (productId: string) => void;
}

export function WishlistDrawer({
  open,
  products,
  onClose,
  onMoveToCart,
  onMoveAllToCart,
  onRemove,
}: WishlistDrawerProps) {
  if (!open) return null;

  const availableProducts = products.filter(
    (p) => p.status !== 'agotado' && p.slotsAvailable > 0
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wishlist-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-black/70"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-md h-full bg-surface border-l border-outline-variant flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="px-5 py-4 border-b border-outline-variant flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-primary-container text-primary inline-flex items-center justify-center">
              <Heart className="w-4 h-4 fill-current" aria-hidden="true" />
            </span>
            <div>
              <h2 id="wishlist-drawer-title" className="text-[16px] font-bold text-on-surface leading-tight">
                Lista de deseos
              </h2>
              <span className="text-[12px] text-on-surface-variant tabular-nums">
                {products.length} {products.length === 1 ? 'guardado' : 'guardados'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar lista de deseos"
            className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-3">
          {products.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 py-12">
              <span className="w-12 h-12 rounded-2xl bg-surface-container border border-outline-variant inline-flex items-center justify-center text-on-surface-variant">
                <Heart className="w-6 h-6" aria-hidden="true" />
              </span>
              <h3 className="text-[16px] font-semibold text-on-surface">
                Aún no tienes favoritos
              </h3>
              <p className="text-[13px] text-on-surface-variant max-w-xs">
                Toca el corazón en cualquier producto para guardarlo aquí y pedirlo después.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-1 px-5 py-2 rounded-full border border-outline text-[13px] font-semibold text-on-surface hover:border-primary cursor-pointer"
              >
                Ver productos
              </button>
            </div>
          ) : (
            products.map((product) => {
              const isOut = product.status === 'agotado' || product.slotsAvailable === 0;
              return (
                <article
                  key={product.id}
                  className="bg-surface-container rounded-xl border border-outline-variant p-3 flex gap-3"
                >
                  <div className="w-20 h-20 rounded-lg overflow-hidden bg-surface shrink-0">
                    <SmartImage
                      src={product.imageUrl}
                      alt={product.title}
                      fallbackLabel={product.title}
                    />
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col gap-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-[13px] font-semibold text-on-surface line-clamp-2 leading-snug">
                        {product.title}
                      </h3>
                      <button
                        type="button"
                        onClick={() => onRemove(product.id)}
                        aria-label={`Quitar ${product.title} de lista de deseos`}
                        className="p-1 text-on-surface-variant hover:text-error shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <span className="text-[11px] text-on-surface-variant truncate">
                      {product.store} · {isOut ? 'Agotado' : `${product.slotsAvailable} disp.`}
                    </span>
                    <div className="mt-auto pt-1.5 flex items-center justify-between gap-2">
                      <span className="text-[14px] font-bold text-primary tabular-nums">
                        {formatMxn(product.priceMxn)}
                      </span>
                      <button
                        type="button"
                        disabled={isOut}
                        onClick={() => onMoveToCart(product)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary text-on-primary text-[11px] font-semibold hover:opacity-95 disabled:opacity-40 cursor-pointer"
                      >
                        <ShoppingCart className="w-3 h-3" aria-hidden="true" />
                        <span>{isOut ? 'Agotado' : 'Al carrito'}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {availableProducts.length > 0 && (
          <footer className="p-5 border-t border-outline-variant bg-surface">
            <button
              type="button"
              onClick={() => onMoveAllToCart(availableProducts)}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-primary text-on-primary text-[14px] font-semibold hover:opacity-95 cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4" aria-hidden="true" />
              <span>Agregar disponibles al carrito ({availableProducts.length})</span>
            </button>
          </footer>
        )}
      </aside>
    </div>
  );
}

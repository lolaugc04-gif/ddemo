import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Heart,
  Minus,
  Pencil,
  Plus,
  Search,
  ShoppingBag,
  ShoppingCart,
  X,
} from 'lucide-react';
import { ProductItem, ProductStatus, SiteConfig } from '../data/siteConfig';
import { formatMxn } from '../utils/storage';
import {
  CartEntry,
  loadCart,
  loadWishlist,
  resolveCartProducts,
  saveCart,
  saveWishlist,
  subscribeShopLists,
} from '../utils/shopLists';
import {
  loadDemoClientCart,
  loadDemoClientWishlist,
  saveDemoClientCart,
  saveDemoClientWishlist,
  subscribeDemoClientLists,
} from '../data/demoClientData';
import { BrandMark } from './BrandMark';
import { SmartImage } from './SmartImage';
import { CartDrawer, WishlistDrawer } from './ShopDrawers';

interface CatalogViewProps {
  config: SiteConfig;
  isSignedIn: boolean;
  demoClientMode?: boolean;
  onRequestProduct: (product: ProductItem) => void;
  onCheckoutCart?: (
    items: { product: ProductItem; quantity: number }[],
    paymentMode: 'completo' | 'apartado'
  ) => void;
  onBackToTerms: () => void;
  onGoToLogin: () => void;
  onGoToPortal: () => void;
  onOpenEditor: () => void;
  embedded?: boolean;
}

const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  disponible: 'Disponible',
  preorden: 'Pre-orden abierta',
  agotado: 'Agotado',
  borrador: 'Borrador',
};

export function CatalogView({
  config,
  isSignedIn,
  demoClientMode = false,
  onRequestProduct,
  onCheckoutCart,
  onBackToTerms,
  onGoToLogin,
  onGoToPortal,
  onOpenEditor,
  embedded = false,
}: CatalogViewProps) {
  const readCart = demoClientMode ? loadDemoClientCart : loadCart;
  const writeCart = demoClientMode ? saveDemoClientCart : saveCart;
  const readWishlist = demoClientMode ? loadDemoClientWishlist : loadWishlist;
  const writeWishlist = demoClientMode ? saveDemoClientWishlist : saveWishlist;
  const subscribeLists = demoClientMode ? subscribeDemoClientLists : subscribeShopLists;

  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');
  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(null);
  const [detailQty, setDetailQty] = useState(1);

  const [cartEntries, setCartEntries] = useState<CartEntry[]>(() => readCart());
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => readWishlist());
  const [cartOpen, setCartOpen] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setCartEntries(readCart());
    setWishlistIds(readWishlist());
    return subscribeLists(() => {
      setCartEntries(readCart());
      setWishlistIds(readWishlist());
    });
  }, [demoClientMode]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  const publishedProducts = useMemo(
    () => config.products.filter((p) => p.status !== 'borrador'),
    [config.products]
  );

  const cartItems = useMemo(
    () => resolveCartProducts(cartEntries, publishedProducts),
    [cartEntries, publishedProducts]
  );

  const wishlistProducts = useMemo(() => {
    const idSet = new Set(wishlistIds);
    return publishedProducts.filter((p) => idSet.has(p.id));
  }, [publishedProducts, wishlistIds]);

  const cartQtyMap = useMemo(
    () => new Map(cartItems.map((i) => [i.product.id, i.quantity])),
    [cartItems]
  );

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const addToCart = (product: ProductItem, qty = 1) => {
    if (product.status === 'agotado' || product.slotsAvailable === 0) return;
    const maxQty = product.slotsAvailable > 0 ? product.slotsAvailable : 99;
    const current = readCart();
    const existing = current.find((e) => e.productId === product.id);
    const next = existing
      ? current.map((e) =>
          e.productId === product.id
            ? { ...e, quantity: Math.min(maxQty, e.quantity + qty) }
            : e
        )
      : [
          ...current,
          {
            productId: product.id,
            quantity: Math.min(maxQty, Math.max(1, qty)),
            addedAt: new Date().toISOString(),
          },
        ];
    writeCart(next);
    setCartEntries(next);
    showToast(`«${product.title}» agregado al carrito`);
  };

  const updateCartQty = (productId: string, nextQty: number) => {
    const current = readCart();
    const next =
      nextQty <= 0
        ? current.filter((e) => e.productId !== productId)
        : current.map((e) => (e.productId === productId ? { ...e, quantity: nextQty } : e));
    writeCart(next);
    setCartEntries(next);
  };

  const removeFromCart = (productId: string) => {
    const next = readCart().filter((e) => e.productId !== productId);
    writeCart(next);
    setCartEntries(next);
  };

  const clearCart = () => {
    writeCart([]);
    setCartEntries([]);
    showToast('Carrito vaciado');
  };

  const toggleWishlist = (product: ProductItem) => {
    const current = readWishlist();
    const exists = current.includes(product.id);
    const next = exists ? current.filter((id) => id !== product.id) : [...current, product.id];
    writeWishlist(next);
    setWishlistIds(next);
    showToast(
      exists
        ? `Quitado de tu lista de deseos`
        : `«${product.title}» guardado en tu lista de deseos`
    );
  };

  const handleMoveWishlistToCart = (product: ProductItem) => {
    addToCart(product, 1);
    const nextWish = readWishlist().filter((id) => id !== product.id);
    writeWishlist(nextWish);
    setWishlistIds(nextWish);
  };

  const handleMoveAllWishlistToCart = (products: ProductItem[]) => {
    const currentCart = [...readCart()];
    const movedIds = new Set<string>();
    for (const product of products) {
      if (product.status === 'agotado' || product.slotsAvailable === 0) continue;
      movedIds.add(product.id);
      const maxQty = product.slotsAvailable > 0 ? product.slotsAvailable : 99;
      const idx = currentCart.findIndex((e) => e.productId === product.id);
      if (idx >= 0) {
        currentCart[idx] = {
          ...currentCart[idx],
          quantity: Math.min(maxQty, currentCart[idx].quantity + 1),
        };
      } else {
        currentCart.push({
          productId: product.id,
          quantity: 1,
          addedAt: new Date().toISOString(),
        });
      }
    }
    writeCart(currentCart);
    setCartEntries(currentCart);
    const nextWish = readWishlist().filter((id) => !movedIds.has(id));
    writeWishlist(nextWish);
    setWishlistIds(nextWish);
    setWishlistOpen(false);
    setCartOpen(true);
    showToast(`${movedIds.size} productos agregados al carrito`);
  };

  const handleCheckout = (paymentMode: 'completo' | 'apartado') => {
    if (cartItems.length === 0) return;
    if (!isSignedIn) {
      setCartOpen(false);
      showToast('Acepta los términos o inicia sesión para confirmar tu carrito');
      onBackToTerms();
      return;
    }
    if (onCheckoutCart) {
      onCheckoutCart(cartItems, paymentMode);
    } else {
      for (const item of cartItems) {
        onRequestProduct(item.product);
      }
    }
    writeCart([]);
    setCartEntries([]);
    setCartOpen(false);
    showToast(demoClientMode ? 'Pedido de prueba simulado en Mis pedidos' : 'Pedido enviado a Mis pedidos');
  };

  const openProductDetail = (product: ProductItem) => {
    setSelectedProduct(product);
    setDetailQty(1);
  };

  const categories = useMemo(() => {
    const unique = Array.from(new Set(publishedProducts.map((p) => p.category)));
    return ['Todas', ...unique];
  }, [publishedProducts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return publishedProducts.filter((item) => {
      const matchesCat = selectedCategory === 'Todas' || item.category === selectedCategory;
      const matchesQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.store.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [publishedProducts, query, selectedCategory]);

  const listButtons = (
    <div className="flex items-center gap-2 shrink-0">
      <button
        type="button"
        onClick={() => setWishlistOpen(true)}
        aria-label={`Lista de deseos (${wishlistProducts.length})`}
        className="relative inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-surface border border-outline hover:border-primary text-[13px] font-semibold text-on-surface cursor-pointer"
      >
        <Heart
          className={`w-4 h-4 ${wishlistProducts.length > 0 ? 'text-primary fill-primary' : 'text-on-surface-variant'}`}
          aria-hidden="true"
        />
        <span className="hidden sm:inline">Deseos</span>
        {wishlistProducts.length > 0 && (
          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-on-primary text-[11px] font-bold inline-flex items-center justify-center tabular-nums">
            {wishlistProducts.length}
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={() => setCartOpen(true)}
        aria-label={`Carrito (${cartCount})`}
        className="relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-primary-container border border-primary/30 hover:border-primary text-[13px] font-semibold text-primary cursor-pointer"
      >
        <ShoppingCart className="w-4 h-4" aria-hidden="true" />
        <span className="hidden sm:inline">Carrito</span>
        {cartCount > 0 && (
          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-on-primary text-[11px] font-bold inline-flex items-center justify-center tabular-nums">
            {cartCount}
          </span>
        )}
      </button>
    </div>
  );

  const catalogBody = (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[24px] sm:text-[28px] leading-[32px] sm:leading-[36px] font-bold text-on-surface text-balance">
            {config.catalogTitle}
          </h1>
          <p className="text-[14px] text-on-surface-variant max-w-2xl">
            {config.catalogSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
          {embedded && listButtons}
          {publishedProducts.length > 0 && (
            <div className="relative flex-1 sm:flex-none sm:w-64 min-w-[200px]">
              <Search
                className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar producto o tienda..."
                className="w-full rounded-xl bg-surface border border-outline pl-9 pr-3.5 py-2 text-[13px] text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              />
            </div>
          )}
        </div>
      </div>

      {categories.length > 1 && (
        <div className="flex items-center gap-1 p-1 bg-surface rounded-xl border border-outline-variant w-fit max-w-full overflow-x-auto">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-surface-container-high text-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="bg-surface rounded-2xl border border-outline-variant p-10 flex flex-col items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-surface-container border border-outline-variant inline-flex items-center justify-center text-primary">
            <ShoppingBag className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="text-[18px] font-semibold text-on-surface">
            {publishedProducts.length === 0
              ? 'Todavía no hay productos publicados'
              : 'No se encontraron productos con ese filtro'}
          </h2>
          <p className="text-[14px] text-on-surface-variant max-w-lg">
            {publishedProducts.length === 0
              ? 'Inicia sesión como editor para publicar productos con foto, precio en MXN y fecha de cierre.'
              : 'Prueba buscando otro término o cambiando la categoría seleccionada.'}
          </p>
          {publishedProducts.length === 0 ? (
            <button
              type="button"
              onClick={onOpenEditor}
              className="mt-1 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-primary text-on-primary text-[13px] font-semibold hover:opacity-95 transition-opacity cursor-pointer"
            >
              <Pencil className="w-4 h-4" aria-hidden="true" />
              <span>Ir al editor y publicar</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectedCategory('Todas');
              }}
              className="text-[13px] font-semibold text-primary hover:underline cursor-pointer"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((product) => {
            const isOut = product.status === 'agotado' || product.slotsAvailable === 0;
            const inWishlist = wishlistIds.includes(product.id);
            const qtyInCart = cartQtyMap.get(product.id) || 0;
            return (
              <article
                key={product.id}
                className="bg-surface rounded-2xl border border-outline-variant overflow-hidden flex flex-col transition-transform duration-150 hover:-translate-y-0.5"
              >
                <div className="aspect-[4/3] w-full bg-surface-container overflow-hidden relative">
                  <button
                    type="button"
                    onClick={() => openProductDetail(product)}
                    className="w-full h-full block cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                  >
                    <SmartImage
                      src={product.imageUrl}
                      alt={product.title}
                      fallbackLabel={product.title}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleWishlist(product)}
                    aria-label={
                      inWishlist
                        ? `Quitar ${product.title} de la lista de deseos`
                        : `Guardar ${product.title} en la lista de deseos`
                    }
                    className={`absolute top-2.5 right-2.5 w-9 h-9 rounded-full backdrop-blur-sm border inline-flex items-center justify-center transition-colors cursor-pointer ${
                      inWishlist
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-background/80 text-on-surface border-outline-variant hover:text-primary hover:border-primary'
                    }`}
                  >
                    <Heart
                      className={`w-4 h-4 ${inWishlist ? 'fill-current' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                <div className="p-4 flex flex-col gap-2 flex-1">
                  <div className="text-[12px] text-on-surface-variant truncate">
                    {product.category} · {product.store} ·{' '}
                    <span
                      className={
                        isOut ? 'text-error font-semibold' : 'text-primary font-semibold'
                      }
                    >
                      {PRODUCT_STATUS_LABELS[product.status]}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => openProductDetail(product)}
                    className="text-left text-[16px] leading-[22px] font-semibold text-on-surface line-clamp-2 hover:text-primary transition-colors cursor-pointer"
                  >
                    {product.title}
                  </button>

                  {product.description && (
                    <p className="text-[13px] leading-[18px] text-on-surface-variant line-clamp-2">
                      {product.description}
                    </p>
                  )}

                  <div className="mt-auto pt-3 border-t border-outline-variant flex items-center justify-between gap-2">
                    <div className="flex flex-col min-w-0">
                      <span className="text-[16px] font-bold text-on-surface tabular-nums">
                        {formatMxn(product.priceMxn)}
                      </span>
                      <span className="text-[11px] text-on-surface-variant tabular-nums truncate">
                        {product.slotsAvailable} {product.slotsAvailable === 1 ? 'lugar' : 'lugares'}
                        {product.deadline ? ` · Cierra ${product.deadline}` : ''}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={isOut}
                      onClick={() => addToCart(product, 1)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-primary text-on-primary text-[12px] font-semibold whitespace-nowrap shrink-0 hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity cursor-pointer"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {isOut
                          ? 'Agotado'
                          : qtyInCart > 0
                            ? `Al carrito (${qtyInCart})`
                            : 'Agregar'}
                      </span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Product Detail Modal */}
      {selectedProduct && (() => {
        const isOut =
          selectedProduct.status === 'agotado' || selectedProduct.slotsAvailable === 0;
        const inWishlist = wishlistIds.includes(selectedProduct.id);
        const maxQty = Math.max(1, selectedProduct.slotsAvailable || 1);
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-detail-title"
            className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
            onClick={() => setSelectedProduct(null)}
          >
            <div
              className="w-full max-w-2xl bg-surface rounded-2xl border border-outline-variant overflow-hidden flex flex-col max-h-[90vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="aspect-[16/10] w-full bg-surface-container relative shrink-0 overflow-hidden">
                <SmartImage
                  src={selectedProduct.imageUrl}
                  alt={selectedProduct.title}
                  fallbackLabel={selectedProduct.title}
                />
                <button
                  type="button"
                  onClick={() => setSelectedProduct(null)}
                  aria-label="Cerrar detalle"
                  className="absolute top-3 right-3 w-9 h-9 rounded-full bg-background/85 text-on-surface hover:text-primary inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 flex flex-col gap-4 overflow-y-auto">
                <div className="flex flex-col gap-1">
                  <div className="text-[12px] text-on-surface-variant">
                    {selectedProduct.category} · {selectedProduct.store} ·{' '}
                    <span className={isOut ? 'text-error font-semibold' : 'text-primary font-semibold'}>
                      {PRODUCT_STATUS_LABELS[selectedProduct.status]}
                    </span>
                  </div>
                  <h2
                    id="product-detail-title"
                    className="text-[22px] leading-[28px] font-bold text-on-surface"
                  >
                    {selectedProduct.title}
                  </h2>
                </div>

                <div className="flex flex-wrap items-baseline gap-4 text-on-surface">
                  <span className="text-[24px] font-bold text-primary tabular-nums">
                    {formatMxn(selectedProduct.priceMxn)}
                  </span>
                  <span className="text-[13px] text-on-surface-variant tabular-nums">
                    {selectedProduct.slotsAvailable} espacios disponibles
                    {selectedProduct.deadline ? ` · Fecha límite: ${selectedProduct.deadline}` : ''}
                  </span>
                </div>

                {selectedProduct.description && (
                  <p className="text-[14px] leading-[22px] text-on-surface-variant whitespace-pre-line">
                    {selectedProduct.description}
                  </p>
                )}

                {selectedProduct.externalUrl && (
                  <a
                    href={selectedProduct.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="self-start inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary hover:underline"
                  >
                    <span>Ver publicación original</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}

                {!isOut && (
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <span className="text-[13px] font-semibold text-on-surface">Cantidad</span>
                    <div className="inline-flex items-center gap-1.5 rounded-xl bg-surface-container border border-outline px-1.5 py-1">
                      <button
                        type="button"
                        onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                        aria-label="Disminuir cantidad"
                        className="p-1 text-on-surface-variant hover:text-primary cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-8 text-center text-[14px] font-bold tabular-nums text-on-surface">
                        {detailQty}
                      </span>
                      <button
                        type="button"
                        disabled={detailQty >= maxQty}
                        onClick={() => setDetailQty((q) => Math.min(maxQty, q + 1))}
                        aria-label="Aumentar cantidad"
                        className="p-1 text-on-surface-variant hover:text-primary disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                    <span className="text-[13px] text-on-surface-variant tabular-nums">
                      Total: <strong className="text-on-surface">{formatMxn(selectedProduct.priceMxn * detailQty)}</strong>
                    </span>
                  </div>
                )}

                <div className="pt-4 border-t border-outline-variant flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleWishlist(selectedProduct)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border text-[13px] font-semibold cursor-pointer transition-colors ${
                      inWishlist
                        ? 'bg-primary-container border-primary text-primary'
                        : 'border-outline text-on-surface hover:border-primary hover:text-primary'
                    }`}
                  >
                    <Heart
                      className={`w-4 h-4 ${inWishlist ? 'fill-current' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{inWishlist ? 'En lista de deseos' : 'Lista de deseos'}</span>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isOut}
                      onClick={() => {
                        onRequestProduct(selectedProduct);
                        setSelectedProduct(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-outline text-[13px] font-semibold text-on-surface hover:border-primary disabled:opacity-40 cursor-pointer"
                    >
                      <span>{isSignedIn ? 'Pedir ahora' : 'Aceptar reglas'}</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      disabled={isOut}
                      onClick={() => {
                        addToCart(selectedProduct, detailQty);
                        setSelectedProduct(null);
                        setCartOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-primary text-on-primary text-[14px] font-semibold hover:opacity-95 disabled:opacity-40 cursor-pointer"
                    >
                      <ShoppingCart className="w-4 h-4" aria-hidden="true" />
                      <span>{isOut ? 'Agotado' : 'Agregar al carrito'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Cart & Wishlist Drawers */}
      <CartDrawer
        open={cartOpen}
        isSignedIn={isSignedIn}
        items={cartItems}
        onClose={() => setCartOpen(false)}
        onUpdateQty={updateCartQty}
        onRemoveItem={removeFromCart}
        onClearCart={clearCart}
        onCheckout={handleCheckout}
        onGoToLogin={onGoToLogin}
      />

      <WishlistDrawer
        open={wishlistOpen}
        products={wishlistProducts}
        onClose={() => setWishlistOpen(false)}
        onMoveToCart={handleMoveWishlistToCart}
        onMoveAllToCart={handleMoveAllWishlistToCart}
        onRemove={(id) => {
          const next = readWishlist().filter((x) => x !== id);
          writeWishlist(next);
          setWishlistIds(next);
        }}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[60] bg-surface-container-high border border-primary/40 text-on-surface px-4 py-2.5 rounded-full text-[13px] font-semibold shadow-lg whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );

  if (embedded) {
    return catalogBody;
  }

  return (
    <div className="min-h-screen bg-background text-on-background flex flex-col">
      <header className="w-full border-b border-outline-variant bg-surface sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <BrandMark
            brandName={config.brandName}
            logoUrl={config.brandLogoUrl}
            subtitle="Catálogo de pedidos"
            onClick={onBackToTerms}
          />

          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onBackToTerms}
              className="hidden md:inline-flex items-center gap-1 text-[13px] font-semibold text-on-surface-variant hover:text-primary whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Términos</span>
            </button>

            {listButtons}

            {isSignedIn ? (
              <button
                type="button"
                onClick={onGoToPortal}
                className="px-4 py-2 rounded-full bg-primary text-on-primary text-[13px] font-semibold whitespace-nowrap hover:opacity-95 cursor-pointer"
              >
                Mi cuenta
              </button>
            ) : (
              <button
                type="button"
                onClick={onGoToLogin}
                className="px-4 py-2 rounded-full bg-primary text-on-primary text-[13px] font-semibold whitespace-nowrap hover:opacity-95 cursor-pointer"
              >
                {config.loginLinkLabel}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8">
        {catalogBody}
      </main>

      <footer className="border-t border-outline-variant py-4 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3 text-[12px] text-on-surface-variant">
          <span>
            {config.brandName} · Pedidos internacionales y proxy
          </span>
          <button
            type="button"
            onClick={onOpenEditor}
            className="inline-flex items-center gap-1.5 text-on-surface-variant hover:text-primary font-semibold transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Entrar como editor</span>
          </button>
        </div>
      </footer>
    </div>
  );
}

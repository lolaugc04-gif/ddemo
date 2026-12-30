import { FormEvent, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  Eye,
  LogOut,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { ProductItem, SiteConfig } from '../data/siteConfig';
import {
  OrderRequest,
  OrderStatus,
  UserAccount,
  calculateEmsPenalty,
  formatDateEs,
  formatMxn,
  generateOrderCode,
} from '../utils/storage';
import { BrandMark } from './BrandMark';
import { CatalogView } from './CatalogView';
import {
  PaymentReceiptsPanel,
  ProfileAddressesCard,
  ShipmentRequestPanel,
} from './PortalLogisticsPanels';

type PortalTab = 'resumen' | 'catalogo' | 'pedidos' | 'envios' | 'ems' | 'reglas';

interface PortalViewProps {
  config: SiteConfig;
  account: UserAccount;
  isDemoClient?: boolean;
  onResetDemoClient?: () => void;
  onExitDemoClient?: () => void;
  onUpdateAccount: (updated: UserAccount) => void;
  onOpenEditor: () => void;
  onSignOut: () => void;
}

const STATUS_LABELS: Record<OrderStatus, string> = {
  pendiente: 'Pendiente de confirmar',
  confirmado: 'Confirmado',
  en_camino: 'En camino',
  cerrado: 'Cerrado',
  cedido: 'Espacio cedido',
};

const FILTER_OPTIONS: { id: 'todos' | OrderStatus; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'pendiente', label: 'Pendiente' },
  { id: 'confirmado', label: 'Confirmado' },
  { id: 'en_camino', label: 'En camino' },
  { id: 'cedido', label: 'Cedido' },
];

export function PortalView({
  config,
  account,
  isDemoClient = false,
  onResetDemoClient,
  onExitDemoClient,
  onUpdateAccount,
  onOpenEditor,
  onSignOut,
}: PortalViewProps) {
  const [activeTab, setActiveTab] = useState<PortalTab>('resumen');
  const [orderFilter, setOrderFilter] = useState<'todos' | OrderStatus>('todos');
  const [showNewOrderForm, setShowNewOrderForm] = useState(false);

  // New order form state
  const [productName, setProductName] = useState('');
  const [store, setStore] = useState<string>(config.proxyStores[0] ?? 'Weverse Shop');
  const [productUrl, setProductUrl] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [estimatedMxn, setEstimatedMxn] = useState('');
  const [paymentMode, setPaymentMode] = useState<'completo' | 'apartado'>('apartado');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Transfer ("Ceder espacio" - Rule 6) modal/panel state
  const [transferOrderId, setTransferOrderId] = useState<string | null>(null);
  const [recipientName, setRecipientName] = useState('');
  const [recipientContact, setRecipientContact] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [transferError, setTransferError] = useState<string | null>(null);

  // EMS calculator state (Rule 2)
  const [emsAmount, setEmsAmount] = useState('450');
  const [daysSinceNotice, setDaysSinceNotice] = useState('3');

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'todos') return account.orders;
    return account.orders.filter((o) => o.status === orderFilter);
  }, [account.orders, orderFilter]);

  const activeOrdersCount = useMemo(
    () => account.orders.filter((o) => o.status !== 'cerrado' && o.status !== 'cedido').length,
    [account.orders]
  );

  const totalEstimatedMxn = useMemo(
    () =>
      account.orders
        .filter((o) => o.status !== 'cedido')
        .reduce((sum, o) => sum + o.estimatedMxn * o.quantity, 0),
    [account.orders]
  );

  const emsParsed = Math.max(0, Number.parseFloat(emsAmount) || 0);
  const daysParsed = Math.max(0, Number.parseInt(daysSinceNotice, 10) || 0);
  const emsCalc = calculateEmsPenalty(
    daysParsed,
    config.emsSettings.graceDays,
    config.emsSettings.dailyPenaltyMxn,
    config.emsSettings.stockThresholdDays
  );
  const emsTotalMxn = emsParsed + emsCalc.penaltyMxn;

  const handleCreateOrder = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (productName.trim().length < 3) {
      setFormError('Describe el producto o álbum que deseas solicitar.');
      return;
    }

    const parsedAmount = Number.parseFloat(estimatedMxn);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Ingresa un monto estimado mayor a $0 MXN.');
      return;
    }

    const qty = Math.max(1, Math.min(99, Math.floor(quantity) || 1));
    const newOrder: OrderRequest = {
      id: `ord_${Date.now()}`,
      masterlistCode: generateOrderCode(),
      productName: productName.trim(),
      store,
      productUrl: productUrl.trim() || undefined,
      quantity: qty,
      estimatedMxn: parsedAmount,
      paymentMode,
      status: 'pendiente',
      notes: notes.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    onUpdateAccount({
      ...account,
      orders: [newOrder, ...account.orders],
    });

    setProductName('');
    setProductUrl('');
    setQuantity(1);
    setEstimatedMxn('');
    setNotes('');
    setShowNewOrderForm(false);
    setActiveTab('pedidos');
    setOrderFilter('todos');
  };

  const handleRemovePendingOrder = (orderId: string) => {
    onUpdateAccount({
      ...account,
      orders: account.orders.filter((o) => o.id !== orderId),
    });
  };

  const handleConfirmTransfer = (e: FormEvent) => {
    e.preventDefault();
    setTransferError(null);

    if (!transferOrderId) return;
    if (recipientName.trim().length < 3) {
      setTransferError('Ingresa el nombre completo de la persona que tomará el espacio.');
      return;
    }
    if (recipientContact.trim().length < 5) {
      setTransferError('Ingresa el WhatsApp o usuario de contacto de la nueva persona.');
      return;
    }

    onUpdateAccount({
      ...account,
      orders: account.orders.map((order) =>
        order.id === transferOrderId
          ? {
              ...order,
              status: 'cedido',
              transfer: {
                recipientName: recipientName.trim(),
                recipientContact: recipientContact.trim(),
                note: transferNote.trim() || undefined,
                requestedAt: new Date().toISOString(),
              },
            }
          : order
      ),
    });

    setTransferOrderId(null);
    setRecipientName('');
    setRecipientContact('');
    setTransferNote('');
  };

  return (
    <div className="min-h-screen bg-background text-on-background flex flex-col">
      {/* Persistent Demo Client Banner */}
      {isDemoClient && (
        <div
          role="alert"
          className="sticky top-0 z-50 w-full bg-warning-container border-b border-outline text-on-warning-container px-4 sm:px-6 py-2.5"
        >
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <div className="flex items-center gap-2 font-semibold min-w-0">
              <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Modo prueba Cliente — Estás probando la tienda como clienta. Ningún pedido ni pago es real.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onResetDemoClient && (
                <button
                  type="button"
                  onClick={onResetDemoClient}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface border border-outline text-[12px] font-semibold text-on-surface hover:bg-surface-container cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Restablecer prueba</span>
                </button>
              )}
              {onExitDemoClient && (
                <button
                  type="button"
                  onClick={onExitDemoClient}
                  className="px-3 py-1 rounded-full bg-primary text-on-primary text-[12px] font-semibold hover:opacity-95 cursor-pointer"
                >
                  Salir / Crear cuenta real
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Clean 3-zone Top Bar */}
      <header className="w-full border-b border-outline-variant bg-surface">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <BrandMark
            brandName={config.brandName}
            logoUrl={config.brandLogoUrl}
            subtitle={isDemoClient ? `DEMO · ${account.masterlistId}` : `Masterlist ${account.masterlistId}`}
            onClick={() => setActiveTab('resumen')}
          />

          <nav aria-label="Navegación del portal" className="hidden md:flex items-center gap-6">
            {(
              [
                { id: 'resumen', label: 'Resumen' },
                { id: 'catalogo', label: 'Catálogo' },
                { id: 'pedidos', label: 'Pedidos' },
                { id: 'envios', label: 'Envíos' },
                { id: 'ems', label: 'Pagos y EMS' },
                { id: 'reglas', label: 'Reglas' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`text-[14px] font-semibold whitespace-nowrap shrink-0 pb-1 border-b-2 transition-colors duration-150 cursor-pointer ${
                  activeTab === tab.id
                    ? 'text-primary border-primary'
                    : 'text-on-surface-variant border-transparent hover:text-on-surface'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={isDemoClient && onExitDemoClient ? onExitDemoClient : onSignOut}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-outline text-on-surface hover:border-primary hover:text-primary text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isDemoClient ? 'Salir de prueba' : 'Cerrar sesión'}</span>
          </button>
        </div>

        {/* Mobile navigation row */}
        <nav
          aria-label="Navegación móvil"
          className="md:hidden border-t border-outline-variant px-4 py-2 flex items-center gap-4 overflow-x-auto"
        >
          {(
            [
              { id: 'resumen', label: 'Resumen' },
              { id: 'catalogo', label: 'Catálogo' },
              { id: 'pedidos', label: 'Pedidos' },
              { id: 'envios', label: 'Envíos' },
              { id: 'ems', label: 'Pagos y EMS' },
              { id: 'reglas', label: 'Reglas' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`text-[13px] font-semibold whitespace-nowrap shrink-0 py-1 px-1 border-b-2 transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'text-primary border-primary'
                  : 'text-on-surface-variant border-transparent'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6">
        {activeTab === 'resumen' && (
          <>
            <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="flex flex-col gap-1">
                <h1 className="font-headline text-[24px] sm:text-[28px] leading-[32px] sm:leading-[36px] font-bold text-on-surface text-balance">
                  Hola, {account.fullName.split(' ')[0]}
                </h1>
                <p className="text-[14px] text-on-surface-variant">
                  {account.email} · WhatsApp {account.whatsapp}
                  {account.socialHandle ? ` · ${account.socialHandle}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('pedidos');
                  setShowNewOrderForm(true);
                }}
                className="self-start sm:self-auto inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-primary text-on-primary text-[14px] font-semibold whitespace-nowrap hover:opacity-95 transition-opacity cursor-pointer"
              >
                <Plus className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
                <span>Nuevo pedido proxy</span>
              </button>
            </section>

            <ProfileAddressesCard
              account={account}
              onDeleteAddress={(addrId) => {
                onUpdateAccount({
                  ...account,
                  savedAddresses: (account.savedAddresses || []).filter((a) => a.id !== addrId),
                });
              }}
              onSignOut={onSignOut}
            />

            {/* Summary KPI Strip */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-surface rounded-2xl border border-outline-variant p-5 flex flex-col gap-1">
                <span className="text-[12px] font-semibold text-on-surface-variant">
                  Pedidos activos
                </span>
                <span className="text-[28px] leading-[36px] font-bold text-on-surface tabular-nums">
                  {activeOrdersCount}
                </span>
                <span className="text-[12px] text-on-surface-variant">
                  Registrados en tu masterlist
                </span>
              </div>

              <div className="bg-surface rounded-2xl border border-outline-variant p-5 flex flex-col gap-1">
                <span className="text-[12px] font-semibold text-on-surface-variant">
                  Total estimado en pedidos
                </span>
                <span className="text-[28px] leading-[36px] font-bold text-on-surface tabular-nums">
                  {formatMxn(totalEstimatedMxn)}
                </span>
                <span className="text-[12px] text-on-surface-variant">
                  Sin incluir EMS ni aduana
                </span>
              </div>

              <div className="bg-surface rounded-2xl border border-outline-variant p-5 flex flex-col gap-1">
                <span className="text-[12px] font-semibold text-on-surface-variant">
                  Saldo a favor
                </span>
                <span className="text-[28px] leading-[36px] font-bold text-primary tabular-nums">
                  {formatMxn(account.saldoFavorMxn)}
                </span>
                <span className="text-[12px] text-on-surface-variant">
                  Canjeable vía DM (Regla 5)
                </span>
              </div>
            </section>

            {/* Recent Activity & Terms Verification */}
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[18px] font-semibold text-on-surface">
                    Solicitudes recientes
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('pedidos')}
                    className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline cursor-pointer"
                  >
                    <span>Ver todos</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                {account.orders.length === 0 ? (
                  <div className="bg-surface-container rounded-xl border border-outline-variant p-6 flex flex-col items-start gap-3">
                    <p className="text-[14px] text-on-surface-variant">
                      Aún no has registrado solicitudes de pedidos grupales o proxy en esta cuenta.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('pedidos');
                        setShowNewOrderForm(true);
                      }}
                      className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary hover:underline cursor-pointer"
                    >
                      <span>Registrar tu primer pedido</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-outline-variant">
                    {account.orders.slice(0, 4).map((order) => (
                      <div
                        key={order.id}
                        className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="flex flex-col">
                          <span className="text-[14px] font-semibold text-on-surface">
                            {order.productName}
                          </span>
                          <span className="text-[12px] text-on-surface-variant">
                            {order.masterlistCode} · {order.store} · {order.quantity} pza ·{' '}
                            {STATUS_LABELS[order.status]}
                          </span>
                        </div>
                        <span className="text-[14px] font-semibold text-on-surface tabular-nums whitespace-nowrap">
                          {formatMxn(order.estimatedMxn * order.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-4 justify-between">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-success">
                    <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <h2 className="text-[16px] font-semibold text-on-surface">
                      Políticas aceptadas
                    </h2>
                  </div>
                  <p className="text-[13px] leading-[19px] text-on-surface-variant">
                    Confirmaste las {config.terms.length} reglas de {config.brandName} el{' '}
                    <span className="text-on-surface font-semibold">
                      {formatDateEs(account.termsAcceptedAt)}
                    </span>
                    .
                  </p>
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('ems')}
                    className="w-full inline-flex items-center justify-between px-4 py-2.5 rounded-xl bg-surface-container border border-outline-variant hover:border-primary text-[13px] font-semibold text-on-surface transition-colors cursor-pointer"
                  >
                    <span>Calculadora de EMS</span>
                    <Calculator className="w-4 h-4 text-primary" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('reglas')}
                    className="w-full inline-flex items-center justify-between px-4 py-2.5 rounded-xl bg-surface-container border border-outline-variant hover:border-primary text-[13px] font-semibold text-on-surface transition-colors cursor-pointer"
                  >
                    <span>Consultar reglas completas</span>
                    <ArrowRight className="w-4 h-4 text-primary" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </section>
          </>
        )}

        {activeTab === 'catalogo' && (
          <CatalogView
            config={config}
            isSignedIn={true}
            demoClientMode={isDemoClient}
            embedded
            onRequestProduct={(product: ProductItem) => {
              const newOrder: OrderRequest = {
                id: `ord_${Date.now()}`,
                masterlistCode: generateOrderCode(),
                productName: product.title,
                store: product.store,
                productUrl: product.externalUrl,
                quantity: 1,
                estimatedMxn: product.priceMxn,
                paymentMode: 'apartado',
                status: 'pendiente',
                notes: product.deadline ? `Solicitado desde catálogo · Cierre ${product.deadline}` : 'Solicitado desde catálogo',
                createdAt: new Date().toISOString(),
              };
              onUpdateAccount({
                ...account,
                orders: [newOrder, ...account.orders],
              });
              setActiveTab('pedidos');
              setOrderFilter('todos');
            }}
            onCheckoutCart={(items, paymentMode) => {
              const now = Date.now();
              const newOrders: OrderRequest[] = items.map(({ product, quantity }, idx) => ({
                id: `ord_${now}_${idx}`,
                masterlistCode: generateOrderCode(),
                productName: product.title,
                store: product.store,
                productUrl: product.externalUrl,
                quantity,
                estimatedMxn: product.priceMxn * quantity,
                paymentMode,
                status: 'pendiente',
                notes: product.deadline
                  ? `Pedido desde carrito · Cierre ${product.deadline}`
                  : 'Pedido desde carrito',
                createdAt: new Date(now + idx).toISOString(),
              }));
              onUpdateAccount({
                ...account,
                orders: [...newOrders, ...account.orders],
              });
              setActiveTab('pedidos');
              setOrderFilter('todos');
            }}
            onBackToTerms={() => setActiveTab('resumen')}
            onGoToLogin={() => setActiveTab('resumen')}
            onGoToPortal={() => setActiveTab('resumen')}
            onOpenEditor={onOpenEditor}
          />
        )}

        {activeTab === 'pedidos' && (
          <section className="flex flex-col gap-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <h1 className="font-headline text-[24px] leading-[32px] font-bold text-on-surface">
                  Mis pedidos y solicitudes proxy
                </h1>
                <p className="text-[14px] text-on-surface-variant">
                  Recuerda: un pedido no se considera apartado hasta que la administración confirme la compra.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewOrderForm((prev) => !prev)}
                className="self-start sm:self-auto inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-primary text-on-primary text-[14px] font-semibold whitespace-nowrap hover:opacity-95 transition-opacity cursor-pointer"
              >
                {showNewOrderForm ? (
                  <>
                    <X className="w-4 h-4" aria-hidden="true" />
                    <span>Cerrar formulario</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
                    <span>Nuevo pedido</span>
                  </>
                )}
              </button>
            </div>

            {showNewOrderForm && (
              <form
                onSubmit={handleCreateOrder}
                noValidate
                className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-4"
              >
                <h2 className="text-[16px] font-semibold text-primary">
                  Registrar solicitud en masterlist
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="ord-name" className="text-[13px] font-semibold text-on-surface">
                      Producto o artículo
                    </label>
                    <input
                      id="ord-name"
                      type="text"
                      required
                      value={productName}
                      onChange={(e) => setProductName(e.target.value)}
                      placeholder="Ej. Álbum Stray Kids — Limited Ver."
                      className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="ord-store" className="text-[13px] font-semibold text-on-surface">
                      Tienda de origen
                    </label>
                    <select
                      id="ord-store"
                      value={store}
                      onChange={(e) => setStore(e.target.value)}
                      className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                    >
                      {config.proxyStores.map((s) => (
                        <option key={s} value={s} className="bg-surface text-on-surface">
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="ord-amount" className="text-[13px] font-semibold text-on-surface">
                      Monto estimado por pieza (MXN)
                    </label>
                    <input
                      id="ord-amount"
                      type="number"
                      min="1"
                      step="0.01"
                      required
                      value={estimatedMxn}
                      onChange={(e) => setEstimatedMxn(e.target.value)}
                      placeholder="Ej. 650"
                      className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface tabular-nums placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="ord-qty" className="text-[13px] font-semibold text-on-surface">
                        Cantidad
                      </label>
                      <input
                        id="ord-qty"
                        type="number"
                        min="1"
                        max="99"
                        value={quantity}
                        onChange={(e) => setQuantity(Number.parseInt(e.target.value, 10) || 1)}
                        className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="ord-mode" className="text-[13px] font-semibold text-on-surface">
                        Modalidad
                      </label>
                      <select
                        id="ord-mode"
                        value={paymentMode}
                        onChange={(e) => setPaymentMode(e.target.value as 'completo' | 'apartado')}
                        className="w-full rounded-xl bg-surface-container border border-outline px-3 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                      >
                        <option value="apartado" className="bg-surface text-on-surface">
                          Apartado
                        </option>
                        <option value="completo" className="bg-surface text-on-surface">
                          Completo
                        </option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="ord-url" className="text-[13px] font-semibold text-on-surface">
                      Enlace del producto <span className="font-normal text-on-surface-variant">(opcional)</span>
                    </label>
                    <input
                      id="ord-url"
                      type="url"
                      value={productUrl}
                      onChange={(e) => setProductUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="ord-notes" className="text-[13px] font-semibold text-on-surface">
                      Notas o versión <span className="font-normal text-on-surface-variant">(opcional)</span>
                    </label>
                    <input
                      id="ord-notes"
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ej. POB o preferencia de miembro"
                      className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                </div>

                {formError && (
                  <p
                    role="alert"
                    className="text-[13px] text-on-error-container bg-error-container border border-error/30 rounded-xl px-4 py-2"
                  >
                    {formError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowNewOrderForm(false)}
                    className="px-4 py-2 rounded-full border border-outline text-[13px] font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-full bg-primary text-on-primary text-[14px] font-semibold hover:opacity-95 transition-opacity cursor-pointer"
                  >
                    Guardar solicitud
                  </button>
                </div>
              </form>
            )}

            {/* Filter segmented control */}
            <div className="flex items-center gap-1 p-1 bg-surface rounded-xl border border-outline-variant w-fit max-w-full overflow-x-auto">
              {FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setOrderFilter(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    orderFilter === opt.id
                      ? 'bg-surface-container-high text-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Order list */}
            {filteredOrders.length === 0 ? (
              <div className="bg-surface rounded-2xl border border-outline-variant p-8 flex flex-col items-start gap-2">
                <p className="text-[15px] font-semibold text-on-surface">
                  No hay pedidos en esta vista
                </p>
                <p className="text-[13px] text-on-surface-variant">
                  Crea una solicitud nueva para llevar el control de tus compras en masterlist.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {filteredOrders.map((order) => (
                  <article
                    key={order.id}
                    className="bg-surface rounded-2xl border border-outline-variant p-5 flex flex-col gap-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex flex-col gap-1">
                        <h3 className="text-[16px] font-semibold text-on-surface">
                          {order.productName}
                        </h3>
                        <p className="text-[13px] text-on-surface-variant">
                          {order.masterlistCode} · {order.store} · {order.quantity} pza ·{' '}
                          {order.paymentMode === 'apartado' ? 'Apartado' : 'Pago completo'} ·{' '}
                          <span
                            className={
                              order.status === 'cedido'
                                ? 'text-warning font-semibold'
                                : 'text-primary font-semibold'
                            }
                          >
                            {STATUS_LABELS[order.status]}
                          </span>
                        </p>
                        {order.notes && (
                          <p className="text-[12px] text-on-surface-variant">{order.notes}</p>
                        )}
                      </div>

                      <div className="flex flex-col sm:items-end gap-0.5 shrink-0">
                        <span className="text-[16px] font-bold text-on-surface tabular-nums">
                          {formatMxn(order.estimatedMxn * order.quantity)}
                        </span>
                        <span className="text-[12px] text-on-surface-variant tabular-nums">
                          {formatMxn(order.estimatedMxn)} c/u
                        </span>
                      </div>
                    </div>

                    {order.transfer && (
                      <div className="bg-surface-container rounded-xl border border-outline-variant p-3 text-[12px] text-on-surface-variant">
                        Espacio cedido a{' '}
                        <strong className="text-on-surface font-semibold">
                          {order.transfer.recipientName}
                        </strong>{' '}
                        ({order.transfer.recipientContact}) el {formatDateEs(order.transfer.requestedAt)}.
                        Recuerda notificar a la administración; el envío permanece a nombre del titular en masterlist.
                      </div>
                    )}

                    <div className="pt-2 border-t border-outline-variant flex flex-wrap items-center justify-between gap-3 text-[12px] text-on-surface-variant">
                      <span>Solicitado el {formatDateEs(order.createdAt)}</span>
                      <div className="flex items-center gap-4">
                        {order.status !== 'cedido' && (
                          <button
                            type="button"
                            onClick={() => {
                              setTransferOrderId(order.id);
                              setTransferError(null);
                            }}
                            className="text-primary hover:underline font-semibold cursor-pointer"
                          >
                            Ceder espacio (Regla 6)
                          </button>
                        )}
                        {order.status === 'pendiente' && (
                          <button
                            type="button"
                            onClick={() => handleRemovePendingOrder(order.id)}
                            className="inline-flex items-center gap-1 text-error hover:underline font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Quitar borrador</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {/* Transfer Space Form Panel (Rule 6) */}
            {transferOrderId && (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="transfer-heading"
                className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
              >
                <form
                  onSubmit={handleConfirmTransfer}
                  className="w-full max-w-lg bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 id="transfer-heading" className="text-[18px] font-semibold text-on-surface">
                      Ceder espacio en pedido
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTransferOrderId(null)}
                      aria-label="Cerrar"
                      className="p-1 text-on-surface-variant hover:text-on-surface cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <p className="text-[13px] leading-[19px] text-on-surface-variant">
                    Solo se permite ceder espacios dentro del pedido y avisando antes a la administración. No hacemos tratos con terceros ni dividimos envíos.
                  </p>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="tr-name" className="text-[13px] font-semibold text-on-surface">
                      Nombre de quien recibe el espacio
                    </label>
                    <input
                      id="tr-name"
                      type="text"
                      required
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      placeholder="Nombre completo"
                      className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="tr-contact" className="text-[13px] font-semibold text-on-surface">
                      WhatsApp o usuario de contacto
                    </label>
                    <input
                      id="tr-contact"
                      type="text"
                      required
                      value={recipientContact}
                      onChange={(e) => setRecipientContact(e.target.value)}
                      placeholder="Ej. 55 9876 5432 o @usuario"
                      className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="tr-note" className="text-[13px] font-semibold text-on-surface">
                      Nota para la administración <span className="font-normal text-on-surface-variant">(opcional)</span>
                    </label>
                    <input
                      id="tr-note"
                      type="text"
                      value={transferNote}
                      onChange={(e) => setTransferNote(e.target.value)}
                      placeholder="Confirmación de aviso por DM"
                      className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                    />
                  </div>

                  {transferError && (
                    <p
                      role="alert"
                      className="text-[13px] text-on-error-container bg-error-container border border-error/30 rounded-xl px-4 py-2"
                    >
                      {transferError}
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setTransferOrderId(null)}
                      className="px-4 py-2 rounded-full border border-outline text-[13px] font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-full bg-primary text-on-primary text-[13px] font-semibold hover:opacity-95 cursor-pointer"
                    >
                      Registrar cesión
                    </button>
                  </div>
                </form>
              </div>
            )}
          </section>
        )}

        {activeTab === 'envios' && (
          <ShipmentRequestPanel
            account={account}
            demoClientMode={isDemoClient}
            onUpdateAccount={onUpdateAccount}
          />
        )}

        {activeTab === 'ems' && (
          <section className="flex flex-col gap-6">
            <div className="flex flex-col gap-1">
              <h1 className="font-headline text-[24px] leading-[32px] font-bold text-on-surface">
                Saldo a favor y calculadora EMS
              </h1>
              <p className="text-[14px] text-on-surface-variant">
                Estima tus cargos por retraso conforme a las reglas vigentes ({config.emsSettings.graceDays} días de plazo y multa de {formatMxn(config.emsSettings.dailyPenaltyMxn)} por día adicional).
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* EMS Late Fee Calculator */}
              <div className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-5">
                <h2 className="text-[18px] font-semibold text-primary">
                  Calculadora de EMS y parcialidades
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="ems-amount" className="text-[13px] font-semibold text-on-surface">
                      Monto EMS / aduana (MXN)
                    </label>
                    <input
                      id="ems-amount"
                      type="number"
                      min="0"
                      step="1"
                      value={emsAmount}
                      onChange={(e) => setEmsAmount(e.target.value)}
                      className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="ems-days" className="text-[13px] font-semibold text-on-surface">
                      Días desde el aviso de pago
                    </label>
                    <input
                      id="ems-days"
                      type="number"
                      min="0"
                      max="60"
                      step="1"
                      value={daysSinceNotice}
                      onChange={(e) => setDaysSinceNotice(e.target.value)}
                      className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                </div>

                <div className="bg-surface-container rounded-xl border border-outline-variant p-4 flex flex-col gap-2.5 text-[14px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-on-surface-variant">Plazo sin multa restante</span>
                    <span className="font-semibold text-on-surface tabular-nums">
                      {emsCalc.graceRemaining} {emsCalc.graceRemaining === 1 ? 'día' : 'días'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-on-surface-variant">Días de retraso</span>
                    <span className="font-semibold text-on-surface tabular-nums">
                      {emsCalc.overdueDays} {emsCalc.overdueDays === 1 ? 'día' : 'días'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-on-surface-variant">
                      Multa acumulada ({formatMxn(config.emsSettings.dailyPenaltyMxn)}/día)
                    </span>
                    <span
                      className={`font-semibold tabular-nums ${
                        emsCalc.penaltyMxn > 0 ? 'text-warning' : 'text-success'
                      }`}
                    >
                      {formatMxn(emsCalc.penaltyMxn)}
                    </span>
                  </div>
                  <div className="pt-2.5 border-t border-outline-variant flex items-center justify-between gap-2">
                    <span className="font-semibold text-on-surface">Total estimado a pagar</span>
                    <span className="text-[20px] font-bold text-primary tabular-nums">
                      {formatMxn(emsTotalMxn)}
                    </span>
                  </div>
                </div>

                {emsCalc.overdueDays === 0 ? (
                  <p className="text-[13px] text-on-success-container bg-success-container/60 border border-success/25 rounded-xl px-4 py-2.5">
                    Dentro de los {config.emsSettings.graceDays} días permitidos. No hay cargos por retraso.
                  </p>
                ) : (
                  <p className="text-[13px] text-on-warning-container bg-warning-container border border-warning/30 rounded-xl px-4 py-2.5">
                    Plazo vencido. Aplica multa de {formatMxn(config.emsSettings.dailyPenaltyMxn)} por día; tras {config.emsSettings.stockThresholdDays} días de retraso la mercancía pasa a stock sin derecho a reembolso.
                  </p>
                )}
              </div>

              {/* Saldo a Favor Info */}
              <div className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col justify-between gap-5">
                <div className="flex flex-col gap-3">
                  <h2 className="text-[18px] font-semibold text-primary">
                    Tu saldo a favor
                  </h2>
                  <p className="text-[36px] leading-[44px] font-bold text-on-surface tabular-nums">
                    {formatMxn(account.saldoFavorMxn)}
                  </p>
                  <p className="text-[13px] leading-[19px] text-on-surface-variant">
                    El saldo a favor aplica únicamente cuando un producto no pudo comprarse porque el seller no respondió o se agotó antes de la compra.
                  </p>
                  <ul className="list-disc pl-4 flex flex-col gap-1.5 text-[13px] leading-[18px] text-on-surface-variant marker:text-outline">
                    <li>Canjeable para otros productos, EMS, aduana o envíos domésticos vía DM.</li>
                    <li className="text-on-surface font-semibold">
                      Una vez registrado como saldo a favor, no aplica reembolso en efectivo.
                    </li>
                  </ul>
                </div>

                <div className="pt-4 border-t border-outline-variant text-[12px] text-on-surface-variant">
                  Identificador de masterlist:{' '}
                  <span className="text-on-surface font-semibold tabular-nums">
                    {account.masterlistId}
                  </span>
                </div>
              </div>
            </div>

            <PaymentReceiptsPanel config={config} account={account} demoClientMode={isDemoClient} />
          </section>
        )}

        {activeTab === 'reglas' && (
          <section className="flex flex-col gap-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-col gap-1">
                <h1 className="font-headline text-[24px] leading-[32px] font-bold text-on-surface">
                  Términos y Condiciones vigentes
                </h1>
                <p className="text-[14px] text-on-surface-variant">
                  Aceptados por {account.fullName} el {formatDateEs(account.termsAcceptedAt)} · Versión {account.termsVersion}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {config.terms.map((section) => (
                <article
                  key={section.id}
                  className="bg-surface-container rounded-xl border border-outline-variant p-4 flex flex-col gap-2"
                >
                  <h2 className="font-title text-[16px] leading-[24px] font-semibold text-primary">
                    {section.title}
                  </h2>
                  <ul className="flex flex-col gap-1.5 text-[13px] leading-[18px] font-body text-on-surface-variant list-disc pl-4 marker:text-outline">
                    {section.items.map((item, idx) => (
                      <li
                        key={idx}
                        className={
                          item.emphasis === 'strong'
                            ? 'text-on-surface font-semibold'
                            : undefined
                        }
                      >
                        {item.emphasis === 'fee' ? (
                          <>
                            {item.beforeFee}
                            <strong className="text-on-surface font-semibold tabular-nums">
                              {item.feeText}
                            </strong>
                            {item.afterFee}
                          </>
                        ) : (
                          item.text
                        )}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-outline-variant py-4 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3 text-[12px] text-on-surface-variant">
          <span>
            {config.brandName} · {isDemoClient ? 'Modo prueba Cliente (datos simulados)' : `Términos v${config.termsVersion}`}
          </span>
          {!isDemoClient && (
            <button
              type="button"
              onClick={onOpenEditor}
              className="inline-flex items-center gap-1.5 text-on-surface-variant hover:text-primary font-semibold transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Entrar como editor</span>
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}

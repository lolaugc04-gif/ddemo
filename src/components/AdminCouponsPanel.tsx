import { FormEvent, useState } from 'react';
import { Gift, Plus, Send, Ticket, Trash2 } from 'lucide-react';
import type { CouponItem, SiteConfig } from '../data/siteConfig';
import { UserAccount, formatCouponDiscount, formatMxn } from '../utils/storage';
import { apiAdminGrantCoupon } from '../services/api';

interface AdminCouponsPanelProps {
  config: SiteConfig;
  adminToken: string | null;
  onSaveConfig: (next: SiteConfig, msg?: string) => void;
  onAccountsUpdated?: (next: UserAccount[]) => void;
  onToast: (msg: string) => void;
}

export function AdminCouponsPanel({
  config,
  adminToken,
  onSaveConfig,
  onAccountsUpdated,
  onToast,
}: AdminCouponsPanelProps) {
  const coupons = config.coupons || [];

  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'fixed'>('percent');
  const [discountValue, setDiscountValue] = useState('10');
  const [minPurchaseMxn, setMinPurchaseMxn] = useState('0');
  const [expiresAt, setExpiresAt] = useState('');
  const [isWelcomeCoupon, setIsWelcomeCoupon] = useState(false);
  const [grantBusyId, setGrantBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleAddCoupon = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const normCode = code.trim().toUpperCase().replace(/\s+/g, '');
    const val = Number.parseFloat(discountValue);
    if (normCode.length < 3) {
      setError('Usa un código de al menos 3 caracteres.');
      return;
    }
    if (coupons.some((c) => c.code.toUpperCase() === normCode)) {
      setError('Ya existe un cupón con ese código.');
      return;
    }
    if (!Number.isFinite(val) || val <= 0) {
      setError('Ingresa un valor de descuento válido.');
      return;
    }
    if (discountType === 'percent' && val > 100) {
      setError('El porcentaje no puede ser mayor a 100%.');
      return;
    }

    const newCoupon: CouponItem = {
      id: `cpn_${Date.now()}`,
      code: normCode,
      title: title.trim() || `Cupón ${normCode}`,
      description: description.trim() || undefined,
      discountType,
      discountValue: val,
      minPurchaseMxn: Math.max(0, Number.parseFloat(minPurchaseMxn) || 0),
      expiresAt: expiresAt || undefined,
      active: true,
      isWelcomeCoupon,
    };

    onSaveConfig({ ...config, coupons: [newCoupon, ...coupons] }, `Cupón ${normCode} creado.`);
    setCode('');
    setTitle('');
    setDescription('');
    setDiscountValue('10');
    setMinPurchaseMxn('0');
    setExpiresAt('');
    setIsWelcomeCoupon(false);
  };

  const toggleActive = (id: string) => {
    onSaveConfig(
      {
        ...config,
        coupons: coupons.map((c) => (c.id === id ? { ...c, active: !c.active } : c)),
      },
      'Estado del cupón actualizado.'
    );
  };

  const toggleWelcome = (id: string) => {
    onSaveConfig(
      {
        ...config,
        coupons: coupons.map((c) =>
          c.id === id ? { ...c, isWelcomeCoupon: !c.isWelcomeCoupon } : c
        ),
      },
      'Cupón de bienvenida actualizado.'
    );
  };

  const removeCoupon = (id: string) => {
    onSaveConfig(
      { ...config, coupons: coupons.filter((c) => c.id !== id) },
      'Cupón eliminado.'
    );
  };

  const handleGrantToAll = async (coupon: CouponItem) => {
    if (!adminToken) {
      onToast('Inicia sesión como administrador en el servidor para regalar cupones.');
      return;
    }
    setGrantBusyId(coupon.id);
    try {
      const res = await apiAdminGrantCoupon(coupon, adminToken);
      if (!res.ok) {
        onToast(res.error || 'No se pudo enviar el cupón.');
        return;
      }
      if (res.accounts && onAccountsUpdated) {
        onAccountsUpdated(res.accounts);
      }
      onToast(
        res.grantedCount && res.grantedCount > 0
          ? `Cupón ${coupon.code} enviado a ${res.grantedCount} cliente(s).`
          : `Todos los clientes ya tenían el cupón ${coupon.code} disponible.`
      );
    } finally {
      setGrantBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <article className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-4">
        <div className="flex items-center gap-2.5">
          <Ticket className="w-5 h-5 text-primary" aria-hidden="true" />
          <div>
            <h2 className="text-[18px] font-semibold text-on-surface">Crear cupón</h2>
            <p className="text-[13px] text-on-surface-variant">
              Los cupones marcados como <strong>Bienvenida</strong> se entregan automáticamente cuando alguien se registra por primera vez.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddCoupon} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-on-surface">Código *</span>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Ej. BIENVENIDO10, PROMO50"
              className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] font-mono uppercase text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-on-surface">Nombre / Título *</span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Descuento de bienvenida"
              className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-on-surface">Tipo de descuento</span>
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as 'percent' | 'fixed')}
              className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] text-on-surface"
            >
              <option value="percent">Porcentaje (%)</option>
              <option value="fixed">Monto fijo (MXN)</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-on-surface">
              Valor ({discountType === 'percent' ? '%' : 'MXN'}) *
            </span>
            <input
              type="number"
              min="1"
              max={discountType === 'percent' ? '100' : undefined}
              step="1"
              required
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] text-on-surface tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-on-surface">Compra mínima (MXN)</span>
            <input
              type="number"
              min="0"
              step="1"
              value={minPurchaseMxn}
              onChange={(e) => setMinPurchaseMxn(e.target.value)}
              className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] text-on-surface tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-on-surface">Vigencia (opcional)</span>
            <input
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] text-on-surface"
            />
          </label>
          <label className="sm:col-span-2 flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-on-surface">Descripción (opcional)</span>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ej. Aplica en tu primer pedido grupal o proxy"
              className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] text-on-surface"
            />
          </label>
          <label className="sm:col-span-2 flex items-center gap-2.5 text-[13px] text-on-surface cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isWelcomeCoupon}
              onChange={(e) => setIsWelcomeCoupon(e.target.checked)}
              className="w-4 h-4 accent-primary rounded"
            />
            <span>Entregar automáticamente al registrarse por primera vez (cupón de bienvenida)</span>
          </label>

          {error && (
            <p className="sm:col-span-2 text-[12px] text-on-error-container bg-error-container border border-error/30 rounded-xl px-3.5 py-2">
              {error}
            </p>
          )}

          <div className="sm:col-span-2">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-primary text-on-primary text-[13px] font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Agregar cupón</span>
            </button>
          </div>
        </form>
      </article>

      <article className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-3">
        <h2 className="text-[16px] font-semibold text-on-surface">
          Cupones configurados ({coupons.length})
        </h2>

        {coupons.length === 0 ? (
          <p className="text-[13px] text-on-surface-variant">No hay cupones creados todavía.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {coupons.map((coupon) => (
              <div
                key={coupon.id}
                className="bg-surface-container rounded-xl border border-outline-variant p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="flex flex-col gap-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[14px] font-bold text-primary bg-primary-container px-2.5 py-0.5 rounded-lg">
                      {coupon.code}
                    </span>
                    <span className="text-[13px] font-bold text-on-surface">
                      {formatCouponDiscount(coupon)}
                    </span>
                    {coupon.isWelcomeCoupon && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-secondary-container text-on-primary-container text-[11px] font-semibold">
                        <Gift className="w-3 h-3" />
                        Bienvenida
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        coupon.active
                          ? 'bg-success-container text-success'
                          : 'bg-surface text-on-surface-variant'
                      }`}
                    >
                      {coupon.active ? 'Activo' : 'Pausado'}
                    </span>
                  </div>
                  <span className="text-[13px] font-semibold text-on-surface">{coupon.title}</span>
                  <span className="text-[12px] text-on-surface-variant">
                    {coupon.minPurchaseMxn ? `Mín. ${formatMxn(coupon.minPurchaseMxn)}` : 'Sin compra mínima'}
                    {coupon.expiresAt ? ` · Vence ${coupon.expiresAt}` : ' · Sin vencimiento'}
                    {coupon.description ? ` · ${coupon.description}` : ''}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={grantBusyId === coupon.id || !coupon.active}
                    onClick={() => handleGrantToAll(coupon)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary-container text-primary text-[12px] font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
                  >
                    <Send className="w-3 h-3" />
                    <span>{grantBusyId === coupon.id ? 'Enviando...' : 'Regalar a todos'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleWelcome(coupon.id)}
                    className="px-3 py-1.5 rounded-full border border-outline text-[12px] font-semibold text-on-surface hover:border-primary cursor-pointer"
                  >
                    {coupon.isWelcomeCoupon ? 'Quitar bienvenida' : 'Hacer bienvenida'}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleActive(coupon.id)}
                    className="px-3 py-1.5 rounded-full border border-outline text-[12px] font-semibold text-on-surface hover:border-primary cursor-pointer"
                  >
                    {coupon.active ? 'Pausar' : 'Activar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeCoupon(coupon.id)}
                    aria-label={`Eliminar cupón ${coupon.code}`}
                    className="p-1.5 text-on-surface-variant hover:text-error cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </article>
    </div>
  );
}

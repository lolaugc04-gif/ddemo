import { FormEvent, useState } from 'react';
import { Check, Copy, Gift, Ticket } from 'lucide-react';
import {
  UserAccount,
  UserCoupon,
  formatCouponDiscount,
  formatMxn,
} from '../utils/storage';
import { apiRedeemCoupon, getUserToken } from '../services/api';

interface MyCouponsPanelProps {
  account: UserAccount;
  onUpdateAccount: (updated: UserAccount) => void;
}

function isExpired(expiresAt?: string): boolean {
  if (!expiresAt) return false;
  const end = new Date(`${expiresAt}T23:59:59.999Z`).getTime();
  return Number.isFinite(end) && end < Date.now();
}

export function MyCouponsPanel({ account, onUpdateAccount }: MyCouponsPanelProps) {
  const coupons: UserCoupon[] = account.coupons || [];
  const [codeInput, setCodeInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const available = coupons.filter((c) => !c.used && !isExpired(c.expiresAt));
  const usedOrExpired = coupons.filter((c) => c.used || isExpired(c.expiresAt));

  const handleCopy = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleRedeem = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const token = getUserToken();
    if (!token) {
      setError('Vuelve a iniciar sesión para canjear tu cupón.');
      return;
    }
    const clean = codeInput.trim().toUpperCase();
    if (!clean) {
      setError('Ingresa un código de cupón.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRedeemCoupon(clean, token);
      if (!res.ok || !res.user) {
        setError(res.error || 'No se pudo canjear el cupón.');
        return;
      }
      onUpdateAccount(res.user);
      setCodeInput('');
      setSuccess(`¡Cupón ${clean} agregado a tu cuenta!`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <section className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-primary-container text-primary inline-flex items-center justify-center shrink-0">
            <Gift className="w-5 h-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="font-headline text-[22px] font-bold text-on-surface leading-tight">
              Mis cupones
            </h1>
            <p className="text-[13px] text-on-surface-variant">
              Aquí ves tus cupones disponibles (incluyendo tu cupón de bienvenida) y puedes aplicarlos al confirmar tu carrito.
            </p>
          </div>
        </div>

        <form onSubmit={handleRedeem} className="flex flex-wrap gap-2.5 pt-2 border-t border-outline-variant">
          <input
            type="text"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
            placeholder="¿Tienes un código? Escríbelo aquí"
            className="flex-1 min-w-[200px] rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] font-mono uppercase text-on-surface focus:outline-none focus:border-primary"
          />
          <button
            type="submit"
            disabled={busy || !codeInput.trim()}
            className="px-5 py-2.5 rounded-full bg-primary text-on-primary text-[13px] font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Validando...' : 'Canjear cupón'}
          </button>
        </form>

        {error && (
          <p role="alert" className="text-[13px] text-on-error-container bg-error-container border border-error/30 rounded-xl px-4 py-2">
            {error}
          </p>
        )}
        {success && (
          <p className="text-[13px] text-on-surface bg-success-container/50 border border-success/30 rounded-xl px-4 py-2">
            {success}
          </p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-[16px] font-semibold text-on-surface">
          Disponibles ({available.length})
        </h2>

        {available.length === 0 ? (
          <div className="bg-surface rounded-2xl border border-outline-variant p-8 text-center flex flex-col items-center gap-2">
            <Ticket className="w-6 h-6 text-on-surface-variant" aria-hidden="true" />
            <p className="text-[14px] font-semibold text-on-surface">
              No tienes cupones disponibles por ahora
            </p>
            <p className="text-[13px] text-on-surface-variant">
              Canjea un código arriba si tienes una promoción vigente.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {available.map((coupon) => (
              <article
                key={coupon.id}
                className="bg-surface rounded-2xl border border-primary/40 p-5 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-block px-2.5 py-0.5 rounded-full bg-primary-container text-primary text-[12px] font-bold">
                      {formatCouponDiscount(coupon)}
                    </span>
                    <h3 className="mt-2 text-[16px] font-bold text-on-surface">{coupon.title}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(coupon.id, coupon.code)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-surface-container border border-outline hover:border-primary text-[12px] font-semibold text-on-surface cursor-pointer shrink-0"
                  >
                    {copiedId === coupon.id ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5 text-primary" />}
                    <span>{copiedId === coupon.id ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>

                {coupon.description && (
                  <p className="text-[13px] text-on-surface-variant">{coupon.description}</p>
                )}

                <div className="mt-auto pt-3 border-t border-outline-variant flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span className="font-mono font-bold text-primary tracking-wide">{coupon.code}</span>
                  <span className="text-on-surface-variant">
                    {coupon.minPurchaseMxn ? `Compra mín. ${formatMxn(coupon.minPurchaseMxn)}` : 'Sin mínimo'}
                    {coupon.expiresAt ? ` · Vence ${coupon.expiresAt}` : ''}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {usedOrExpired.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <h2 className="text-[15px] font-semibold text-on-surface-variant">
            Usados o expirados ({usedOrExpired.length})
          </h2>
          <div className="flex flex-col gap-2">
            {usedOrExpired.map((coupon) => (
              <div
                key={coupon.id}
                className="bg-surface rounded-xl border border-outline-variant px-4 py-3 flex items-center justify-between gap-3 opacity-70"
              >
                <div className="min-w-0">
                  <span className="font-mono text-[13px] font-bold text-on-surface">{coupon.code}</span>
                  <span className="ml-2 text-[12px] text-on-surface-variant">
                    {formatCouponDiscount(coupon)} · {coupon.title}
                  </span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-surface-container text-[11px] font-semibold text-on-surface-variant shrink-0">
                  {coupon.used ? 'Usado' : 'Expirado'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

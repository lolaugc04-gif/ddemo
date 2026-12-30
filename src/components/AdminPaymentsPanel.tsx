import { FormEvent, useEffect, useState } from 'react';
import { CreditCard, FileText, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { PaymentAccount, SiteConfig } from '../data/siteConfig';
import { PaymentReceipt, ReceiptStatus, formatDateEs, formatMxn } from '../utils/storage';
import { apiAdminFetchReceipts, apiAdminUpdateReceiptStatus } from '../services/api';

interface AdminPaymentsPanelProps {
  config: SiteConfig;
  adminToken: string | null;
  readOnly?: boolean;
  demoReceipts?: PaymentReceipt[];
  onReadOnlyBlock?: () => void;
  onSaveConfig: (next: SiteConfig, msg?: string) => void;
  onToast: (msg: string) => void;
}

const RECEIPT_BADGE: Record<ReceiptStatus, string> = {
  pendiente: 'bg-warning-container text-warning',
  verificado: 'bg-success-container text-success',
  rechazado: 'bg-error-container text-on-error-container',
};

export function AdminPaymentsPanel({
  config,
  adminToken,
  readOnly = false,
  demoReceipts = [],
  onReadOnlyBlock,
  onSaveConfig,
  onToast,
}: AdminPaymentsPanelProps) {
  const accounts = config.paymentAccounts || [];
  const [bankName, setBankName] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [clabe, setClabe] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [instructions, setInstructions] = useState('');

  const [receipts, setReceipts] = useState<PaymentReceipt[]>(() => (readOnly ? demoReceipts : []));
  const [loadingReceipts, setLoadingReceipts] = useState(false);

  const refreshReceipts = async () => {
    if (readOnly) {
      setReceipts(demoReceipts);
      return;
    }
    if (!adminToken) return;
    setLoadingReceipts(true);
    try {
      const list = await apiAdminFetchReceipts(adminToken);
      setReceipts(list);
    } finally {
      setLoadingReceipts(false);
    }
  };

  useEffect(() => {
    refreshReceipts();
  }, [adminToken, readOnly]);

  const handleAddAccount = (e: FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onReadOnlyBlock?.();
      return;
    }
    if (!bankName.trim()) return;
    const nextAcc: PaymentAccount = {
      id: `bank_${Date.now()}`,
      bankName: bankName.trim(),
      accountHolder: accountHolder.trim(),
      clabe: clabe.trim() || undefined,
      accountNumber: accountNumber.trim() || undefined,
      instructions: instructions.trim() || undefined,
    };
    onSaveConfig(
      { ...config, paymentAccounts: [...accounts, nextAcc] },
      'Cuenta bancaria guardada.'
    );
    setBankName('');
    setAccountHolder('');
    setClabe('');
    setAccountNumber('');
    setInstructions('');
  };

  const handleRemoveAccount = (id: string) => {
    if (readOnly) {
      onReadOnlyBlock?.();
      return;
    }
    onSaveConfig(
      { ...config, paymentAccounts: accounts.filter((a) => a.id !== id) },
      'Cuenta eliminada.'
    );
  };

  const handleReceiptStatus = async (id: string, status: ReceiptStatus) => {
    if (readOnly) {
      onReadOnlyBlock?.();
      return;
    }
    if (!adminToken) return;
    const ok = await apiAdminUpdateReceiptStatus(id, status, adminToken);
    if (ok) {
      setReceipts((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
      onToast(`Comprobante marcado como ${status}.`);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Cuentas bancarias */}
      <article className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-4">
        <div className="flex items-center gap-2.5">
          <CreditCard className="w-5 h-5 text-primary" aria-hidden="true" />
          <div>
            <h2 className="text-[18px] font-semibold text-on-surface">
              Cuentas de pago (para transferencias)
            </h2>
            <p className="text-[13px] text-on-surface-variant">
              Estas cuentas aparecerán con botón de copiar arriba de «Subir Comprobante» en el portal de clientes.
            </p>
          </div>
        </div>

        {accounts.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className="bg-surface-container rounded-xl border border-outline-variant p-4 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 flex flex-col gap-0.5 text-[13px]">
                  <span className="font-bold text-primary">{acc.bankName}</span>
                  {acc.accountHolder && <span className="text-on-surface">{acc.accountHolder}</span>}
                  {acc.clabe && <span className="font-mono text-[12px] text-on-surface-variant break-all">CLABE: {acc.clabe}</span>}
                  {acc.accountNumber && (
                    <span className="font-mono text-[12px] text-on-surface-variant break-all">
                      Cuenta/Tarjeta: {acc.accountNumber}
                    </span>
                  )}
                  {acc.instructions && <span className="text-[12px] text-on-surface-variant">{acc.instructions}</span>}
                </div>
                <button
                  type="button"
                  disabled={readOnly}
                  onClick={() => handleRemoveAccount(acc.id)}
                  aria-label={`Eliminar ${acc.bankName}`}
                  className="p-1.5 text-on-surface-variant hover:text-error disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAddAccount} className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-outline-variant">
          <input
            type="text"
            required
            value={bankName}
            onChange={(e) => setBankName(e.target.value)}
            placeholder="Banco (ej. BBVA, Nu, Mercado Pago)"
            className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] text-on-surface"
          />
          <input
            type="text"
            value={accountHolder}
            onChange={(e) => setAccountHolder(e.target.value)}
            placeholder="Titular de la cuenta"
            className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] text-on-surface"
          />
          <input
            type="text"
            value={clabe}
            onChange={(e) => setClabe(e.target.value)}
            placeholder="CLABE interbancaria (18 dígitos)"
            className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] font-mono text-on-surface"
          />
          <input
            type="text"
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
            placeholder="Número de tarjeta / cuenta (opcional)"
            className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] font-mono text-on-surface"
          />
          <input
            type="text"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Instrucciones (ej. Concepto: tu nombre o folio GO)"
            className="sm:col-span-2 rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] text-on-surface"
          />
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={readOnly}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-primary text-on-primary text-[13px] font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{readOnly ? 'Solo lectura (invitado)' : 'Agregar cuenta de pago'}</span>
            </button>
          </div>
        </form>
      </article>

      {/* Comprobantes recibidos */}
      <article className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-primary" aria-hidden="true" />
            <h2 className="text-[18px] font-semibold text-on-surface">
              Comprobantes recibidos ({receipts.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={refreshReceipts}
            disabled={loadingReceipts}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-outline text-[12px] font-semibold text-on-surface hover:border-primary cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingReceipts ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>

        {receipts.length === 0 ? (
          <p className="text-[13px] text-on-surface-variant">
            Aún no hay comprobantes subidos por los clientes.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {receipts.map((rcpt) => (
              <div
                key={rcpt.id}
                className="bg-surface-container rounded-xl border border-outline-variant p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {rcpt.fileType.startsWith('image/') ? (
                    <a href={rcpt.fileDataUrl} target="_blank" rel="noopener noreferrer" className="shrink-0">
                      <img
                        src={rcpt.fileDataUrl}
                        alt={rcpt.fileName}
                        className="w-16 h-16 rounded-lg object-cover border border-outline-variant"
                      />
                    </a>
                  ) : (
                    <a
                      href={rcpt.fileDataUrl}
                      download={rcpt.fileName}
                      className="w-14 h-14 rounded-lg bg-surface border border-outline-variant inline-flex items-center justify-center text-primary shrink-0"
                    >
                      <FileText className="w-6 h-6" />
                    </a>
                  )}
                  <div className="min-w-0 flex flex-col gap-0.5">
                    <span className="text-[14px] font-bold text-on-surface tabular-nums">
                      {formatMxn(rcpt.amountMxn)} · {rcpt.clientName}{' '}
                      <span className="text-[12px] font-mono text-primary">({rcpt.masterlistId})</span>
                    </span>
                    <span className="text-[12px] text-on-surface-variant">
                      {rcpt.orderCode ? `Folio ${rcpt.orderCode} · ` : ''}
                      {rcpt.method} · {formatDateEs(rcpt.createdAt)}
                    </span>
                    {rcpt.notes && (
                      <span className="text-[12px] text-on-surface-variant">Nota: {rcpt.notes}</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${RECEIPT_BADGE[rcpt.status]}`}>
                    {rcpt.status}
                  </span>
                  <select
                    value={rcpt.status}
                    disabled={readOnly}
                    onChange={(e) => handleReceiptStatus(rcpt.id, e.target.value as ReceiptStatus)}
                    className="rounded-lg bg-surface border border-outline px-2.5 py-1.5 text-[12px] text-on-surface disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <option value="pendiente">En revisión</option>
                    <option value="verificado">Verificado</option>
                    <option value="rechazado">Rechazado</option>
                  </select>
                </div>
              </div>
            ))}
          </div>
        )}
      </article>
    </div>
  );
}

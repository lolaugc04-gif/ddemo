import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  CreditCard,
  FileText,
  LogOut,
  MapPin,
  Paperclip,
  Send,
  Trash2,
  Truck,
  Upload,
} from 'lucide-react';
import type { SiteConfig } from '../data/siteConfig';
import type { ShipmentItem } from '../data/adminData';
import {
  PaymentReceipt,
  ReceiptStatus,
  ShippingAddress,
  UserAccount,
  formatDateEs,
  formatMxn,
  formatShippingAddress,
} from '../utils/storage';
import {
  apiFetchMyReceipts,
  apiFetchMyShipments,
  apiRequestShipment,
  apiUploadReceipt,
  getUserToken,
} from '../services/api';
import {
  loadDemoClientReceipts,
  loadDemoClientShipments,
  saveDemoClientReceipts,
  saveDemoClientShipments,
} from '../data/demoClientData';

const TRANSIT_LINE_OPTIONS = [
  'Línea 1 (Rosa)',
  'Línea 2 (Azul)',
  'Línea 3 (Verde olivo)',
  'Línea 7 (Naranja)',
  'Metrobús',
  'Otro',
] as const;

const SHIPMENT_STATUS_LABELS: Record<ShipmentItem['status'], string> = {
  por_cotizar: 'Por cotizar',
  etiqueta_lista: 'Guía lista',
  en_transito: 'En tránsito',
  entregado: 'Entregado',
};

const RECEIPT_STATUS_META: Record<ReceiptStatus, { label: string; className: string }> = {
  pendiente: { label: 'En revisión', className: 'bg-warning-container text-warning' },
  verificado: { label: 'Verificado', className: 'bg-success-container text-success' },
  rechazado: { label: 'Rechazado', className: 'bg-error-container text-on-error-container' },
};

async function compressFileToDataUrl(file: File): Promise<{ dataUrl: string; type: string }> {
  if (file.type === 'application/pdf') {
    if (file.size > 850 * 1024) {
      throw new Error('El PDF debe pesar máximo 850 KB.');
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ dataUrl: String(reader.result || ''), type: file.type });
      reader.onerror = () => reject(new Error('No se pudo leer el archivo PDF.'));
      reader.readAsDataURL(file);
    });
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: String(reader.result || ''), type: file.type || 'image/jpeg' });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.78);
        resolve({ dataUrl: compressed, type: 'image/jpeg' });
      };
      img.onerror = () => reject(new Error('No se pudo procesar la imagen seleccionada.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(file);
  });
}

// ==================== 1. Profile & Saved Addresses (NO + Agregar dirección) ====================
export function ProfileAddressesCard({
  account,
  onDeleteAddress,
  onSignOut,
}: {
  account: UserAccount;
  onDeleteAddress: (addrId: string) => void;
  onSignOut: () => void;
}) {
  const savedAddresses = account.savedAddresses || [];

  return (
    <section className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant">
        <div>
          <h2 className="text-[18px] font-semibold text-on-surface">
            Mi Perfil y Direcciones
          </h2>
          <p className="text-[13px] text-on-surface-variant">
            {account.fullName} · Masterlist {account.masterlistId} · {account.email} · {account.whatsapp}
          </p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-outline text-on-surface hover:border-primary hover:text-primary text-[13px] font-semibold whitespace-nowrap cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Cerrar sesión</span>
        </button>
      </div>

      {savedAddresses.length === 0 ? (
        <p className="text-[13px] text-on-surface-variant">
          Aún no tienes direcciones guardadas. Puedes guardar una directamente al solicitar tu envío en la pestaña <strong>Envíos</strong>.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {savedAddresses.map((addr) => (
            <div
              key={addr.id}
              className="bg-surface-container rounded-xl border border-outline-variant p-3.5 flex items-start justify-between gap-2"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <MapPin className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0 flex flex-col gap-0.5">
                  <span className="text-[13px] font-semibold text-on-surface truncate">
                    {addr.label || addr.fullName}
                  </span>
                  <span className="text-[12px] text-on-surface-variant">
                    {addr.fullName} · {addr.phone}
                  </span>
                  <span className="text-[12px] text-on-surface-variant leading-snug">
                    {formatShippingAddress(addr)}
                  </span>
                  {addr.references && (
                    <span className="text-[11px] text-on-surface-variant/80">
                      Ref: {addr.references}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onDeleteAddress(addr.id)}
                aria-label="Eliminar dirección guardada"
                className="p-1 text-on-surface-variant hover:text-error shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// ==================== 2. Solicita tu envío ====================
export function ShipmentRequestPanel({
  account,
  onUpdateAccount,
  demoClientMode = false,
}: {
  account: UserAccount;
  onUpdateAccount: (updated: UserAccount) => void;
  demoClientMode?: boolean;
}) {
  const savedAddresses = account.savedAddresses || [];
  const [shipments, setShipments] = useState<ShipmentItem[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>(savedAddresses[0]?.id || 'new');

  const [deliveryType, setDeliveryType] = useState<'paqueteria_privada' | 'correos' | 'entrega_personal'>('paqueteria_privada');
  const [privateCarrier, setPrivateCarrier] = useState<'DHL' | 'Estafeta' | 'FedEx'>('DHL');
  const [transitLineOption, setTransitLineOption] = useState<string>(TRANSIT_LINE_OPTIONS[0]);
  const [customTransitLine, setCustomTransitLine] = useState('');

  const [label, setLabel] = useState('');
  const [fullName, setFullName] = useState(savedAddresses[0]?.fullName || account.fullName);
  const [phone, setPhone] = useState(savedAddresses[0]?.phone || account.whatsapp);
  const [street, setStreet] = useState(savedAddresses[0]?.street || '');
  const [neighborhood, setNeighborhood] = useState(savedAddresses[0]?.neighborhood || '');
  const [cityState, setCityState] = useState(savedAddresses[0]?.cityState || '');
  const [postalCode, setPostalCode] = useState(savedAddresses[0]?.postalCode || '');
  const [references, setReferences] = useState(savedAddresses[0]?.references || '');
  const [notes, setNotes] = useState('');
  const [saveAddress, setSaveAddress] = useState(savedAddresses.length === 0);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (demoClientMode) {
      setShipments(loadDemoClientShipments());
      return;
    }
    const token = getUserToken();
    if (!token) return;
    apiFetchMyShipments(token).then(setShipments);
  }, [demoClientMode]);

  const applySavedAddress = (addrId: string) => {
    setSelectedAddressId(addrId);
    if (addrId === 'new') {
      setLabel('');
      setFullName(account.fullName);
      setPhone(account.whatsapp);
      setStreet('');
      setNeighborhood('');
      setCityState('');
      setPostalCode('');
      setReferences('');
      setSaveAddress(true);
      return;
    }
    const found = savedAddresses.find((a) => a.id === addrId);
    if (found) {
      setLabel(found.label || '');
      setFullName(found.fullName);
      setPhone(found.phone);
      setStreet(found.street);
      setNeighborhood(found.neighborhood);
      setCityState(found.cityState);
      setPostalCode(found.postalCode);
      setReferences(found.references || '');
      setSaveAddress(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const finalTransitLine =
      deliveryType === 'entrega_personal'
        ? transitLineOption === 'Otro'
          ? customTransitLine.trim()
          : transitLineOption
        : '';

    if (deliveryType === 'entrega_personal' && transitLineOption === 'Otro' && !finalTransitLine) {
      setError('Escribe la línea y estación de entrega personal (ej. Línea Azul, estación Ermita).');
      return;
    }

    if (deliveryType !== 'entrega_personal') {
      if (
        !fullName.trim() ||
        !phone.trim() ||
        !street.trim() ||
        !neighborhood.trim() ||
        !cityState.trim() ||
        !postalCode.trim()
      ) {
        setError('Completa nombre, teléfono, calle y número, colonia, ciudad/estado y código postal.');
        return;
      }
    }

    if (demoClientMode) {
      const carrierLabel =
        deliveryType === 'paqueteria_privada'
          ? `Paquetería privada (${privateCarrier})`
          : deliveryType === 'entrega_personal'
            ? `Entrega personal · ${finalTransitLine}`
            : 'Correos de México';
      const formattedDest =
        deliveryType === 'entrega_personal'
          ? `Entrega personal — ${finalTransitLine}`
          : [street.trim(), neighborhood.trim() ? `Col. ${neighborhood.trim()}` : '', cityState.trim(), postalCode.trim() ? `CP ${postalCode.trim()}` : '']
              .filter(Boolean)
              .join(', ');
      const demoShipment: ShipmentItem = {
        id: `demo_cli_ship_${Date.now()}`,
        code: `#DEMO-ENV-${String(shipments.length + 1).padStart(2, '0')}`,
        clientName: fullName.trim(),
        masterlistId: account.masterlistId,
        destination: formattedDest,
        carrier: carrierLabel,
        weightKg: 1.0,
        trackingCode: '',
        status: 'por_cotizar',
        notes: notes.trim() || undefined,
        deliveryType,
        privateCarrier: deliveryType === 'paqueteria_privada' ? privateCarrier : undefined,
        transitLine: deliveryType === 'entrega_personal' ? finalTransitLine : undefined,
        shippingPhone: phone.trim(),
        shippingReferences: references.trim() || undefined,
        createdAt: new Date().toISOString(),
      };
      const nextList = [demoShipment, ...shipments];
      setShipments(nextList);
      saveDemoClientShipments(nextList);
      if (saveAddress && deliveryType !== 'entrega_personal' && street.trim()) {
        const newAddr: ShippingAddress = {
          id: `demo_cli_addr_${Date.now()}`,
          label: label.trim() || neighborhood.trim() || cityState.trim(),
          fullName: fullName.trim(),
          phone: phone.trim(),
          street: street.trim(),
          neighborhood: neighborhood.trim(),
          cityState: cityState.trim(),
          postalCode: postalCode.trim(),
          references: references.trim() || undefined,
          createdAt: new Date().toISOString(),
        };
        onUpdateAccount({
          ...account,
          savedAddresses: [newAddr, ...savedAddresses].slice(0, 10),
        });
      }
      setNotes('');
      setCustomTransitLine('');
      setSuccess(`Envío de prueba ${demoShipment.code} simulado localmente (no se envió a producción).`);
      return;
    }

    const token = getUserToken();
    if (!token) {
      setError('Vuelve a iniciar sesión para enviar tu solicitud.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequestShipment(
        {
          deliveryType,
          privateCarrier: deliveryType === 'paqueteria_privada' ? privateCarrier : undefined,
          transitLine: deliveryType === 'entrega_personal' ? finalTransitLine : undefined,
          notes: notes.trim() || undefined,
          saveAddress: saveAddress && deliveryType !== 'entrega_personal',
          address: {
            label: label.trim() || undefined,
            fullName: fullName.trim(),
            phone: phone.trim(),
            street: street.trim(),
            neighborhood: neighborhood.trim(),
            cityState: cityState.trim(),
            postalCode: postalCode.trim(),
            references: references.trim() || undefined,
          },
        },
        token
      );
      if (!res.ok || !res.shipment) {
        setError(res.error || 'No se pudo enviar tu solicitud.');
        return;
      }
      setShipments((prev) => [res.shipment!, ...prev]);
      if (res.user) {
        onUpdateAccount(res.user);
      }
      setNotes('');
      setCustomTransitLine('');
      setSuccess(`Solicitud ${res.shipment.code} enviada correctamente. Te avisaremos con tu cotización.`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-5">
        <div className="flex items-center gap-3 pb-3 border-b border-outline-variant">
          <span className="w-10 h-10 rounded-xl bg-primary-container text-primary inline-flex items-center justify-center shrink-0">
            <Truck className="w-5 h-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="font-headline text-[22px] font-bold text-on-surface leading-tight">
              Solicita tu envío
            </h1>
            <p className="text-[13px] text-on-surface-variant">
              Elige tu paquetería o entrega personal y captura tus datos completos de envío.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          {/* Tipo de envío */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-on-surface">Tipo de envío</span>
              <select
                value={deliveryType}
                onChange={(e) =>
                  setDeliveryType(e.target.value as 'paqueteria_privada' | 'correos' | 'entrega_personal')
                }
                className="rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary"
              >
                <option value="paqueteria_privada">Paquetería Privada</option>
                <option value="correos">Correos de México</option>
                <option value="entrega_personal">Entrega personal</option>
              </select>
            </label>

            {deliveryType === 'paqueteria_privada' && (
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-on-surface">
                  Selecciona paquetería privada
                </span>
                <select
                  value={privateCarrier}
                  onChange={(e) => setPrivateCarrier(e.target.value as 'DHL' | 'Estafeta' | 'FedEx')}
                  className="rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary"
                >
                  <option value="DHL">DHL</option>
                  <option value="Estafeta">Estafeta</option>
                  <option value="FedEx">FedEx</option>
                </select>
              </label>
            )}

            {deliveryType === 'entrega_personal' && (
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-on-surface">
                  Línea / transporte
                </span>
                <select
                  value={transitLineOption}
                  onChange={(e) => setTransitLineOption(e.target.value)}
                  className="rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary"
                >
                  {TRANSIT_LINE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {deliveryType === 'entrega_personal' && transitLineOption === 'Otro' && (
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-on-surface">
                Especifica línea y estación *
              </span>
              <input
                type="text"
                required
                value={customTransitLine}
                onChange={(e) => setCustomTransitLine(e.target.value)}
                placeholder="Ej. Línea Azul, estación Ermita"
                className="rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary"
              />
            </label>
          )}

          {/* Direcciones guardadas */}
          {deliveryType !== 'entrega_personal' && savedAddresses.length > 0 && (
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-on-surface">
                Usar dirección guardada
              </span>
              <select
                value={selectedAddressId}
                onChange={(e) => applySavedAddress(e.target.value)}
                className="rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary"
              >
                {savedAddresses.map((addr) => (
                  <option key={addr.id} value={addr.id}>
                    {addr.label || addr.fullName} — {formatShippingAddress(addr)}
                  </option>
                ))}
                <option value="new">+ Capturar una dirección nueva</option>
              </select>
            </label>
          )}

          {/* Formulario completo de dirección */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-on-surface">Nombre completo *</span>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nombre de quien recibe"
                className="rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-on-surface">Teléfono *</span>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10 dígitos"
                className="rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary"
              />
            </label>

            {deliveryType !== 'entrega_personal' && (
              <>
                <label className="flex flex-col gap-1.5 sm:col-span-2">
                  <span className="text-[13px] font-semibold text-on-surface">Calle y número *</span>
                  <input
                    type="text"
                    required
                    value={street}
                    onChange={(e) => setStreet(e.target.value)}
                    placeholder="Calle, número exterior e interior"
                    className="rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-semibold text-on-surface">Colonia *</span>
                  <input
                    type="text"
                    required
                    value={neighborhood}
                    onChange={(e) => setNeighborhood(e.target.value)}
                    placeholder="Ej. Del Valle"
                    className="rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-semibold text-on-surface">Ciudad / Estado *</span>
                  <input
                    type="text"
                    required
                    value={cityState}
                    onChange={(e) => setCityState(e.target.value)}
                    placeholder="Ej. CDMX, Benito Juárez"
                    className="rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-semibold text-on-surface">Código Postal (CP) *</span>
                  <input
                    type="text"
                    required
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="Ej. 03100"
                    className="rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-semibold text-on-surface">
                    Nombre para guardar (opcional)
                  </span>
                  <input
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Ej. Casa, Oficina"
                    className="rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary"
                  />
                </label>

                <label className="flex flex-col gap-1.5 sm:col-span-2">
                  <span className="text-[13px] font-semibold text-on-surface">Referencias</span>
                  <input
                    type="text"
                    value={references}
                    onChange={(e) => setReferences(e.target.value)}
                    placeholder="Color de fachada, entre calles, horario de recepción..."
                    className="rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary"
                  />
                </label>

                <label className="sm:col-span-2 flex items-center gap-2.5 text-[13px] text-on-surface cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={saveAddress}
                    onChange={(e) => setSaveAddress(e.target.checked)}
                    className="w-4 h-4 accent-primary rounded"
                  />
                  <span>Guardar esta dirección para futuros envíos</span>
                </label>
              </>
            )}

            <label className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-[13px] font-semibold text-on-surface">
                Notas o pedidos a consolidar (opcional)
              </span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej. Incluir GO-1024 y GO-1035"
                className="rounded-xl bg-surface-container border border-outline px-3.5 py-2 text-[14px] text-on-surface focus:outline-none focus:border-primary resize-y"
              />
            </label>
          </div>

          {error && (
            <p role="alert" className="text-[13px] text-on-error-container bg-error-container border border-error/30 rounded-xl px-4 py-2.5">
              {error}
            </p>
          )}
          {success && (
            <p className="text-[13px] text-on-surface bg-success-container/50 border border-success/30 rounded-xl px-4 py-2.5">
              {success}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="self-start inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-on-primary text-[14px] font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>{submitting ? 'Enviando solicitud...' : 'Enviar solicitud de envío'}</span>
          </button>
        </form>
      </section>

      {/* Historial de envíos */}
      <section className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-3">
        <h2 className="text-[16px] font-semibold text-on-surface">Mis solicitudes de envío</h2>
        {shipments.length === 0 ? (
          <p className="text-[13px] text-on-surface-variant">
            Todavía no has solicitado envíos desde tu cuenta.
          </p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {shipments.map((s) => (
              <div
                key={s.id}
                className="bg-surface-container rounded-xl border border-outline-variant p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex flex-col gap-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[13px] font-bold text-primary">{s.code}</span>
                    <span className="text-[12px] font-semibold text-on-surface">{s.carrier}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-surface border border-outline-variant text-on-surface-variant">
                      {SHIPMENT_STATUS_LABELS[s.status]}
                    </span>
                  </div>
                  <span className="text-[12px] text-on-surface-variant truncate">{s.destination}</span>
                  {s.trackingCode && (
                    <span className="text-[12px] font-mono text-on-surface">Guía: {s.trackingCode}</span>
                  )}
                </div>
                {s.quoteMxn !== undefined && (
                  <span className="text-[15px] font-bold text-on-surface tabular-nums shrink-0">
                    {formatMxn(s.quoteMxn)}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// ==================== 3. Cuentas de pago y Subir Comprobante ====================
export function PaymentReceiptsPanel({
  config,
  account,
  demoClientMode = false,
}: {
  config: SiteConfig;
  account: UserAccount;
  demoClientMode?: boolean;
}) {
  const paymentAccounts = config.paymentAccounts || [];
  const [receipts, setReceipts] = useState<PaymentReceipt[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [orderCode, setOrderCode] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('Transferencia SPEI');
  const [notes, setNotes] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileType, setFileType] = useState('');
  const [fileDataUrl, setFileDataUrl] = useState('');
  const [fileBusy, setFileBusy] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (demoClientMode) {
      setReceipts(loadDemoClientReceipts());
      return;
    }
    const token = getUserToken();
    if (!token) return;
    apiFetchMyReceipts(token).then(setReceipts);
  }, [demoClientMode]);

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFileBusy(true);
    try {
      const processed = await compressFileToDataUrl(file);
      setFileName(file.name);
      setFileType(processed.type);
      setFileDataUrl(processed.dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el archivo.');
    } finally {
      setFileBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const parsedAmount = Number.parseFloat(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Ingresa un monto válido mayor a $0.');
      return;
    }
    if (!fileDataUrl) {
      setError('Adjunta la imagen o PDF de tu comprobante de pago.');
      return;
    }

    if (demoClientMode) {
      const demoReceipt: PaymentReceipt = {
        id: `demo_cli_rcpt_${Date.now()}`,
        userId: account.id,
        masterlistId: account.masterlistId,
        clientName: account.fullName,
        clientEmail: account.email,
        orderCode: orderCode.trim() || '',
        amountMxn: parsedAmount,
        method,
        notes: notes.trim() || '',
        fileName: fileName || 'comprobante-demo',
        fileType: fileType || 'image/jpeg',
        fileDataUrl,
        status: 'pendiente',
        createdAt: new Date().toISOString(),
      };
      const next = [demoReceipt, ...receipts];
      setReceipts(next);
      saveDemoClientReceipts(next);
      setAmount('');
      setNotes('');
      setFileName('');
      setFileType('');
      setFileDataUrl('');
      setSuccess('Comprobante simulado en modo prueba. Ningún pago real fue enviado.');
      return;
    }

    const token = getUserToken();
    if (!token) {
      setError('Vuelve a iniciar sesión para subir comprobantes.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiUploadReceipt(
        {
          orderCode: orderCode.trim() || undefined,
          amountMxn: parsedAmount,
          method,
          notes: notes.trim() || undefined,
          fileName: fileName || 'comprobante',
          fileType: fileType || 'image/jpeg',
          fileDataUrl,
        },
        token
      );
      if (!res.ok || !res.receipt) {
        setError(res.error || 'No se pudo subir el comprobante.');
        return;
      }
      setReceipts((prev) => [res.receipt!, ...prev]);
      setAmount('');
      setNotes('');
      setFileName('');
      setFileType('');
      setFileDataUrl('');
      setSuccess('Comprobante enviado correctamente. Quedará en revisión por el equipo.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Cuentas bancarias / de pago */}
      <section className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-4">
        <div className="flex items-center gap-2.5">
          <CreditCard className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
          <h2 className="text-[18px] font-semibold text-on-surface">
            Cuentas de pago para transferir
          </h2>
        </div>

        {paymentAccounts.length === 0 ? (
          <p className="text-[13px] text-on-surface-variant">
            Aún no hay cuentas bancarias configuradas. El administrador puede agregarlas en <strong>Admin Panel → Configuración → Cuentas de pago</strong>.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {paymentAccounts.map((acc) => (
              <div
                key={acc.id}
                className="bg-surface-container rounded-xl border border-outline-variant p-4 flex flex-col gap-2"
              >
                <div>
                  <span className="text-[14px] font-bold text-primary">{acc.bankName}</span>
                  {acc.accountHolder && (
                    <p className="text-[12px] text-on-surface-variant">Titular: {acc.accountHolder}</p>
                  )}
                </div>

                {acc.clabe && (
                  <div className="flex items-center justify-between gap-2 bg-surface rounded-lg border border-outline-variant px-3 py-1.5">
                    <div className="min-w-0">
                      <span className="block text-[10px] uppercase tracking-wider text-on-surface-variant">CLABE</span>
                      <span className="font-mono text-[13px] text-on-surface break-all">{acc.clabe}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(`${acc.id}_clabe`, acc.clabe!)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary-container text-primary text-[11px] font-semibold shrink-0 cursor-pointer"
                    >
                      {copiedId === `${acc.id}_clabe` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedId === `${acc.id}_clabe` ? 'Copiado' : 'Copiar'}</span>
                    </button>
                  </div>
                )}

                {acc.accountNumber && (
                  <div className="flex items-center justify-between gap-2 bg-surface rounded-lg border border-outline-variant px-3 py-1.5">
                    <div className="min-w-0">
                      <span className="block text-[10px] uppercase tracking-wider text-on-surface-variant">
                        Cuenta / Tarjeta
                      </span>
                      <span className="font-mono text-[13px] text-on-surface break-all">{acc.accountNumber}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(`${acc.id}_num`, acc.accountNumber!)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary-container text-primary text-[11px] font-semibold shrink-0 cursor-pointer"
                    >
                      {copiedId === `${acc.id}_num` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedId === `${acc.id}_num` ? 'Copiado' : 'Copiar'}</span>
                    </button>
                  </div>
                )}

                {acc.instructions && (
                  <p className="text-[12px] text-on-surface-variant">{acc.instructions}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Subir comprobante */}
      <section className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-4">
        <div className="flex items-center gap-2.5">
          <Upload className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
          <h2 className="text-[18px] font-semibold text-on-surface">Subir Comprobante</h2>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-on-surface">Monto pagado (MXN) *</span>
            <input
              type="number"
              step="0.01"
              min="1"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Ej. 650.00"
              className="rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-on-surface">Pedido o folio (opcional)</span>
            <select
              value={orderCode}
              onChange={(e) => setOrderCode(e.target.value)}
              className="rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="">Abono general / Saldo</option>
              {account.orders.map((ord) => (
                <option key={ord.id} value={ord.masterlistCode}>
                  {ord.masterlistCode} — {ord.productName}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-on-surface">Método de pago</span>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="Transferencia SPEI">Transferencia SPEI</option>
              <option value="Depósito OXXO / Practicaja">Depósito OXXO / Practicaja</option>
              <option value="PayPal">PayPal</option>
              <option value="Otro">Otro</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-on-surface">
              Imagen o PDF del comprobante *
            </span>
            <label className="flex items-center justify-center gap-2 rounded-xl bg-surface-container border border-dashed border-outline hover:border-primary px-3.5 py-2.5 text-[13px] font-semibold text-on-surface cursor-pointer">
              <Paperclip className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
              <span className="truncate">
                {fileBusy ? 'Procesando...' : fileName || 'Adjuntar captura o PDF'}
              </span>
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </label>

          {fileDataUrl && (
            <div className="sm:col-span-2 bg-surface-container rounded-xl border border-outline-variant p-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {fileType.startsWith('image/') ? (
                  <img
                    src={fileDataUrl}
                    alt="Vista previa del comprobante"
                    className="w-16 h-16 object-cover rounded-lg border border-outline-variant shrink-0"
                  />
                ) : (
                  <span className="w-12 h-12 rounded-lg bg-surface inline-flex items-center justify-center text-primary shrink-0">
                    <FileText className="w-6 h-6" />
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-on-surface truncate">{fileName}</p>
                  <p className="text-[11px] text-on-surface-variant">Listo para enviar</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFileName('');
                  setFileType('');
                  setFileDataUrl('');
                }}
                className="text-[12px] font-semibold text-error hover:underline shrink-0 cursor-pointer"
              >
                Quitar
              </button>
            </div>
          )}

          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-[13px] font-semibold text-on-surface">
              Referencia o notas (opcional)
            </span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Clave de rastreo o concepto"
              className="rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary"
            />
          </label>

          {error && (
            <p role="alert" className="sm:col-span-2 text-[13px] text-on-error-container bg-error-container border border-error/30 rounded-xl px-4 py-2.5">
              {error}
            </p>
          )}
          {success && (
            <p className="sm:col-span-2 text-[13px] text-on-surface bg-success-container/50 border border-success/30 rounded-xl px-4 py-2.5">
              {success}
            </p>
          )}

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={submitting || fileBusy}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-primary text-on-primary text-[14px] font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>{submitting ? 'Enviando...' : 'Enviar comprobante'}</span>
            </button>
          </div>
        </form>

        {receipts.length > 0 && (
          <div className="pt-4 border-t border-outline-variant flex flex-col gap-2.5">
            <h3 className="text-[14px] font-semibold text-on-surface">Mis comprobantes enviados</h3>
            {receipts.map((rcpt) => {
              const meta = RECEIPT_STATUS_META[rcpt.status] || RECEIPT_STATUS_META.pendiente;
              return (
                <div
                  key={rcpt.id}
                  className="bg-surface-container rounded-xl border border-outline-variant p-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {rcpt.fileType.startsWith('image/') ? (
                      <img
                        src={rcpt.fileDataUrl}
                        alt={rcpt.fileName}
                        className="w-12 h-12 rounded-lg object-cover border border-outline-variant shrink-0"
                      />
                    ) : (
                      <FileText className="w-5 h-5 text-primary shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-on-surface tabular-nums">
                        {formatMxn(rcpt.amountMxn)} {rcpt.orderCode ? `· ${rcpt.orderCode}` : ''}
                      </p>
                      <p className="text-[11px] text-on-surface-variant truncate">
                        {rcpt.method} · {formatDateEs(rcpt.createdAt)}
                      </p>
                    </div>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${meta.className}`}>
                    {meta.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

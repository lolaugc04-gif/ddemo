export type ShipmentStatus = 'por_cotizar' | 'en_transito' | 'etiqueta_lista' | 'entregado';

export interface ShipmentItem {
  id: string;
  code: string;
  clientName: string;
  masterlistId: string;
  destination: string;
  carrier: string;
  weightKg: number;
  trackingCode: string;
  status: ShipmentStatus;
  quoteMxn?: number;
  notes?: string;
  deliveryType?: 'paqueteria_privada' | 'correos' | 'entrega_personal';
  privateCarrier?: 'DHL' | 'Estafeta' | 'FedEx';
  transitLine?: string;
  shippingPhone?: string;
  shippingReferences?: string;
  createdAt: string;
}

export type LockerStatus = 'en_bodega' | 'por_consolidar' | 'despachado';

export interface LockerItem {
  id: string;
  clientName: string;
  masterlistId: string;
  itemTitle: string;
  store: string;
  weightKg: number;
  storageDays: number;
  status: LockerStatus;
  arrivedAt: string;
}

export type QuoteStatus = 'pendiente' | 'enviada' | 'aceptada' | 'rechazada';

export interface QuoteItem {
  id: string;
  code: string;
  clientName: string;
  masterlistId: string;
  productTitle: string;
  store: string;
  productUrl?: string;
  amountMxn: number;
  status: QuoteStatus;
  createdAt: string;
}

export interface AdminOpsData {
  shipments: ShipmentItem[];
  lockers: LockerItem[];
  quotes: QuoteItem[];
}

const ADMIN_OPS_KEY = 'domodachi_shop_admin_ops_v1';

const DEFAULT_SHIPMENTS: ShipmentItem[] = [
  {
    id: 'ship_422',
    code: '#ENV-2026-422',
    clientName: 'Valeria Mendoza',
    masterlistId: 'DMD-8492',
    destination: 'CDMX, Benito Juárez',
    carrier: 'Paquetería privada',
    weightKg: 1.5,
    trackingCode: '',
    status: 'por_cotizar',
    createdAt: '2026-12-20T14:20:00.000Z',
  },
  {
    id: 'ship_419',
    code: '#ENV-2026-419',
    clientName: 'Valeria Mendoza',
    masterlistId: 'DMD-8492',
    destination: 'CDMX, Benito Juárez',
    carrier: 'DHL Express',
    weightKg: 2.15,
    trackingCode: 'DHL-7782910452',
    status: 'en_transito',
    quoteMxn: 680,
    createdAt: '2026-12-16T10:15:00.000Z',
  },
  {
    id: 'ship_415',
    code: '#ENV-2026-415',
    clientName: 'Camila Ortiz',
    masterlistId: 'DMD-7731',
    destination: 'Guadalajara, Jalisco',
    carrier: 'Correos de México',
    weightKg: 0.9,
    trackingCode: 'MX-908412511',
    status: 'etiqueta_lista',
    quoteMxn: 240,
    createdAt: '2026-12-14T16:40:00.000Z',
  },
];

export const DEFAULT_ADMIN_OPS: AdminOpsData = {
  shipments: DEFAULT_SHIPMENTS,
  lockers: [],
  quotes: [],
};

export function loadAdminOps(): AdminOpsData {
  try {
    const raw = localStorage.getItem(ADMIN_OPS_KEY);
    if (!raw) return DEFAULT_ADMIN_OPS;
    const parsed = JSON.parse(raw) as Partial<AdminOpsData>;
    return {
      shipments: Array.isArray(parsed.shipments) ? parsed.shipments : DEFAULT_SHIPMENTS,
      lockers: Array.isArray(parsed.lockers) ? parsed.lockers : [],
      quotes: Array.isArray(parsed.quotes) ? parsed.quotes : [],
    };
  } catch {
    return DEFAULT_ADMIN_OPS;
  }
}

export function saveAdminOps(data: AdminOpsData): void {
  try {
    localStorage.setItem(ADMIN_OPS_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage errors gracefully
  }
}

export function generateTrackingCode(carrier: string): string {
  const digits = String(Math.floor(100000000 + Math.random() * 899999999));
  const upper = carrier.toUpperCase();
  if (upper.includes('DHL')) return `DHL-${digits}`;
  if (upper.includes('FEDEX')) return `FX-${digits}`;
  if (upper.includes('ESTAFETA')) return `EST-${digits}`;
  if (upper.includes('CORREOS')) return `MX-${digits}`;
  return `DM-${digits}`;
}

export function generateShipmentCode(existingCount: number): string {
  const num = 423 + existingCount;
  return `#ENV-2026-${num}`;
}

export function generateQuoteCode(existingCount: number): string {
  return `#COT-${String(101 + existingCount).padStart(3, '0')}`;
}

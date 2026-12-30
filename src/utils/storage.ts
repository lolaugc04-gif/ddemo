export type OrderStatus = 'pendiente' | 'confirmado' | 'en_camino' | 'cerrado' | 'cedido';

export interface TransferRecord {
  recipientName: string;
  recipientContact: string;
  requestedAt: string;
  note?: string;
}

export interface OrderRequest {
  id: string;
  masterlistCode: string;
  productName: string;
  store: string;
  productUrl?: string;
  quantity: number;
  estimatedMxn: number;
  paymentMode: 'completo' | 'apartado';
  status: OrderStatus;
  notes?: string;
  createdAt: string;
  emsPendingMxn?: number;
  emsDaysSinceNotice?: number;
  transfer?: TransferRecord;
}

export interface ShippingAddress {
  id: string;
  label?: string;
  fullName: string;
  phone: string;
  street: string;
  neighborhood: string;
  cityState: string;
  postalCode: string;
  references?: string;
  createdAt: string;
}

export type ReceiptStatus = 'pendiente' | 'verificado' | 'rechazado';

export interface PaymentReceipt {
  id: string;
  userId: string;
  masterlistId: string;
  clientName: string;
  clientEmail: string;
  orderCode?: string;
  amountMxn: number;
  method?: string;
  notes?: string;
  fileName: string;
  fileType: string;
  fileDataUrl: string;
  status: ReceiptStatus;
  createdAt: string;
}

export interface UserCoupon {
  id: string;
  code: string;
  title: string;
  description?: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minPurchaseMxn?: number;
  expiresAt?: string;
  used: boolean;
  usedAt?: string;
  grantedAt: string;
}

export interface UserAccount {
  id: string;
  masterlistId: string;
  fullName: string;
  email: string;
  whatsapp: string;
  socialHandle?: string;
  passwordHash: string;
  isMinorWithConsent: boolean;
  termsAcceptedAt: string;
  termsVersion: string;
  saldoFavorMxn: number;
  orders: OrderRequest[];
  savedAddresses?: ShippingAddress[];
  coupons?: UserCoupon[];
  createdAt: string;
}

export function formatCouponDiscount(coupon: Pick<UserCoupon, 'discountType' | 'discountValue'>): string {
  return coupon.discountType === 'percent'
    ? `${coupon.discountValue}% OFF`
    : `${formatMxn(coupon.discountValue)} OFF`;
}

export function calculateCouponDiscount(
  coupon: Pick<UserCoupon, 'discountType' | 'discountValue' | 'minPurchaseMxn'>,
  subtotal: number
): number {
  if (subtotal <= 0) return 0;
  if (coupon.minPurchaseMxn && subtotal < coupon.minPurchaseMxn) return 0;
  const raw =
    coupon.discountType === 'percent'
      ? subtotal * (Math.min(100, Math.max(0, coupon.discountValue)) / 100)
      : Math.max(0, coupon.discountValue);
  return Math.min(subtotal, Math.round(raw * 100) / 100);
}

export function formatShippingAddress(addr: ShippingAddress): string {
  const parts = [
    addr.street.trim(),
    addr.neighborhood.trim() ? `Col. ${addr.neighborhood.trim()}` : '',
    addr.cityState.trim(),
    addr.postalCode.trim() ? `CP ${addr.postalCode.trim()}` : '',
  ].filter(Boolean);
  return parts.join(', ');
}

const ACCOUNTS_KEY = 'domodachi_shop_accounts_v1';
const SESSION_KEY = 'domodachi_shop_session_v1';
const TERMS_DRAFT_KEY = 'domodachi_shop_terms_accepted_v1';

export async function hashPassword(password: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(`domodachi_v1:${password}`);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback non-empty digest if subtle crypto is unavailable in a restricted context
  let h = 2166136261;
  const input = `domodachi_v1:${password}`;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fb_${(h >>> 0).toString(16)}`;
}

export function loadAccounts(): UserAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAccounts(accounts: UserAccount[]): void {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getActiveSessionEmail(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

export function setActiveSessionEmail(email: string | null): void {
  try {
    if (email) {
      localStorage.setItem(SESSION_KEY, email.toLowerCase());
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function saveTermsAcceptedTimestamp(isoTimestamp: string): void {
  try {
    localStorage.setItem(TERMS_DRAFT_KEY, isoTimestamp);
  } catch {
    // Ignore storage errors
  }
}

export function getTermsAcceptedTimestamp(): string | null {
  try {
    return localStorage.getItem(TERMS_DRAFT_KEY);
  } catch {
    return null;
  }
}

export function generateMasterlistId(existingCount: number): string {
  const num = String(existingCount + 101).padStart(4, '0');
  const suffix = Math.random().toString(36).slice(2, 4).toUpperCase();
  return `DM-${num}-${suffix}`;
}

export function generateOrderCode(): string {
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `GO-${rand}`;
}

export function formatMxn(amount: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDateEs(iso: string): string {
  try {
    return new Intl.DateTimeFormat('es-MX', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function calculateEmsPenalty(
  daysSinceNotice: number,
  gracePeriod = 5,
  dailyPenaltyMxn = 15,
  stockThresholdDays = 7
): {
  graceRemaining: number;
  overdueDays: number;
  penaltyMxn: number;
  passesToStock: boolean;
} {
  const normalized = Math.max(0, Math.floor(Number.isFinite(daysSinceNotice) ? daysSinceNotice : 0));
  const safeGrace = Math.max(0, Math.floor(gracePeriod));
  const safeDaily = Math.max(0, dailyPenaltyMxn);
  const safeThreshold = Math.max(1, Math.floor(stockThresholdDays));
  const graceRemaining = Math.max(0, safeGrace - normalized);
  const overdueDays = Math.max(0, normalized - safeGrace);
  const penaltyMxn = overdueDays * safeDaily;
  return {
    graceRemaining,
    overdueDays,
    penaltyMxn,
    passesToStock: overdueDays >= safeThreshold,
  };
}

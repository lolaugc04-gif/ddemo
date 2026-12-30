import { PROXY_STORES, TERM_SECTIONS, TERMS_VERSION, TermSection } from './terms';
import { hashPassword } from '../utils/storage';

export interface SiteThemeConfig {
  primary: string;
  onPrimary: string;
  background: string;
  surface: string;
  surfaceContainer: string;
}

export interface EmsSettingsConfig {
  graceDays: number;
  dailyPenaltyMxn: number;
  stockThresholdDays: number;
}

export type ProductStatus = 'disponible' | 'preorden' | 'agotado' | 'borrador';

export interface ProductItem {
  id: string;
  title: string;
  category: string;
  store: string;
  priceMxn: number;
  slotsAvailable: number;
  status: ProductStatus;
  imageUrl?: string;
  description: string;
  deadline?: string;
  externalUrl?: string;
  publishedAt: string;
}

export interface EditorAccount {
  name: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

export interface CouponItem {
  id: string;
  code: string;
  title: string;
  description?: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minPurchaseMxn?: number;
  expiresAt?: string;
  active: boolean;
  isWelcomeCoupon?: boolean;
}

export interface PaymentAccount {
  id: string;
  bankName: string;
  accountHolder: string;
  clabe?: string;
  accountNumber?: string;
  instructions?: string;
}

export interface SiteConfig {
  brandName: string;
  brandLogoUrl?: string;
  termsStepLabel: string;
  loginLinkLabel: string;
  termsHeadline: string;
  termsSubtitle: string;
  termsCheckboxLabel: string;
  termsCtaLabel: string;
  termsVersion: string;
  registerStepLabel: string;
  registerHeadline: string;
  registerSubtitle: string;
  loginStepLabel: string;
  loginHeadline: string;
  loginSubtitle: string;
  catalogTitle: string;
  catalogSubtitle: string;
  theme: SiteThemeConfig;
  terms: TermSection[];
  proxyStores: string[];
  emsSettings: EmsSettingsConfig;
  products: ProductItem[];
  paymentAccounts: PaymentAccount[];
  coupons: CouponItem[];
  updatedAt: string;
}

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  brandName: 'DOMODACHI SHOP',
  brandLogoUrl: '',
  termsStepLabel: 'Paso 1 de 2 · Términos y Condiciones',
  loginLinkLabel: 'Ya tengo cuenta',
  termsHeadline: 'Antes de crear tu cuenta, lee nuestras reglas',
  termsSubtitle:
    'Para garantizar una experiencia segura y transparente en pedidos internacionales y proxy, es indispensable aceptar estas políticas.',
  termsCheckboxLabel:
    'Confirmo que leí y acepto todos los Términos y Condiciones de DOMODACHI SHOP.',
  termsCtaLabel: 'Aceptar y continuar al registro',
  termsVersion: TERMS_VERSION,
  registerStepLabel: 'Paso 2 de 2 · Registro de cuenta',
  registerHeadline: 'Completa tus datos para la masterlist',
  registerSubtitle:
    'Todo artículo adquirido en pedidos grupales o proxy se registra y envía únicamente a la persona titular de esta cuenta.',
  loginStepLabel: 'Acceso a tu cuenta',
  loginHeadline: 'Iniciar sesión',
  loginSubtitle: 'Consulta tus pedidos grupales, tu saldo a favor y el estado de EMS.',
  catalogTitle: 'Catálogo y pedidos abiertos',
  catalogSubtitle:
    'Explora los artículos publicados y solicita tu espacio antes del cierre de cada pedido.',
  theme: {
    primary: '#F279AE',
    onPrimary: '#1A0A12',
    background: '#121013',
    surface: '#1B171D',
    surfaceContainer: '#281922',
  },
  terms: TERM_SECTIONS.map((section) => ({
    ...section,
    items: section.items.map((item) => ({ ...item })),
  })),
  proxyStores: [...PROXY_STORES],
  emsSettings: {
    graceDays: 5,
    dailyPenaltyMxn: 15,
    stockThresholdDays: 7,
  },
  products: [],
  paymentAccounts: [],
  coupons: [
    {
      id: 'cpn_welcome_default',
      code: 'BIENVENIDO10',
      title: 'Cupón de bienvenida',
      description: '10% de descuento en tu primer pedido al registrarte en DOMODACHI SHOP.',
      discountType: 'percent',
      discountValue: 10,
      minPurchaseMxn: 0,
      active: true,
      isWelcomeCoupon: true,
    },
  ],
  updatedAt: new Date().toISOString(),
};

const SITE_CONFIG_KEY = 'domodachi_shop_site_config_v1';
const EDITOR_ACCOUNT_KEY = 'domodachi_shop_editor_account_v1';
const EDITOR_SESSION_KEY = 'domodachi_shop_editor_session_v1';

function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value);
}

function normalizeProduct(raw: unknown, idx: number): ProductItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<ProductItem>;
  if (typeof p.title !== 'string' || !p.title.trim()) return null;
  const allowedStatuses: ProductStatus[] = ['disponible', 'preorden', 'agotado', 'borrador'];
  const status = allowedStatuses.includes(p.status as ProductStatus)
    ? (p.status as ProductStatus)
    : 'disponible';
  return {
    id: typeof p.id === 'string' && p.id.trim() ? p.id : `prod_${Date.now()}_${idx}`,
    title: p.title.trim(),
    category: typeof p.category === 'string' && p.category.trim() ? p.category.trim() : 'General',
    store: typeof p.store === 'string' && p.store.trim() ? p.store.trim() : 'Weverse Shop',
    priceMxn: typeof p.priceMxn === 'number' && Number.isFinite(p.priceMxn) ? Math.max(0, p.priceMxn) : 0,
    slotsAvailable:
      typeof p.slotsAvailable === 'number' && Number.isFinite(p.slotsAvailable)
        ? Math.max(0, Math.floor(p.slotsAvailable))
        : 0,
    status,
    imageUrl: typeof p.imageUrl === 'string' ? p.imageUrl.trim() : undefined,
    description: typeof p.description === 'string' ? p.description : '',
    deadline: typeof p.deadline === 'string' ? p.deadline : undefined,
    externalUrl: typeof p.externalUrl === 'string' ? p.externalUrl : undefined,
    publishedAt: typeof p.publishedAt === 'string' ? p.publishedAt : new Date().toISOString(),
  };
}

export function normalizeSiteConfig(raw: Partial<SiteConfig> | null | undefined): SiteConfig {
  const base = DEFAULT_SITE_CONFIG;
  if (!raw || typeof raw !== 'object') return base;

  const theme: SiteThemeConfig = {
    primary: isHexColor(raw.theme?.primary) ? raw.theme.primary : base.theme.primary,
    onPrimary: isHexColor(raw.theme?.onPrimary) ? raw.theme.onPrimary : base.theme.onPrimary,
    background: isHexColor(raw.theme?.background) ? raw.theme.background : base.theme.background,
    surface: isHexColor(raw.theme?.surface) ? raw.theme.surface : base.theme.surface,
    surfaceContainer: isHexColor(raw.theme?.surfaceContainer)
      ? raw.theme.surfaceContainer
      : base.theme.surfaceContainer,
  };

  const terms =
    Array.isArray(raw.terms) && raw.terms.length > 0
      ? raw.terms
          .filter((s) => s && typeof s.title === 'string' && Array.isArray(s.items))
          .map((s, idx) => ({
            id: typeof s.id === 'string' && s.id.trim() ? s.id : `rule_${idx + 1}`,
            title: s.title,
            items: s.items.map((item) => ({
              text: typeof item.text === 'string' ? item.text : '',
              emphasis: item.emphasis,
              beforeFee: item.beforeFee,
              feeText: item.feeText,
              afterFee: item.afterFee,
            })),
          }))
      : base.terms.map((section) => ({
          ...section,
          items: section.items.map((item) => ({ ...item })),
        }));

  const proxyStores =
    Array.isArray(raw.proxyStores) && raw.proxyStores.length > 0
      ? raw.proxyStores.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      : [...base.proxyStores];

  const emsSettings: EmsSettingsConfig = {
    graceDays:
      typeof raw.emsSettings?.graceDays === 'number' && raw.emsSettings.graceDays >= 0
        ? Math.floor(raw.emsSettings.graceDays)
        : base.emsSettings.graceDays,
    dailyPenaltyMxn:
      typeof raw.emsSettings?.dailyPenaltyMxn === 'number' && raw.emsSettings.dailyPenaltyMxn >= 0
        ? raw.emsSettings.dailyPenaltyMxn
        : base.emsSettings.dailyPenaltyMxn,
    stockThresholdDays:
      typeof raw.emsSettings?.stockThresholdDays === 'number' &&
      raw.emsSettings.stockThresholdDays >= 1
        ? Math.floor(raw.emsSettings.stockThresholdDays)
        : base.emsSettings.stockThresholdDays,
  };

  const products = Array.isArray(raw.products)
    ? raw.products.map(normalizeProduct).filter((p): p is ProductItem => p !== null)
    : [];

  const paymentAccounts: PaymentAccount[] = Array.isArray(raw.paymentAccounts)
    ? raw.paymentAccounts
        .filter((acc) => acc && typeof acc.bankName === 'string' && acc.bankName.trim())
        .map((acc, idx) => ({
          id: typeof acc.id === 'string' && acc.id.trim() ? acc.id : `bank_${Date.now()}_${idx}`,
          bankName: acc.bankName.trim(),
          accountHolder: typeof acc.accountHolder === 'string' ? acc.accountHolder.trim() : '',
          clabe: typeof acc.clabe === 'string' ? acc.clabe.trim() : '',
          accountNumber: typeof acc.accountNumber === 'string' ? acc.accountNumber.trim() : '',
          instructions: typeof acc.instructions === 'string' ? acc.instructions.trim() : '',
        }))
    : [];

  const coupons: CouponItem[] = Array.isArray(raw.coupons)
    ? raw.coupons
        .filter((c) => c && typeof c.code === 'string' && c.code.trim())
        .map((c, idx) => ({
          id: typeof c.id === 'string' && c.id.trim() ? c.id : `cpn_${Date.now()}_${idx}`,
          code: c.code.trim().toUpperCase(),
          title: typeof c.title === 'string' && c.title.trim() ? c.title.trim() : c.code.trim().toUpperCase(),
          description: typeof c.description === 'string' ? c.description.trim() : '',
          discountType: c.discountType === 'fixed' ? 'fixed' : 'percent',
          discountValue:
            typeof c.discountValue === 'number' && Number.isFinite(c.discountValue)
              ? Math.max(1, c.discountValue)
              : 10,
          minPurchaseMxn:
            typeof c.minPurchaseMxn === 'number' && Number.isFinite(c.minPurchaseMxn)
              ? Math.max(0, c.minPurchaseMxn)
              : 0,
          expiresAt: typeof c.expiresAt === 'string' && c.expiresAt.trim() ? c.expiresAt.trim() : undefined,
          active: c.active !== false,
          isWelcomeCoupon: Boolean(c.isWelcomeCoupon),
        }))
    : base.coupons.map((c) => ({ ...c }));

  return {
    brandName:
      typeof raw.brandName === 'string' && raw.brandName.trim() ? raw.brandName : base.brandName,
    brandLogoUrl: typeof raw.brandLogoUrl === 'string' ? raw.brandLogoUrl.trim() : '',
    termsStepLabel: typeof raw.termsStepLabel === 'string' ? raw.termsStepLabel : base.termsStepLabel,
    loginLinkLabel: typeof raw.loginLinkLabel === 'string' ? raw.loginLinkLabel : base.loginLinkLabel,
    termsHeadline: typeof raw.termsHeadline === 'string' ? raw.termsHeadline : base.termsHeadline,
    termsSubtitle: typeof raw.termsSubtitle === 'string' ? raw.termsSubtitle : base.termsSubtitle,
    termsCheckboxLabel:
      typeof raw.termsCheckboxLabel === 'string' ? raw.termsCheckboxLabel : base.termsCheckboxLabel,
    termsCtaLabel: typeof raw.termsCtaLabel === 'string' ? raw.termsCtaLabel : base.termsCtaLabel,
    termsVersion: typeof raw.termsVersion === 'string' ? raw.termsVersion : base.termsVersion,
    registerStepLabel:
      typeof raw.registerStepLabel === 'string' ? raw.registerStepLabel : base.registerStepLabel,
    registerHeadline:
      typeof raw.registerHeadline === 'string' ? raw.registerHeadline : base.registerHeadline,
    registerSubtitle:
      typeof raw.registerSubtitle === 'string' ? raw.registerSubtitle : base.registerSubtitle,
    loginStepLabel: typeof raw.loginStepLabel === 'string' ? raw.loginStepLabel : base.loginStepLabel,
    loginHeadline: typeof raw.loginHeadline === 'string' ? raw.loginHeadline : base.loginHeadline,
    loginSubtitle: typeof raw.loginSubtitle === 'string' ? raw.loginSubtitle : base.loginSubtitle,
    catalogTitle: typeof raw.catalogTitle === 'string' ? raw.catalogTitle : base.catalogTitle,
    catalogSubtitle:
      typeof raw.catalogSubtitle === 'string' ? raw.catalogSubtitle : base.catalogSubtitle,
    theme,
    terms,
    proxyStores,
    emsSettings,
    products,
    paymentAccounts,
    coupons,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
  };
}

export function loadSiteConfig(): SiteConfig {
  try {
    const raw = localStorage.getItem(SITE_CONFIG_KEY);
    if (!raw) return DEFAULT_SITE_CONFIG;
    return normalizeSiteConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_SITE_CONFIG;
  }
}

export function saveSiteConfig(config: SiteConfig): void {
  try {
    localStorage.setItem(SITE_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function resetSiteConfig(): SiteConfig {
  const fresh: SiteConfig = {
    ...DEFAULT_SITE_CONFIG,
    theme: { ...DEFAULT_SITE_CONFIG.theme },
    terms: DEFAULT_SITE_CONFIG.terms.map((section) => ({
      ...section,
      items: section.items.map((item) => ({ ...item })),
    })),
    proxyStores: [...DEFAULT_SITE_CONFIG.proxyStores],
    emsSettings: { ...DEFAULT_SITE_CONFIG.emsSettings },
    products: [],
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.removeItem(SITE_CONFIG_KEY);
  } catch {
    // Ignore storage errors
  }
  return fresh;
}

export function applyThemeToDocument(theme: SiteThemeConfig): void {
  const root = document.documentElement;
  root.style.setProperty('--color-primary', theme.primary);
  root.style.setProperty('--color-brand-pink', theme.primary);
  root.style.setProperty('--color-on-primary', theme.onPrimary);
  root.style.setProperty('--color-on-brand-pink', theme.onPrimary);
  root.style.setProperty('--color-background', theme.background);
  root.style.setProperty('--color-surface', theme.surface);
  root.style.setProperty('--color-surface-container', theme.surfaceContainer);
}

// Editor account authentication (local hashed credentials, no hardcoded secrets)
export function loadEditorAccount(): EditorAccount | null {
  try {
    const raw = localStorage.getItem(EDITOR_ACCOUNT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<EditorAccount>;
    if (!parsed.email || !parsed.passwordHash) return null;
    return {
      name: parsed.name?.trim() || 'Editor',
      email: parsed.email.toLowerCase(),
      passwordHash: parsed.passwordHash,
      createdAt: parsed.createdAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function createEditorAccount(
  name: string,
  email: string,
  password: string
): Promise<EditorAccount> {
  const normalizedEmail = email.trim().toLowerCase();
  const passwordHash = await hashPassword(`editor_auth:${normalizedEmail}:${password}`);
  const account: EditorAccount = {
    name: name.trim() || 'Editor',
    email: normalizedEmail,
    passwordHash,
    createdAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(EDITOR_ACCOUNT_KEY, JSON.stringify(account));
    localStorage.setItem(EDITOR_SESSION_KEY, normalizedEmail);
  } catch {
    // Ignore storage errors
  }
  return account;
}

export async function verifyEditorCredentials(
  email: string,
  password: string
): Promise<EditorAccount | null> {
  const existing = loadEditorAccount();
  if (!existing) return null;
  const normalizedEmail = email.trim().toLowerCase();
  if (normalizedEmail !== existing.email) return null;
  const attempted = await hashPassword(`editor_auth:${normalizedEmail}:${password}`);
  if (attempted !== existing.passwordHash) return null;
  try {
    localStorage.setItem(EDITOR_SESSION_KEY, normalizedEmail);
  } catch {
    // Ignore storage errors
  }
  return existing;
}

export async function updateEditorPassword(newPassword: string): Promise<boolean> {
  const existing = loadEditorAccount();
  if (!existing) return false;
  const nextHash = await hashPassword(`editor_auth:${existing.email}:${newPassword}`);
  const updated: EditorAccount = { ...existing, passwordHash: nextHash };
  try {
    localStorage.setItem(EDITOR_ACCOUNT_KEY, JSON.stringify(updated));
    return true;
  } catch {
    return false;
  }
}

export function getActiveEditorEmail(): string | null {
  try {
    return localStorage.getItem(EDITOR_SESSION_KEY);
  } catch {
    return null;
  }
}

export function clearEditorSession(): void {
  try {
    localStorage.removeItem(EDITOR_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

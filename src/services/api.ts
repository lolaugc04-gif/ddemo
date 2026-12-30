import type { AdminOpsData, ShipmentItem } from '../data/adminData';
import type { CouponItem, EditorAccount, SiteConfig } from '../data/siteConfig';
import type { PaymentReceipt, ReceiptStatus, ShippingAddress, UserAccount, UserCoupon } from '../utils/storage';

const USER_TOKEN_KEY = 'domodachi_user_token_v1';
const ADMIN_TOKEN_KEY = 'domodachi_admin_token_v1';

export interface ApiServerStatus {
  hasAdminPin: boolean;
  hasBrevoKey: boolean;
  hasBrevoSender: boolean;
  hasEditorAccount?: boolean;
  hasAppsScript?: boolean;
  backend?: string;
}

export interface AppsScriptConfigInfo {
  ok: boolean;
  configured: boolean;
  source: 'env' | 'saved' | null;
  url: string;
  hasToken: boolean;
  spreadsheetTitle?: string;
  spreadsheetUrl?: string;
  error?: string;
}

export async function apiGetAppsScriptConfig(token: string): Promise<AppsScriptConfigInfo | null> {
  try {
    const res = await apiJson<AppsScriptConfigInfo>('/api/apps-script/config', { method: 'GET' }, token);
    return res.ok ? res.data : null;
  } catch {
    return null;
  }
}

export async function apiSaveAppsScriptConfig(
  url: string,
  secretToken: string,
  adminToken: string
): Promise<AppsScriptConfigInfo> {
  try {
    const res = await apiJson<AppsScriptConfigInfo>(
      '/api/apps-script/config',
      { method: 'PUT', body: JSON.stringify({ url, token: secretToken }) },
      adminToken
    );
    if (!res.ok || !res.data.ok) {
      return {
        ok: false,
        configured: false,
        source: null,
        url,
        hasToken: Boolean(secretToken),
        error: res.data.error || 'No se pudo validar Google Apps Script.',
      };
    }
    return res.data;
  } catch {
    return {
      ok: false,
      configured: false,
      source: null,
      url,
      hasToken: Boolean(secretToken),
      error: 'Error de red al guardar la URL.',
    };
  }
}

export async function apiPushAppsScript(
  adminToken: string,
  snapshot: { config: SiteConfig; ops: AdminOpsData }
): Promise<{ ok: boolean; spreadsheetUrl?: string; spreadsheetTitle?: string; error?: string }> {
  try {
    const res = await apiJson<{
      ok?: boolean;
      spreadsheetUrl?: string;
      spreadsheetTitle?: string;
      error?: string;
    }>('/api/apps-script/push', { method: 'POST', body: JSON.stringify(snapshot) }, adminToken);
    if (!res.ok || !res.data.ok) {
      return { ok: false, error: res.data.error || 'No se pudo sincronizar con Apps Script.' };
    }
    return {
      ok: true,
      spreadsheetUrl: res.data.spreadsheetUrl,
      spreadsheetTitle: res.data.spreadsheetTitle,
    };
  } catch {
    return { ok: false, error: 'Error de red al sincronizar con Apps Script.' };
  }
}

export async function apiPullAppsScript(adminToken: string): Promise<{
  ok: boolean;
  data?: {
    products: SiteConfig['products'];
    shipments: AdminOpsData['shipments'];
    lockers: AdminOpsData['lockers'];
    quotes: AdminOpsData['quotes'];
    configPatch: Partial<SiteConfig>;
    spreadsheetUrl?: string;
    spreadsheetTitle?: string;
  };
  error?: string;
}> {
  try {
    const res = await apiJson<{
      ok?: boolean;
      data?: {
        products: SiteConfig['products'];
        shipments: AdminOpsData['shipments'];
        lockers: AdminOpsData['lockers'];
        quotes: AdminOpsData['quotes'];
        configPatch: Partial<SiteConfig>;
        spreadsheetUrl?: string;
        spreadsheetTitle?: string;
      };
      error?: string;
    }>('/api/apps-script/pull', { method: 'POST' }, adminToken);
    if (!res.ok || !res.data.ok || !res.data.data) {
      return { ok: false, error: res.data.error || 'No se pudieron leer datos de Apps Script.' };
    }
    return { ok: true, data: res.data.data };
  } catch {
    return { ok: false, error: 'Error de red al leer datos de Apps Script.' };
  }
}

export function getUserToken(): string | null {
  try {
    return localStorage.getItem(USER_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setUserToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(USER_TOKEN_KEY, token);
    else localStorage.removeItem(USER_TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getAdminToken(): string | null {
  try {
    return sessionStorage.getItem(ADMIN_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAdminTokenStored(token: string | null): void {
  try {
    if (token) sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
    else sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
}

async function apiJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<{ status: number; ok: boolean; data: T }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, ok: res.ok, data };
}

export async function fetchServerConfigStatus(): Promise<ApiServerStatus | null> {
  try {
    const res = await apiJson<ApiServerStatus>('/api/config/status');
    return res.ok ? res.data : null;
  } catch {
    return null;
  }
}

export async function fetchRemoteSiteConfig(): Promise<SiteConfig | null> {
  try {
    const res = await apiJson<{ ok?: boolean; config?: SiteConfig | null }>('/api/config');
    return res.ok && res.data.config ? res.data.config : null;
  } catch {
    return null;
  }
}

export async function saveRemoteSiteConfig(
  config: SiteConfig,
  token: string
): Promise<{ ok: boolean; config?: SiteConfig; error?: string }> {
  try {
    const res = await apiJson<{ ok?: boolean; config?: SiteConfig; error?: string }>(
      '/api/config',
      { method: 'PUT', body: JSON.stringify({ config }) },
      token
    );
    if (!res.ok || !res.data.ok) {
      return { ok: false, error: res.data.error || 'No se pudo guardar en el servidor.' };
    }
    return { ok: true, config: res.data.config };
  } catch {
    return { ok: false, error: 'Error de red al guardar en el servidor.' };
  }
}

export async function fetchRemoteOps(token: string): Promise<AdminOpsData | null> {
  try {
    const res = await apiJson<{ ok?: boolean; ops?: AdminOpsData | null }>(
      '/api/ops',
      { method: 'GET' },
      token
    );
    return res.ok && res.data.ops ? res.data.ops : null;
  } catch {
    return null;
  }
}

export async function saveRemoteOps(ops: AdminOpsData, token: string): Promise<boolean> {
  try {
    const res = await apiJson<{ ok?: boolean }>(
      '/api/ops',
      { method: 'PUT', body: JSON.stringify({ ops }) },
      token
    );
    return res.ok && Boolean(res.data.ok);
  } catch {
    return false;
  }
}

export async function fetchRemoteAccounts(token: string): Promise<UserAccount[] | null> {
  try {
    const res = await apiJson<{ ok?: boolean; accounts?: UserAccount[] }>(
      '/api/admin/accounts',
      { method: 'GET' },
      token
    );
    return res.ok && Array.isArray(res.data.accounts) ? res.data.accounts : null;
  } catch {
    return null;
  }
}

export async function saveRemoteAccounts(accounts: UserAccount[], token: string): Promise<boolean> {
  try {
    const res = await apiJson<{ ok?: boolean }>(
      '/api/admin/accounts',
      { method: 'PUT', body: JSON.stringify({ accounts }) },
      token
    );
    return res.ok && Boolean(res.data.ok);
  } catch {
    return false;
  }
}

export async function apiSetupEditor(
  name: string,
  email: string,
  password: string
): Promise<{ ok: boolean; editor?: EditorAccount; token?: string; error?: string }> {
  try {
    const res = await apiJson<{
      ok?: boolean;
      editor?: EditorAccount;
      token?: string;
      error?: string;
    }>('/api/admin/setup-editor', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
    if (!res.ok || !res.data.ok || !res.data.editor || !res.data.token) {
      return { ok: false, error: res.data.error || 'No se pudo crear la cuenta de editor.' };
    }
    return { ok: true, editor: res.data.editor, token: res.data.token };
  } catch {
    return { ok: false, error: 'Error de conexión con el servidor.' };
  }
}

export async function apiLoginEditor(
  email: string,
  password: string
): Promise<{ ok: boolean; editor?: EditorAccount; token?: string; error?: string }> {
  try {
    const res = await apiJson<{
      ok?: boolean;
      editor?: EditorAccount;
      token?: string;
      error?: string;
    }>('/api/admin/login-editor', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok || !res.data.ok || !res.data.editor || !res.data.token) {
      return { ok: false, error: res.data.error || 'Credenciales incorrectas.' };
    }
    return { ok: true, editor: res.data.editor, token: res.data.token };
  } catch {
    return { ok: false, error: 'Error de conexión con el servidor.' };
  }
}

export async function apiStartGuestSession(): Promise<{
  ok: boolean;
  role: 'guest';
  scope: 'demo_readonly';
  token?: string;
}> {
  try {
    const res = await apiJson<{
      ok?: boolean;
      role?: string;
      scope?: string;
      token?: string;
    }>('/api/admin/guest-session', { method: 'POST' });
    if (res.ok && res.data.ok && res.data.token && res.data.role === 'guest') {
      return { ok: true, role: 'guest', scope: 'demo_readonly', token: res.data.token };
    }
  } catch {
    // Fallback to pure client-side demo_readonly mode if endpoint unreachable
  }
  return { ok: true, role: 'guest', scope: 'demo_readonly' };
}

export async function apiVerifyAdminSession(token: string): Promise<boolean> {
  try {
    const res = await apiJson<{ valid?: boolean }>(
      '/api/admin/verify-session',
      { method: 'POST' },
      token
    );
    return res.ok && Boolean(res.data.valid);
  } catch {
    return false;
  }
}

export async function apiForgotAdminPassword(
  email: string
): Promise<{ ok: boolean; message?: string; brevoConfigured?: boolean; error?: string }> {
  try {
    const res = await apiJson<{
      ok?: boolean;
      message?: string;
      brevoConfigured?: boolean;
      error?: string;
    }>('/api/admin/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    if (!res.ok || !res.data.ok) {
      return {
        ok: false,
        brevoConfigured: res.data.brevoConfigured,
        error: res.data.error || 'No se pudo solicitar el código.',
      };
    }
    return { ok: true, message: res.data.message };
  } catch {
    return { ok: false, error: 'Error de conexión con el servidor.' };
  }
}

export async function apiResetAdminPassword(
  code: string,
  newPassword: string
): Promise<{ ok: boolean; editor?: EditorAccount; token?: string; error?: string }> {
  try {
    const res = await apiJson<{
      ok?: boolean;
      editor?: EditorAccount;
      token?: string;
      error?: string;
    }>('/api/admin/reset-password', {
      method: 'POST',
      body: JSON.stringify({ code, newPassword }),
    });
    if (!res.ok || !res.data.ok || !res.data.editor || !res.data.token) {
      return { ok: false, error: res.data.error || 'No se pudo restablecer la contraseña.' };
    }
    return { ok: true, editor: res.data.editor, token: res.data.token };
  } catch {
    return { ok: false, error: 'Error de conexión con el servidor.' };
  }
}

export async function apiUpdateEditorPassword(
  password: string,
  token: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await apiJson<{ ok?: boolean; error?: string }>(
      '/api/admin/editor-password',
      { method: 'PUT', body: JSON.stringify({ password }) },
      token
    );
    return res.ok && res.data.ok
      ? { ok: true }
      : { ok: false, error: res.data.error || 'No se pudo actualizar la contraseña.' };
  } catch {
    return { ok: false, error: 'Error de conexión con el servidor.' };
  }
}

export async function apiRegisterCustomer(payload: {
  fullName: string;
  email: string;
  whatsapp: string;
  socialHandle?: string;
  password: string;
  isMinorWithConsent: boolean;
  termsAcceptedAt: string;
  termsVersion: string;
}): Promise<{ ok: boolean; user?: UserAccount; token?: string; error?: string }> {
  try {
    const res = await apiJson<{
      ok?: boolean;
      user?: UserAccount;
      token?: string;
      error?: string;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok || !res.data.ok || !res.data.user || !res.data.token) {
      return { ok: false, error: res.data.error || 'No se pudo completar el registro.' };
    }
    return { ok: true, user: res.data.user, token: res.data.token };
  } catch {
    return { ok: false, error: 'No se pudo conectar con el servidor.' };
  }
}

export async function apiLoginCustomer(
  email: string,
  password: string
): Promise<{ ok: boolean; user?: UserAccount; token?: string; error?: string }> {
  try {
    const res = await apiJson<{
      ok?: boolean;
      user?: UserAccount;
      token?: string;
      error?: string;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok || !res.data.ok || !res.data.user || !res.data.token) {
      return { ok: false, error: res.data.error || 'No se pudo iniciar sesión.' };
    }
    return { ok: true, user: res.data.user, token: res.data.token };
  } catch {
    return { ok: false, error: 'No se pudo conectar con el servidor.' };
  }
}

export async function apiFetchCurrentUser(token: string): Promise<UserAccount | null> {
  try {
    const res = await apiJson<{ ok?: boolean; user?: UserAccount }>(
      '/api/auth/me',
      { method: 'GET' },
      token
    );
    return res.ok && res.data.user ? res.data.user : null;
  } catch {
    return null;
  }
}

export async function apiUpdateCurrentUser(
  patch: Pick<UserAccount, 'orders'> &
    Partial<Pick<UserAccount, 'fullName' | 'whatsapp' | 'socialHandle' | 'savedAddresses'>>,
  token: string
): Promise<{ ok: boolean; user?: UserAccount; error?: string }> {
  try {
    const res = await apiJson<{ ok?: boolean; user?: UserAccount; error?: string }>(
      '/api/auth/me',
      { method: 'PUT', body: JSON.stringify(patch) },
      token
    );
    if (!res.ok || !res.data.ok || !res.data.user) {
      return { ok: false, error: res.data.error || 'No se pudo actualizar tu cuenta.' };
    }
    return { ok: true, user: res.data.user };
  } catch {
    return { ok: false, error: 'Error de red al guardar los cambios.' };
  }
}

export async function apiFetchMyShipments(token: string): Promise<ShipmentItem[]> {
  try {
    const res = await apiJson<{ ok?: boolean; shipments?: ShipmentItem[] }>(
      '/api/shipments/mine',
      { method: 'GET' },
      token
    );
    return res.ok && Array.isArray(res.data.shipments) ? res.data.shipments : [];
  } catch {
    return [];
  }
}

export async function apiRequestShipment(
  payload: {
    deliveryType: 'paqueteria_privada' | 'correos' | 'entrega_personal';
    privateCarrier?: string;
    transitLine?: string;
    notes?: string;
    saveAddress?: boolean;
    address: Omit<ShippingAddress, 'id' | 'createdAt'>;
  },
  token: string
): Promise<{ ok: boolean; shipment?: ShipmentItem; user?: UserAccount; error?: string }> {
  try {
    const res = await apiJson<{
      ok?: boolean;
      shipment?: ShipmentItem;
      user?: UserAccount;
      error?: string;
    }>('/api/shipments/request', { method: 'POST', body: JSON.stringify(payload) }, token);
    if (!res.ok || !res.data.ok) {
      return { ok: false, error: res.data.error || 'No se pudo enviar la solicitud de envío.' };
    }
    return { ok: true, shipment: res.data.shipment, user: res.data.user };
  } catch {
    return { ok: false, error: 'Error de red al solicitar el envío.' };
  }
}

export async function apiFetchMyReceipts(token: string): Promise<PaymentReceipt[]> {
  try {
    const res = await apiJson<{ ok?: boolean; receipts?: PaymentReceipt[] }>(
      '/api/receipts/mine',
      { method: 'GET' },
      token
    );
    return res.ok && Array.isArray(res.data.receipts) ? res.data.receipts : [];
  } catch {
    return [];
  }
}

export async function apiUploadReceipt(
  payload: {
    orderCode?: string;
    amountMxn: number;
    method?: string;
    notes?: string;
    fileName: string;
    fileType: string;
    fileDataUrl: string;
  },
  token: string
): Promise<{ ok: boolean; receipt?: PaymentReceipt; error?: string }> {
  try {
    const res = await apiJson<{ ok?: boolean; receipt?: PaymentReceipt; error?: string }>(
      '/api/receipts',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
    if (!res.ok || !res.data.ok) {
      return { ok: false, error: res.data.error || 'No se pudo subir el comprobante.' };
    }
    return { ok: true, receipt: res.data.receipt };
  } catch {
    return { ok: false, error: 'Error de red al subir el comprobante.' };
  }
}

export async function apiAdminFetchReceipts(token: string): Promise<PaymentReceipt[]> {
  try {
    const res = await apiJson<{ ok?: boolean; receipts?: PaymentReceipt[] }>(
      '/api/admin/receipts',
      { method: 'GET' },
      token
    );
    return res.ok && Array.isArray(res.data.receipts) ? res.data.receipts : [];
  } catch {
    return [];
  }
}

export async function apiAdminUpdateReceiptStatus(
  id: string,
  status: ReceiptStatus,
  token: string
): Promise<boolean> {
  try {
    const res = await apiJson<{ ok?: boolean }>(
      `/api/admin/receipts/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify({ status }) },
      token
    );
    return res.ok && Boolean(res.data.ok);
  } catch {
    return false;
  }
}

export async function apiRedeemCoupon(
  code: string,
  token: string
): Promise<{ ok: boolean; coupon?: UserCoupon; user?: UserAccount; error?: string }> {
  try {
    const res = await apiJson<{
      ok?: boolean;
      coupon?: UserCoupon;
      user?: UserAccount;
      error?: string;
    }>('/api/coupons/redeem', { method: 'POST', body: JSON.stringify({ code }) }, token);
    if (!res.ok || !res.data.ok) {
      return { ok: false, error: res.data.error || 'No se pudo canjear el cupón.' };
    }
    return { ok: true, coupon: res.data.coupon, user: res.data.user };
  } catch {
    return { ok: false, error: 'Error de red al canjear el cupón.' };
  }
}

export async function apiUseCoupon(
  code: string,
  token: string
): Promise<{ ok: boolean; user?: UserAccount; error?: string }> {
  try {
    const res = await apiJson<{ ok?: boolean; user?: UserAccount; error?: string }>(
      '/api/coupons/use',
      { method: 'POST', body: JSON.stringify({ code }) },
      token
    );
    if (!res.ok || !res.data.ok) {
      return { ok: false, error: res.data.error || 'No se pudo aplicar el cupón.' };
    }
    return { ok: true, user: res.data.user };
  } catch {
    return { ok: false, error: 'Error de red al aplicar el cupón.' };
  }
}

export async function apiAdminGrantCoupon(
  coupon: CouponItem,
  adminToken: string,
  targetEmail?: string
): Promise<{ ok: boolean; grantedCount?: number; accounts?: UserAccount[]; error?: string }> {
  try {
    const res = await apiJson<{
      ok?: boolean;
      grantedCount?: number;
      accounts?: UserAccount[];
      error?: string;
    }>('/api/admin/coupons/grant', { method: 'POST', body: JSON.stringify({ coupon, targetEmail }) }, adminToken);
    if (!res.ok || !res.data.ok) {
      return { ok: false, error: res.data.error || 'No se pudo enviar el cupón.' };
    }
    return { ok: true, grantedCount: res.data.grantedCount, accounts: res.data.accounts };
  } catch {
    return { ok: false, error: 'Error de red al enviar el cupón.' };
  }
}

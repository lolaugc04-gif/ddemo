import crypto from 'node:crypto';
import { getStore } from '@netlify/blobs';
import type { Context } from '@netlify/functions';

export const config = {
  path: '/api/*',
};

const STORE_NAME = 'domodachi';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours (admin)
const USER_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days (customer)

const KEYS = {
  SESSION_SECRET: 'session_secret',
  SITE_CONFIG: 'site_config',
  ADMIN_OPS: 'admin_ops',
  ACCOUNTS: 'accounts',
  EDITOR_ACCOUNT: 'editor_account',
  APPS_SCRIPT_CONFIG: 'apps_script_config',
  ADMIN_RESET: 'admin_reset',
  USED_RESET_HASHES: 'used_reset_hashes',
  PAYMENT_RECEIPTS: 'payment_receipts',
} as const;

interface StoredAppsScriptConfig {
  url: string;
  token?: string;
  updatedAt?: string;
}

function isValidAppsScriptUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'script.google.com' &&
      parsed.pathname.includes('/exec')
    );
  } catch {
    return false;
  }
}

async function resolveAppsScriptConfig(
  store: ReturnType<typeof getStoreInstance>
): Promise<{ cfg: StoredAppsScriptConfig | null; source: 'env' | 'saved' | null }> {
  const saved = (await store.get(KEYS.APPS_SCRIPT_CONFIG, {
    type: 'json',
  })) as StoredAppsScriptConfig | null;
  if (saved?.url && isValidAppsScriptUrl(saved.url)) {
    return { cfg: saved, source: 'saved' };
  }
  const envUrl = getEnv('GOOGLE_APPS_SCRIPT_URL');
  if (envUrl && isValidAppsScriptUrl(envUrl)) {
    const envToken = getEnv('GOOGLE_APPS_SCRIPT_SECRET');
    return {
      cfg: { url: envUrl, token: envToken || undefined },
      source: 'env',
    };
  }
  return { cfg: null, source: null };
}

async function callAppsScript(
  cfg: StoredAppsScriptConfig,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; data?: Record<string, unknown>; error?: string }> {
  try {
    const res = await fetch(cfg.url, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        ...payload,
        token: cfg.token || '',
      }),
    });
    const text = await res.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return {
        ok: false,
        error:
          'Google Apps Script no devolvió JSON. Verifica que implementaste como Aplicación web con acceso "Cualquier persona".',
      };
    }
    if (!res.ok || parsed.ok === false) {
      const rawErr = String(parsed.error || `Error de Apps Script (HTTP ${res.status}).`);
      const hint =
        rawErr.toLowerCase().includes('operación no permitida') ||
        rawErr.toLowerCase().includes('no reconocida')
          ? ' La URL /exec está apuntando a una versión anterior en Apps Script. Abre Implementar → Administrar implementaciones → Editar (lápiz) → Versión: Nueva versión → Implementar.'
          : '';
      return {
        ok: false,
        error: `${rawErr}${hint}`,
      };
    }
    return { ok: true, data: parsed };
  } catch {
    return { ok: false, error: 'No se pudo conectar con la URL de Google Apps Script.' };
  }
}

interface StoredEditorAccount {
  name: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

interface StoredUserAccount {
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
  orders: unknown[];
  savedAddresses?: unknown[];
  coupons?: Array<{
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
  }>;
  createdAt: string;
}

interface StoredCouponDef {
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

const DEFAULT_WELCOME_COUPON: StoredCouponDef = {
  id: 'cpn_welcome_default',
  code: 'BIENVENIDO10',
  title: 'Cupón de bienvenida',
  description: '10% de descuento en tu primer pedido al registrarte en DOMODACHI SHOP.',
  discountType: 'percent',
  discountValue: 10,
  minPurchaseMxn: 0,
  active: true,
  isWelcomeCoupon: true,
};

function toUserCoupon(def: StoredCouponDef) {
  return {
    id: `ucpn_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    code: def.code.trim().toUpperCase(),
    title: def.title || def.code.trim().toUpperCase(),
    description: def.description || '',
    discountType: def.discountType === 'fixed' ? ('fixed' as const) : ('percent' as const),
    discountValue: Number(def.discountValue) || 10,
    minPurchaseMxn: Number(def.minPurchaseMxn) || 0,
    expiresAt: def.expiresAt || undefined,
    used: false,
    grantedAt: new Date().toISOString(),
  };
}

function isCouponExpired(expiresAt?: string): boolean {
  if (!expiresAt) return false;
  const end = new Date(`${expiresAt}T23:59:59.999Z`).getTime();
  return Number.isFinite(end) && end < Date.now();
}

interface SessionPayload {
  role: 'admin' | 'user' | 'guest';
  scope?: 'demo_readonly';
  userId?: string;
  email?: string;
  exp: number;
}

// Per-isolate best-effort rate limiter for PIN & login attempts
const attempts = new Map<string, { count: number; resetAt: number }>();

function getStoreInstance() {
  return getStore({ name: STORE_NAME, consistency: 'strong' });
}

function getEnv(name: string): string {
  const fromNetlify =
    typeof globalThis !== 'undefined' &&
    (globalThis as { Netlify?: { env?: { get?: (k: string) => string | undefined } } }).Netlify?.env?.get?.(
      name
    );
  const val = fromNetlify ?? process.env[name] ?? '';
  return typeof val === 'string' ? val.trim() : '';
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function getClientKey(req: Request, context: Context): string {
  return context.ip || req.headers.get('x-nf-client-connection-ip') || 'unknown';
}

function isRateLimited(key: string, maxAttempts = 10): boolean {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.resetAt <= now) return false;
  return entry.count >= maxAttempts;
}

function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
}

function clearAttempts(key: string): void {
  attempts.delete(key);
}

async function getSessionSecret(): Promise<string> {
  const envSecret = getEnv('SESSION_SECRET');
  if (envSecret.length >= 16) return envSecret;

  const store = getStoreInstance();
  const existing = await store.get(KEYS.SESSION_SECRET, { type: 'text' });
  if (existing && existing.length >= 32) return existing;

  const generated = crypto.randomBytes(32).toString('hex');
  await store.set(KEYS.SESSION_SECRET, generated);
  return generated;
}

function signToken(payload: SessionPayload, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(authHeader: string | null, secret: string): SessionPayload | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const raw = authHeader.slice('Bearer '.length).trim();
  const parts = raw.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    if (parsed.role !== 'admin' && parsed.role !== 'user' && parsed.role !== 'guest') return null;
    return parsed;
  } catch {
    return null;
  }
}

function requireAdmin(
  req: Request,
  secret: string,
  unauthorizedMsg = 'Sesión de administrador requerida.'
): { ok: true; session: SessionPayload } | { ok: false; response: Response } {
  const session = verifyToken(req.headers.get('authorization'), secret);
  if (!session) {
    return { ok: false, response: jsonResponse({ ok: false, error: unauthorizedMsg }, 401) };
  }
  if (session.role === 'guest' || session.scope === 'demo_readonly') {
    return {
      ok: false,
      response: jsonResponse(
        {
          ok: false,
          readOnly: true,
          error: 'Modo invitado (solo lectura): no tienes permiso para realizar esta acción.',
        },
        403
      ),
    };
  }
  if (session.role !== 'admin') {
    return { ok: false, response: jsonResponse({ ok: false, error: unauthorizedMsg }, 403) };
  }
  return { ok: true, session };
}

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !password) return false;
  if (storedHash.startsWith('scrypt:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 3) return false;
    const [, salt, hexHash] = parts;
    try {
      const derived = crypto.scryptSync(password, salt, 32);
      const expected = Buffer.from(hexHash, 'hex');
      if (derived.length !== expected.length) return false;
      return crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }
  // Legacy compatibility with client SHA-256 hash format ("domodachi_v1:<pw>")
  if (/^[0-9a-f]{64}$/i.test(storedHash)) {
    const sha = crypto.createHash('sha256').update(`domodachi_v1:${password}`, 'utf8').digest('hex');
    return timingSafeHexEquals(sha, storedHash);
  }
  return false;
}

function timingSafeHexEquals(aHex: string, bHex: string): boolean {
  const aNorm = aHex.trim().toLowerCase();
  const bNorm = bHex.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(aNorm) || !/^[0-9a-f]{64}$/.test(bNorm)) return false;
  return crypto.timingSafeEqual(Buffer.from(aNorm, 'hex'), Buffer.from(bNorm, 'hex'));
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeUser(user: StoredUserAccount): Omit<StoredUserAccount, 'passwordHash'> & { passwordHash: string } {
  // Never leak passwordHash to the client
  return {
    ...user,
    passwordHash: '',
  };
}

function generateMasterlistId(existingCount: number): string {
  const num = String(existingCount + 101).padStart(4, '0');
  const suffix = crypto.randomBytes(1).toString('hex').toUpperCase();
  return `DM-${num}-${suffix}`;
}

async function readJsonBody<T = Record<string, unknown>>(req: Request): Promise<T | null> {
  try {
    const text = await req.text();
    if (!text) return {} as T;
    if (text.length > 2_000_000) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function loadAccountsFromStore(store: ReturnType<typeof getStoreInstance>): Promise<StoredUserAccount[]> {
  const data = (await store.get(KEYS.ACCOUNTS, { type: 'json' })) as StoredUserAccount[] | null;
  return Array.isArray(data) ? data : [];
}

async function loadEditorFromStore(store: ReturnType<typeof getStoreInstance>): Promise<StoredEditorAccount | null> {
  const data = (await store.get(KEYS.EDITOR_ACCOUNT, { type: 'json' })) as StoredEditorAccount | null;
  if (!data || !data.email || !data.passwordHash) return null;
  return data;
}

export default async function handler(req: Request, context: Context): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = req.method.toUpperCase();

  try {
    // -------- Health --------
    if (path === '/api/health' && method === 'GET') {
      return jsonResponse({
        ok: true,
        backend: 'netlify-functions',
        storage: 'netlify-blobs',
        timestamp: new Date().toISOString(),
      });
    }

    // -------- Config status --------
    if (path === '/api/config/status' && method === 'GET') {
      const store = getStoreInstance();
      const editor = await loadEditorFromStore(store);
      const adminPinHash = getEnv('ADMIN_PIN_HASH');
      const brevoKey = getEnv('BREVO_API_KEY');
      const brevoSender = getEnv('BREVO_SENDER_EMAIL');
      const { cfg: appsScriptCfg } = await resolveAppsScriptConfig(store);
      return jsonResponse({
        hasAdminPin: Boolean(adminPinHash && /^[0-9a-fA-F]{64}$/.test(adminPinHash)),
        hasBrevoKey: Boolean(brevoKey),
        hasBrevoSender: Boolean(brevoSender && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(brevoSender)),
        hasEditorAccount: Boolean(editor),
        hasAppsScript: Boolean(appsScriptCfg),
        backend: 'netlify-blobs',
      });
    }

    // -------- Public Site Config (GET) / Admin Site Config (PUT) --------
    if (path === '/api/config' && method === 'GET') {
      const store = getStoreInstance();
      const saved = await store.get(KEYS.SITE_CONFIG, { type: 'json' });
      return jsonResponse({ ok: true, config: saved ?? null });
    }

    if (path === '/api/config' && method === 'PUT') {
      const secret = await getSessionSecret();
      const auth = requireAdmin(req, secret, 'Se requiere sesión de administrador.');
      if (!auth.ok) return auth.response;
      const body = await readJsonBody<{ config?: unknown }>(req);
      if (!body || !body.config || typeof body.config !== 'object') {
        return jsonResponse({ ok: false, error: 'Configuración inválida.' }, 400);
      }
      const store = getStoreInstance();
      const saved = {
        ...(body.config as Record<string, unknown>),
        updatedAt: new Date().toISOString(),
      };
      await store.setJSON(KEYS.SITE_CONFIG, saved);
      return jsonResponse({ ok: true, config: saved });
    }

    // -------- Admin Ops (Shipments, Lockers, Quotes) --------
    if (path === '/api/ops' && method === 'GET') {
      const secret = await getSessionSecret();
      const auth = requireAdmin(req, secret, 'Se requiere sesión de administrador.');
      if (!auth.ok) return auth.response;
      const store = getStoreInstance();
      const ops = await store.get(KEYS.ADMIN_OPS, { type: 'json' });
      return jsonResponse({ ok: true, ops: ops ?? null });
    }

    if (path === '/api/ops' && method === 'PUT') {
      const secret = await getSessionSecret();
      const auth = requireAdmin(req, secret, 'Se requiere sesión de administrador.');
      if (!auth.ok) return auth.response;
      const body = await readJsonBody<{ ops?: Record<string, unknown> }>(req);
      if (!body || !body.ops || typeof body.ops !== 'object') {
        return jsonResponse({ ok: false, error: 'Datos de operaciones inválidos.' }, 400);
      }
      const store = getStoreInstance();
      const safeOps = {
        shipments: Array.isArray(body.ops.shipments) ? body.ops.shipments : [],
        lockers: Array.isArray(body.ops.lockers) ? body.ops.lockers : [],
        quotes: Array.isArray(body.ops.quotes) ? body.ops.quotes : [],
      };
      await store.setJSON(KEYS.ADMIN_OPS, safeOps);
      return jsonResponse({ ok: true, ops: safeOps });
    }

    // -------- Admin PIN auth --------
    if (path === '/api/admin/verify-pin' && method === 'POST') {
      const configuredHash = getEnv('ADMIN_PIN_HASH');
      if (!configuredHash || !/^[0-9a-fA-F]{64}$/.test(configuredHash)) {
        return jsonResponse(
          { configured: false, ok: false, error: 'ADMIN_PIN_HASH no está configurado en Netlify.' },
          400
        );
      }
      const clientKey = `pin:${getClientKey(req, context)}`;
      if (isRateLimited(clientKey, 8)) {
        return jsonResponse(
          {
            configured: true,
            ok: false,
            error: 'Demasiados intentos. Espera unos minutos antes de volver a intentar.',
          },
          429
        );
      }
      const body = await readJsonBody<{ pin?: string }>(req);
      const pin = typeof body?.pin === 'string' ? body.pin.trim() : '';
      if (!pin || pin.length > 128) {
        return jsonResponse({ configured: true, ok: false, error: 'Ingresa un PIN válido.' }, 400);
      }
      const candidateHash = crypto.createHash('sha256').update(pin, 'utf8').digest('hex');
      if (!timingSafeHexEquals(candidateHash, configuredHash)) {
        recordFailedAttempt(clientKey);
        return jsonResponse(
          { configured: true, ok: false, error: 'El PIN ingresado no es correcto.' },
          401
        );
      }
      clearAttempts(clientKey);
      const secret = await getSessionSecret();
      const expiresAt = Date.now() + SESSION_TTL_MS;
      const token = signToken({ role: 'admin', email: 'admin@domodachi', exp: expiresAt }, secret);
      return jsonResponse({ configured: true, ok: true, token, expiresAt });
    }

    // -------- Admin Server-Side Editor Account Setup / Login / Password --------
    if (path === '/api/admin/setup-editor' && method === 'POST') {
      const store = getStoreInstance();
      const existing = await loadEditorFromStore(store);
      if (existing) {
        return jsonResponse(
          { ok: false, error: 'Ya existe una cuenta de editor en el servidor. Inicia sesión.' },
          409
        );
      }
      const body = await readJsonBody<{ name?: string; email?: string; password?: string }>(req);
      const name = typeof body?.name === 'string' ? body.name.trim() : '';
      const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body?.password === 'string' ? body.password : '';
      if (name.length < 2) {
        return jsonResponse({ ok: false, error: 'Ingresa tu nombre de administradora o editor.' }, 400);
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse({ ok: false, error: 'Ingresa un correo electrónico válido.' }, 400);
      }
      if (password.length < 6) {
        return jsonResponse({ ok: false, error: 'La contraseña debe tener al menos 6 caracteres.' }, 400);
      }
      const editor: StoredEditorAccount = {
        name,
        email,
        passwordHash: hashPasswordScrypt(password),
        createdAt: new Date().toISOString(),
      };
      await store.setJSON(KEYS.EDITOR_ACCOUNT, editor);
      const secret = await getSessionSecret();
      const expiresAt = Date.now() + SESSION_TTL_MS;
      const token = signToken({ role: 'admin', email: editor.email, exp: expiresAt }, secret);
      return jsonResponse({
        ok: true,
        editor: { name: editor.name, email: editor.email, passwordHash: '', createdAt: editor.createdAt },
        token,
        expiresAt,
      });
    }

    if (path === '/api/admin/login-editor' && method === 'POST') {
      const clientKey = `editor:${getClientKey(req, context)}`;
      if (isRateLimited(clientKey, 10)) {
        return jsonResponse(
          { ok: false, error: 'Demasiados intentos. Espera unos minutos.' },
          429
        );
      }
      const body = await readJsonBody<{ email?: string; password?: string }>(req);
      const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body?.password === 'string' ? body.password : '';
      const store = getStoreInstance();
      const existing = await loadEditorFromStore(store);
      if (!existing || existing.email !== email || !verifyPassword(password, existing.passwordHash)) {
        recordFailedAttempt(clientKey);
        return jsonResponse({ ok: false, error: 'Correo o contraseña de editor incorrectos.' }, 401);
      }
      clearAttempts(clientKey);
      const secret = await getSessionSecret();
      const expiresAt = Date.now() + SESSION_TTL_MS;
      const token = signToken({ role: 'admin', email: existing.email, exp: expiresAt }, secret);
      return jsonResponse({
        ok: true,
        editor: {
          name: existing.name,
          email: existing.email,
          passwordHash: '',
          createdAt: existing.createdAt,
        },
        token,
        expiresAt,
      });
    }

    if (path === '/api/admin/editor-password' && method === 'PUT') {
      const secret = await getSessionSecret();
      const auth = requireAdmin(req, secret, 'Sesión de administrador requerida.');
      if (!auth.ok) return auth.response;
      const body = await readJsonBody<{ password?: string }>(req);
      const password = typeof body?.password === 'string' ? body.password : '';
      if (password.length < 6) {
        return jsonResponse({ ok: false, error: 'La contraseña debe tener al menos 6 caracteres.' }, 400);
      }
      const store = getStoreInstance();
      const existing = await loadEditorFromStore(store);
      if (!existing) {
        return jsonResponse({ ok: false, error: 'No hay cuenta de editor configurada en el servidor.' }, 404);
      }
      await store.setJSON(KEYS.EDITOR_ACCOUNT, {
        ...existing,
        passwordHash: hashPasswordScrypt(password),
      });
      return jsonResponse({ ok: true });
    }

    if (path === '/api/admin/forgot-password' && method === 'POST') {
      const clientKey = `forgot:${getClientKey(req, context)}`;
      if (isRateLimited(clientKey, 5)) {
        return jsonResponse(
          { ok: false, error: 'Demasiadas solicitudes. Espera 15 minutos.' },
          429
        );
      }
      const apiKey = getEnv('BREVO_API_KEY');
      const senderEmail = getEnv('BREVO_SENDER_EMAIL');
      const senderName = getEnv('BREVO_SENDER_NAME') || 'DOMODACHI SHOP';
      if (!apiKey || !senderEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail)) {
        return jsonResponse(
          {
            ok: false,
            brevoConfigured: false,
            error:
              'El envío de correo (Brevo) no está configurado aún. Usa tu código único de recuperación para restablecer la contraseña.',
          },
          400
        );
      }
      const body = await readJsonBody<{ email?: string }>(req);
      const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
      const store = getStoreInstance();
      const editor = await loadEditorFromStore(store);
      recordFailedAttempt(clientKey);
      // Always respond generically if email doesn't match to avoid leaking editor email
      if (!editor || !email || editor.email.toLowerCase() !== email) {
        return jsonResponse({
          ok: true,
          message:
            'Si ese correo coincide con la cuenta de administración, enviamos un código de 6 dígitos (válido 15 minutos).',
        });
      }
      const code = String(crypto.randomInt(100000, 999999));
      const codeHash = crypto.createHash('sha256').update(code, 'utf8').digest('hex');
      await store.setJSON(KEYS.ADMIN_RESET, {
        codeHash,
        expiresAt: Date.now() + 15 * 60 * 1000,
      });
      const brevoRes = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          'api-key': apiKey,
        },
        body: JSON.stringify({
          sender: { name: senderName, email: senderEmail },
          to: [{ email: editor.email, name: editor.name }],
          subject: `Código de recuperación · ${senderName}`,
          htmlContent: `
            <div style="font-family:Poppins,Arial,sans-serif;background:#121013;color:#FAF5F7;padding:24px;border-radius:16px;max-width:480px;margin:0 auto;">
              <div style="color:#F279AE;font-weight:700;font-size:13px;letter-spacing:0.06em;text-transform:uppercase;margin-bottom:8px;">${escapeHtml(senderName)}</div>
              <h2 style="margin:0 0 12px;font-size:20px;">Restablecer contraseña de administrador</h2>
              <p style="font-size:14px;color:#E8DDE2;margin:0 0 16px;">Usa este código único (expira en 15 minutos):</p>
              <div style="background:#1B171D;border:1px solid #F279AE;border-radius:12px;padding:16px;text-align:center;font-size:28px;font-weight:700;letter-spacing:0.2em;color:#F279AE;">${code}</div>
            </div>
          `,
          textContent: `Tu código para restablecer la contraseña de ${senderName} es: ${code} (expira en 15 minutos).`,
        }),
      });
      if (!brevoRes.ok) {
        return jsonResponse(
          { ok: false, error: 'No se pudo enviar el correo con Brevo. Intenta más tarde.' },
          502
        );
      }
      return jsonResponse({
        ok: true,
        message:
          'Si ese correo coincide con la cuenta de administración, enviamos un código de 6 dígitos (válido 15 minutos).',
      });
    }

    if (path === '/api/admin/reset-password' && method === 'POST') {
      const clientKey = `reset:${getClientKey(req, context)}`;
      if (isRateLimited(clientKey, 8)) {
        return jsonResponse(
          { ok: false, error: 'Demasiados intentos. Espera 15 minutos.' },
          429
        );
      }
      const body = await readJsonBody<{ code?: string; newPassword?: string }>(req);
      const code = typeof body?.code === 'string' ? body.code.trim() : '';
      const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
      if (!code || code.length > 128) {
        return jsonResponse({ ok: false, error: 'Ingresa el código de recuperación.' }, 400);
      }
      if (newPassword.length < 6) {
        return jsonResponse(
          { ok: false, error: 'La nueva contraseña debe tener al menos 6 caracteres.' },
          400
        );
      }
      const store = getStoreInstance();
      const editor = await loadEditorFromStore(store);
      if (!editor) {
        return jsonResponse(
          { ok: false, error: 'No existe una cuenta de editor para restablecer.' },
          404
        );
      }
      const candidateHash = crypto.createHash('sha256').update(code, 'utf8').digest('hex');

      // 1) Check email reset code in Netlify Blobs
      const storedReset = (await store.get(KEYS.ADMIN_RESET, { type: 'json' })) as {
        codeHash?: string;
        expiresAt?: number;
      } | null;
      let usedEmailCode = false;
      let usedEnvCode = false;

      if (
        storedReset?.codeHash &&
        typeof storedReset.expiresAt === 'number' &&
        storedReset.expiresAt >= Date.now() &&
        timingSafeHexEquals(candidateHash, storedReset.codeHash)
      ) {
        usedEmailCode = true;
      }

      // 2) Check one-time Netlify env var ADMIN_RESET_CODE_HASH
      if (!usedEmailCode) {
        const envResetHash = getEnv('ADMIN_RESET_CODE_HASH');
        if (envResetHash && /^[0-9a-fA-F]{64}$/.test(envResetHash)) {
          const usedList = ((await store.get(KEYS.USED_RESET_HASHES, { type: 'json' })) ||
            []) as string[];
          const alreadyUsed = usedList.some((h) => timingSafeHexEquals(h, candidateHash));
          if (!alreadyUsed && timingSafeHexEquals(candidateHash, envResetHash)) {
            usedEnvCode = true;
          }
        }
      }

      if (!usedEmailCode && !usedEnvCode) {
        recordFailedAttempt(clientKey);
        return jsonResponse(
          { ok: false, error: 'El código de recuperación es inválido, ya fue usado o expiró.' },
          401
        );
      }

      clearAttempts(clientKey);
      const updatedEditor: StoredEditorAccount = {
        ...editor,
        passwordHash: hashPasswordScrypt(newPassword),
      };
      await store.setJSON(KEYS.EDITOR_ACCOUNT, updatedEditor);

      if (usedEmailCode) {
        await store.delete(KEYS.ADMIN_RESET);
      }
      if (usedEnvCode) {
        const usedList = ((await store.get(KEYS.USED_RESET_HASHES, { type: 'json' })) ||
          []) as string[];
        await store.setJSON(KEYS.USED_RESET_HASHES, [...usedList, candidateHash]);
      }

      const secret = await getSessionSecret();
      const expiresAt = Date.now() + SESSION_TTL_MS;
      const token = signToken({ role: 'admin', email: updatedEditor.email, exp: expiresAt }, secret);
      return jsonResponse({
        ok: true,
        editor: {
          name: updatedEditor.name,
          email: updatedEditor.email,
          passwordHash: '',
          createdAt: updatedEditor.createdAt,
        },
        token,
        expiresAt,
      });
    }

    // -------- Admin Guest (Read-Only Demo) Session --------
    if (path === '/api/admin/guest-session' && method === 'POST') {
      const secret = await getSessionSecret();
      const expiresAt = Date.now() + 2 * 60 * 60 * 1000; // 2 hours
      const token = signToken(
        { role: 'guest', scope: 'demo_readonly', email: 'invitado@demo.local', exp: expiresAt },
        secret
      );
      return jsonResponse({
        ok: true,
        role: 'guest',
        scope: 'demo_readonly',
        readOnly: true,
        token,
        expiresAt,
      });
    }

    if (path === '/api/admin/verify-session' && method === 'POST') {
      const secret = await getSessionSecret();
      const session = verifyToken(req.headers.get('authorization'), secret);
      if (!session) {
        return jsonResponse({ valid: false }, 401);
      }
      if (session.role === 'guest' || session.scope === 'demo_readonly') {
        return jsonResponse(
          { valid: false, role: 'guest', scope: 'demo_readonly', readOnly: true },
          403
        );
      }
      if (session.role !== 'admin') {
        return jsonResponse({ valid: false }, 403);
      }
      return jsonResponse({ valid: true, role: session.role, email: session.email });
    }

    // -------- Admin Accounts Management --------
    if (path === '/api/admin/accounts' && method === 'GET') {
      const secret = await getSessionSecret();
      const auth = requireAdmin(req, secret, 'Sesión de administrador requerida.');
      if (!auth.ok) return auth.response;
      const store = getStoreInstance();
      const accounts = await loadAccountsFromStore(store);
      return jsonResponse({ ok: true, accounts: accounts.map(sanitizeUser) });
    }

    if (path === '/api/admin/accounts' && method === 'PUT') {
      const secret = await getSessionSecret();
      const auth = requireAdmin(req, secret, 'Sesión de administrador requerida.');
      if (!auth.ok) return auth.response;
      const body = await readJsonBody<{ accounts?: StoredUserAccount[] }>(req);
      if (!body || !Array.isArray(body.accounts)) {
        return jsonResponse({ ok: false, error: 'Lista de cuentas inválida.' }, 400);
      }
      const store = getStoreInstance();
      const existing = await loadAccountsFromStore(store);
      const existingMap = new Map(existing.map((acc) => [acc.id, acc]));
      // Preserve real passwordHash values on existing accounts
      const merged: StoredUserAccount[] = body.accounts.map((incoming) => {
        const prev = existingMap.get(incoming.id);
        return {
          ...incoming,
          email: typeof incoming.email === 'string' ? incoming.email.trim().toLowerCase() : prev?.email || '',
          passwordHash: prev?.passwordHash || incoming.passwordHash || '',
          orders: Array.isArray(incoming.orders) ? incoming.orders : [],
          saldoFavorMxn:
            typeof incoming.saldoFavorMxn === 'number' && Number.isFinite(incoming.saldoFavorMxn)
              ? incoming.saldoFavorMxn
              : prev?.saldoFavorMxn || 0,
        };
      });
      await store.setJSON(KEYS.ACCOUNTS, merged);
      return jsonResponse({ ok: true, accounts: merged.map(sanitizeUser) });
    }

    // -------- Customer Auth --------
    if (path === '/api/auth/register' && method === 'POST') {
      const body = await readJsonBody<{
        fullName?: string;
        email?: string;
        whatsapp?: string;
        socialHandle?: string;
        password?: string;
        isMinorWithConsent?: boolean;
        termsAcceptedAt?: string;
        termsVersion?: string;
      }>(req);
      if (!body) return jsonResponse({ ok: false, error: 'Solicitud inválida.' }, 400);

      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const whatsapp = typeof body.whatsapp === 'string' ? body.whatsapp.trim() : '';
      const socialHandle = typeof body.socialHandle === 'string' ? body.socialHandle.trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';

      if (fullName.length < 3) {
        return jsonResponse({ ok: false, error: 'Ingresa tu nombre completo.' }, 400);
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse({ ok: false, error: 'Ingresa un correo electrónico válido.' }, 400);
      }
      if (whatsapp.replace(/\D/g, '').length < 10) {
        return jsonResponse({ ok: false, error: 'Ingresa tu WhatsApp (mín. 10 dígitos).' }, 400);
      }
      if (password.length < 8) {
        return jsonResponse({ ok: false, error: 'La contraseña debe tener al menos 8 caracteres.' }, 400);
      }
      if (!body.isMinorWithConsent) {
        return jsonResponse(
          { ok: false, error: 'Confirma mayoría de edad o permiso de padre/tutor.' },
          400
        );
      }

      const store = getStoreInstance();
      const accounts = await loadAccountsFromStore(store);
      if (accounts.some((acc) => acc.email.toLowerCase() === email)) {
        return jsonResponse(
          { ok: false, error: 'Ya existe una cuenta registrada con este correo electrónico.' },
          409
        );
      }

      const siteCfg = (await store.get(KEYS.SITE_CONFIG, { type: 'json' })) as {
        coupons?: StoredCouponDef[];
      } | null;
      const availableCoupons =
        Array.isArray(siteCfg?.coupons) && siteCfg.coupons.length > 0
          ? siteCfg.coupons
          : [DEFAULT_WELCOME_COUPON];
      const welcomeDefs = availableCoupons.filter(
        (c) => c && c.active !== false && c.isWelcomeCoupon && !isCouponExpired(c.expiresAt)
      );
      const initialCoupons = (welcomeDefs.length > 0 ? welcomeDefs : [DEFAULT_WELCOME_COUPON]).map(
        toUserCoupon
      );

      const now = new Date().toISOString();
      const newAccount: StoredUserAccount = {
        id: `usr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        masterlistId: generateMasterlistId(accounts.length),
        fullName,
        email,
        whatsapp,
        socialHandle: socialHandle || undefined,
        passwordHash: hashPasswordScrypt(password),
        isMinorWithConsent: Boolean(body.isMinorWithConsent),
        termsAcceptedAt: typeof body.termsAcceptedAt === 'string' ? body.termsAcceptedAt : now,
        termsVersion: typeof body.termsVersion === 'string' ? body.termsVersion : '1.0',
        saldoFavorMxn: 0,
        orders: [],
        coupons: initialCoupons,
        createdAt: now,
      };

      await store.setJSON(KEYS.ACCOUNTS, [...accounts, newAccount]);
      const secret = await getSessionSecret();
      const expiresAt = Date.now() + USER_SESSION_TTL_MS;
      const token = signToken(
        { role: 'user', userId: newAccount.id, email: newAccount.email, exp: expiresAt },
        secret
      );
      return jsonResponse({ ok: true, user: sanitizeUser(newAccount), token, expiresAt }, 201);
    }

    if (path === '/api/auth/login' && method === 'POST') {
      const clientKey = `login:${getClientKey(req, context)}`;
      if (isRateLimited(clientKey, 12)) {
        return jsonResponse({ ok: false, error: 'Demasiados intentos. Espera unos minutos.' }, 429);
      }
      const body = await readJsonBody<{ email?: string; password?: string }>(req);
      const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body?.password === 'string' ? body.password : '';
      if (!email || !password) {
        return jsonResponse({ ok: false, error: 'Ingresa tu correo y contraseña.' }, 400);
      }
      const store = getStoreInstance();
      const accounts = await loadAccountsFromStore(store);
      const found = accounts.find((acc) => acc.email.toLowerCase() === email);
      if (!found || !verifyPassword(password, found.passwordHash)) {
        recordFailedAttempt(clientKey);
        return jsonResponse(
          {
            ok: false,
            error: found
              ? 'La contraseña ingresada es incorrecta.'
              : 'No encontramos una cuenta registrada con ese correo.',
          },
          401
        );
      }
      clearAttempts(clientKey);
      const secret = await getSessionSecret();
      const expiresAt = Date.now() + USER_SESSION_TTL_MS;
      const token = signToken(
        { role: 'user', userId: found.id, email: found.email, exp: expiresAt },
        secret
      );
      return jsonResponse({ ok: true, user: sanitizeUser(found), token, expiresAt });
    }

    if (path === '/api/auth/me' && method === 'GET') {
      const secret = await getSessionSecret();
      const session = verifyToken(req.headers.get('authorization'), secret);
      if (!session || session.role !== 'user' || !session.userId) {
        return jsonResponse({ ok: false, error: 'Sesión no válida.' }, 401);
      }
      const store = getStoreInstance();
      const accounts = await loadAccountsFromStore(store);
      const found = accounts.find((acc) => acc.id === session.userId);
      if (!found) return jsonResponse({ ok: false, error: 'Cuenta no encontrada.' }, 404);
      return jsonResponse({ ok: true, user: sanitizeUser(found) });
    }

    if (path === '/api/auth/me' && method === 'PUT') {
      const secret = await getSessionSecret();
      const session = verifyToken(req.headers.get('authorization'), secret);
      if (!session || session.role !== 'user' || !session.userId) {
        return jsonResponse({ ok: false, error: 'Sesión no válida.' }, 401);
      }
      const body = await readJsonBody<{
        orders?: unknown[];
        fullName?: string;
        whatsapp?: string;
        socialHandle?: string;
        savedAddresses?: unknown[];
      }>(req);
      if (!body) return jsonResponse({ ok: false, error: 'Solicitud inválida.' }, 400);
      const store = getStoreInstance();
      const accounts = await loadAccountsFromStore(store);
      const idx = accounts.findIndex((acc) => acc.id === session.userId);
      if (idx === -1) return jsonResponse({ ok: false, error: 'Cuenta no encontrada.' }, 404);
      const current = accounts[idx];
      // Prevent clients from modifying saldoFavorMxn, masterlistId, or passwordHash
      const updated: StoredUserAccount = {
        ...current,
        fullName:
          typeof body.fullName === 'string' && body.fullName.trim().length >= 3
            ? body.fullName.trim()
            : current.fullName,
        whatsapp:
          typeof body.whatsapp === 'string' && body.whatsapp.trim().length >= 10
            ? body.whatsapp.trim()
            : current.whatsapp,
        socialHandle:
          typeof body.socialHandle === 'string' ? body.socialHandle.trim() || undefined : current.socialHandle,
        orders: Array.isArray(body.orders) ? body.orders : current.orders,
        savedAddresses: Array.isArray(body.savedAddresses)
          ? body.savedAddresses.slice(0, 20)
          : current.savedAddresses || [],
      };
      accounts[idx] = updated;
      await store.setJSON(KEYS.ACCOUNTS, accounts);
      return jsonResponse({ ok: true, user: sanitizeUser(updated) });
    }

    // -------- Customer & Admin Coupons --------
    if (path === '/api/coupons/redeem' && method === 'POST') {
      const secret = await getSessionSecret();
      const session = verifyToken(req.headers.get('authorization'), secret);
      if (!session || session.role !== 'user' || !session.userId) {
        return jsonResponse({ ok: false, error: 'Inicia sesión para canjear un cupón.' }, 401);
      }
      const body = await readJsonBody<{ code?: string }>(req);
      const code = typeof body?.code === 'string' ? body.code.trim().toUpperCase() : '';
      if (!code) {
        return jsonResponse({ ok: false, error: 'Escribe el código del cupón.' }, 400);
      }
      const store = getStoreInstance();
      const siteCfg = (await store.get(KEYS.SITE_CONFIG, { type: 'json' })) as {
        coupons?: StoredCouponDef[];
      } | null;
      const catalog =
        Array.isArray(siteCfg?.coupons) && siteCfg.coupons.length > 0
          ? siteCfg.coupons
          : [DEFAULT_WELCOME_COUPON];
      const match = catalog.find(
        (c) => c && c.code && c.code.trim().toUpperCase() === code && c.active !== false
      );
      if (!match) {
        return jsonResponse({ ok: false, error: 'Cupón no válido o inactivo.' }, 404);
      }
      if (isCouponExpired(match.expiresAt)) {
        return jsonResponse({ ok: false, error: 'Este cupón ya expiró.' }, 400);
      }
      const accounts = await loadAccountsFromStore(store);
      const idx = accounts.findIndex((a) => a.id === session.userId);
      if (idx === -1) return jsonResponse({ ok: false, error: 'Cuenta no encontrada.' }, 404);
      const user = accounts[idx];
      const currentCoupons = Array.isArray(user.coupons) ? user.coupons : [];
      if (currentCoupons.some((c) => c.code.toUpperCase() === code)) {
        return jsonResponse({ ok: false, error: 'Ya tienes este cupón en tu cuenta.' }, 409);
      }
      const nextCoupon = toUserCoupon(match);
      const updatedUser: StoredUserAccount = {
        ...user,
        coupons: [nextCoupon, ...currentCoupons],
      };
      accounts[idx] = updatedUser;
      await store.setJSON(KEYS.ACCOUNTS, accounts);
      return jsonResponse({ ok: true, coupon: nextCoupon, user: sanitizeUser(updatedUser) });
    }

    if (path === '/api/coupons/use' && method === 'POST') {
      const secret = await getSessionSecret();
      const session = verifyToken(req.headers.get('authorization'), secret);
      if (!session || session.role !== 'user' || !session.userId) {
        return jsonResponse({ ok: false, error: 'Sesión no válida.' }, 401);
      }
      const body = await readJsonBody<{ code?: string }>(req);
      const code = typeof body?.code === 'string' ? body.code.trim().toUpperCase() : '';
      if (!code) return jsonResponse({ ok: false, error: 'Código inválido.' }, 400);
      const store = getStoreInstance();
      const accounts = await loadAccountsFromStore(store);
      const idx = accounts.findIndex((a) => a.id === session.userId);
      if (idx === -1) return jsonResponse({ ok: false, error: 'Cuenta no encontrada.' }, 404);
      const user = accounts[idx];
      const currentCoupons = Array.isArray(user.coupons) ? user.coupons : [];
      const cIdx = currentCoupons.findIndex(
        (c) => c.code.toUpperCase() === code && !c.used && !isCouponExpired(c.expiresAt)
      );
      if (cIdx === -1) {
        return jsonResponse({ ok: false, error: 'Cupón no disponible o ya usado.' }, 400);
      }
      const nextCoupons = currentCoupons.map((c, i) =>
        i === cIdx ? { ...c, used: true, usedAt: new Date().toISOString() } : c
      );
      const updatedUser: StoredUserAccount = { ...user, coupons: nextCoupons };
      accounts[idx] = updatedUser;
      await store.setJSON(KEYS.ACCOUNTS, accounts);
      return jsonResponse({ ok: true, user: sanitizeUser(updatedUser) });
    }

    if (path === '/api/admin/coupons/grant' && method === 'POST') {
      const secret = await getSessionSecret();
      const auth = requireAdmin(req, secret, 'Sesión de administrador requerida.');
      if (!auth.ok) return auth.response;
      const body = await readJsonBody<{ coupon?: StoredCouponDef; targetEmail?: string }>(req);
      const def = body?.coupon;
      if (!def || typeof def.code !== 'string' || !def.code.trim()) {
        return jsonResponse({ ok: false, error: 'Cupón inválido.' }, 400);
      }
      const targetEmail =
        typeof body?.targetEmail === 'string' ? body.targetEmail.trim().toLowerCase() : '';
      const normCode = def.code.trim().toUpperCase();
      const store = getStoreInstance();
      const accounts = await loadAccountsFromStore(store);
      let grantedCount = 0;
      const updated = accounts.map((acc) => {
        if (targetEmail && acc.email.toLowerCase() !== targetEmail) return acc;
        const currentCoupons = Array.isArray(acc.coupons) ? acc.coupons : [];
        if (currentCoupons.some((c) => c.code.toUpperCase() === normCode && !c.used)) {
          return acc;
        }
        grantedCount += 1;
        return {
          ...acc,
          coupons: [toUserCoupon(def), ...currentCoupons],
        };
      });
      await store.setJSON(KEYS.ACCOUNTS, updated);
      return jsonResponse({ ok: true, grantedCount, accounts: updated.map(sanitizeUser) });
    }

    // -------- Customer Shipment Requests & Payment Receipts --------
    if (path === '/api/shipments/mine' && method === 'GET') {
      const secret = await getSessionSecret();
      const session = verifyToken(req.headers.get('authorization'), secret);
      if (!session || session.role !== 'user' || !session.userId) {
        return jsonResponse({ ok: false, error: 'Sesión no válida.' }, 401);
      }
      const store = getStoreInstance();
      const accounts = await loadAccountsFromStore(store);
      const user = accounts.find((a) => a.id === session.userId);
      if (!user) return jsonResponse({ ok: false, error: 'Cuenta no encontrada.' }, 404);
      const ops = ((await store.get(KEYS.ADMIN_OPS, { type: 'json' })) || {
        shipments: [],
        lockers: [],
        quotes: [],
      }) as { shipments?: Array<{ masterlistId?: string }> };
      const mine = (Array.isArray(ops.shipments) ? ops.shipments : []).filter(
        (s) => s.masterlistId === user.masterlistId
      );
      return jsonResponse({ ok: true, shipments: mine });
    }

    if (path === '/api/shipments/request' && method === 'POST') {
      const secret = await getSessionSecret();
      const session = verifyToken(req.headers.get('authorization'), secret);
      if (!session || session.role !== 'user' || !session.userId) {
        return jsonResponse({ ok: false, error: 'Inicia sesión para solicitar un envío.' }, 401);
      }
      const body = await readJsonBody<{
        deliveryType?: 'paqueteria_privada' | 'correos' | 'entrega_personal';
        privateCarrier?: string;
        transitLine?: string;
        notes?: string;
        saveAddress?: boolean;
        address?: {
          label?: string;
          fullName?: string;
          phone?: string;
          street?: string;
          neighborhood?: string;
          cityState?: string;
          postalCode?: string;
          references?: string;
        };
      }>(req);
      if (!body || !body.deliveryType) {
        return jsonResponse({ ok: false, error: 'Datos de envío incompletos.' }, 400);
      }

      let carrierLabel = 'Correos de México';
      let cleanPrivateCarrier: string | undefined;
      let cleanTransitLine: string | undefined;
      if (body.deliveryType === 'paqueteria_privada') {
        const chosen = String(body.privateCarrier || '').trim();
        if (!['DHL', 'Estafeta', 'FedEx'].includes(chosen)) {
          return jsonResponse(
            { ok: false, error: 'Selecciona DHL, Estafeta o FedEx.' },
            400
          );
        }
        cleanPrivateCarrier = chosen;
        carrierLabel = `Paquetería privada (${chosen})`;
      } else if (body.deliveryType === 'entrega_personal') {
        const line = String(body.transitLine || '').trim();
        if (!line) {
          return jsonResponse(
            { ok: false, error: 'Indica la línea o estación de entrega personal.' },
            400
          );
        }
        cleanTransitLine = line.slice(0, 120);
        carrierLabel = `Entrega personal · ${cleanTransitLine}`;
      }

      const addr = body.address || {};
      const fullName = String(addr.fullName || '').trim();
      const phone = String(addr.phone || '').trim();
      const street = String(addr.street || '').trim();
      const neighborhood = String(addr.neighborhood || '').trim();
      const cityState = String(addr.cityState || '').trim();
      const postalCode = String(addr.postalCode || '').trim();
      const references = String(addr.references || '').trim();

      if (body.deliveryType !== 'entrega_personal') {
        if (!fullName || !phone || !street || !neighborhood || !cityState || !postalCode) {
          return jsonResponse(
            {
              ok: false,
              error: 'Completa nombre, teléfono, calle y número, colonia, ciudad/estado y CP.',
            },
            400
          );
        }
      } else if (!fullName || !phone) {
        return jsonResponse(
          { ok: false, error: 'Ingresa nombre y teléfono de contacto para la entrega.' },
          400
        );
      }

      const store = getStoreInstance();
      const accounts = await loadAccountsFromStore(store);
      const userIdx = accounts.findIndex((a) => a.id === session.userId);
      if (userIdx === -1) return jsonResponse({ ok: false, error: 'Cuenta no encontrada.' }, 404);
      const user = accounts[userIdx];

      const formattedDest =
        body.deliveryType === 'entrega_personal'
          ? `Entrega personal — ${cleanTransitLine}${street ? ` (${street})` : ''}`
          : [
              street,
              neighborhood ? `Col. ${neighborhood}` : '',
              cityState,
              postalCode ? `CP ${postalCode}` : '',
            ]
              .filter(Boolean)
              .join(', ');

      const ops = ((await store.get(KEYS.ADMIN_OPS, { type: 'json' })) || {
        shipments: [],
        lockers: [],
        quotes: [],
      }) as { shipments?: unknown[]; lockers?: unknown[]; quotes?: unknown[] };
      const shipments = Array.isArray(ops.shipments) ? ops.shipments : [];

      const newShipment = {
        id: `ship_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
        code: `#ENV-2026-${423 + shipments.length}`,
        clientName: fullName,
        masterlistId: user.masterlistId,
        destination: formattedDest,
        carrier: carrierLabel,
        weightKg: 1.0,
        trackingCode: '',
        status: 'por_cotizar',
        notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : '',
        deliveryType: body.deliveryType,
        privateCarrier: cleanPrivateCarrier,
        transitLine: cleanTransitLine,
        shippingPhone: phone,
        shippingReferences: references,
        createdAt: new Date().toISOString(),
      };

      await store.setJSON(KEYS.ADMIN_OPS, {
        shipments: [newShipment, ...shipments],
        lockers: Array.isArray(ops.lockers) ? ops.lockers : [],
        quotes: Array.isArray(ops.quotes) ? ops.quotes : [],
      });

      // Optionally persist the shipping address in the user's savedAddresses
      let updatedUser = user;
      if (body.saveAddress && body.deliveryType !== 'entrega_personal' && street) {
        const existingAddrs = Array.isArray(user.savedAddresses) ? user.savedAddresses : [];
        const newAddr = {
          id: `addr_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
          label: String(addr.label || '').trim() || neighborhood || cityState,
          fullName,
          phone,
          street,
          neighborhood,
          cityState,
          postalCode,
          references: references || undefined,
          createdAt: new Date().toISOString(),
        };
        updatedUser = {
          ...user,
          savedAddresses: [newAddr, ...existingAddrs].slice(0, 20),
        };
        accounts[userIdx] = updatedUser;
        await store.setJSON(KEYS.ACCOUNTS, accounts);
      }

      return jsonResponse({ ok: true, shipment: newShipment, user: sanitizeUser(updatedUser) }, 201);
    }

    if (path === '/api/receipts/mine' && method === 'GET') {
      const secret = await getSessionSecret();
      const session = verifyToken(req.headers.get('authorization'), secret);
      if (!session || session.role !== 'user' || !session.userId) {
        return jsonResponse({ ok: false, error: 'Sesión no válida.' }, 401);
      }
      const store = getStoreInstance();
      const all = ((await store.get(KEYS.PAYMENT_RECEIPTS, { type: 'json' })) || []) as Array<{
        userId?: string;
      }>;
      return jsonResponse({
        ok: true,
        receipts: (Array.isArray(all) ? all : []).filter((r) => r.userId === session.userId),
      });
    }

    if (path === '/api/receipts' && method === 'POST') {
      const secret = await getSessionSecret();
      const session = verifyToken(req.headers.get('authorization'), secret);
      if (!session || session.role !== 'user' || !session.userId) {
        return jsonResponse({ ok: false, error: 'Inicia sesión para subir tu comprobante.' }, 401);
      }
      const body = await readJsonBody<{
        orderCode?: string;
        amountMxn?: number;
        method?: string;
        notes?: string;
        fileName?: string;
        fileType?: string;
        fileDataUrl?: string;
      }>(req);
      const amount = Number(body?.amountMxn);
      const fileDataUrl = typeof body?.fileDataUrl === 'string' ? body.fileDataUrl.trim() : '';
      const fileName = typeof body?.fileName === 'string' ? body.fileName.trim().slice(0, 120) : '';
      const fileType = typeof body?.fileType === 'string' ? body.fileType.trim().slice(0, 80) : '';

      if (!Number.isFinite(amount) || amount <= 0) {
        return jsonResponse({ ok: false, error: 'Ingresa un monto válido mayor a $0.' }, 400);
      }
      if (!fileDataUrl || (!fileDataUrl.startsWith('data:image/') && !fileDataUrl.startsWith('data:application/pdf'))) {
        return jsonResponse(
          { ok: false, error: 'Adjunta la imagen o PDF de tu comprobante de pago.' },
          400
        );
      }
      if (fileDataUrl.length > 1_200_000) {
        return jsonResponse(
          { ok: false, error: 'El comprobante es demasiado grande (máx. ~850 KB). Usa una captura más ligera.' },
          400
        );
      }

      const store = getStoreInstance();
      const accounts = await loadAccountsFromStore(store);
      const user = accounts.find((a) => a.id === session.userId);
      if (!user) return jsonResponse({ ok: false, error: 'Cuenta no encontrada.' }, 404);

      const all = ((await store.get(KEYS.PAYMENT_RECEIPTS, { type: 'json' })) || []) as unknown[];
      const newReceipt = {
        id: `rcpt_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
        userId: user.id,
        masterlistId: user.masterlistId,
        clientName: user.fullName,
        clientEmail: user.email,
        orderCode: typeof body?.orderCode === 'string' ? body.orderCode.trim().slice(0, 60) : '',
        amountMxn: amount,
        method: typeof body?.method === 'string' ? body.method.trim().slice(0, 80) : 'Transferencia',
        notes: typeof body?.notes === 'string' ? body.notes.trim().slice(0, 300) : '',
        fileName: fileName || 'comprobante',
        fileType: fileType || 'image/jpeg',
        fileDataUrl,
        status: 'pendiente',
        createdAt: new Date().toISOString(),
      };
      await store.setJSON(KEYS.PAYMENT_RECEIPTS, [newReceipt, ...(Array.isArray(all) ? all : [])]);
      return jsonResponse({ ok: true, receipt: newReceipt }, 201);
    }

    if (path === '/api/admin/receipts' && method === 'GET') {
      const secret = await getSessionSecret();
      const auth = requireAdmin(req, secret, 'Sesión de administrador requerida.');
      if (!auth.ok) return auth.response;
      const store = getStoreInstance();
      const all = ((await store.get(KEYS.PAYMENT_RECEIPTS, { type: 'json' })) || []) as unknown[];
      return jsonResponse({ ok: true, receipts: Array.isArray(all) ? all : [] });
    }

    if (path.startsWith('/api/admin/receipts/') && method === 'PUT') {
      const secret = await getSessionSecret();
      const auth = requireAdmin(req, secret, 'Sesión de administrador requerida.');
      if (!auth.ok) return auth.response;
      const receiptId = decodeURIComponent(path.slice('/api/admin/receipts/'.length));
      const body = await readJsonBody<{ status?: 'pendiente' | 'verificado' | 'rechazado' }>(req);
      if (!body?.status || !['pendiente', 'verificado', 'rechazado'].includes(body.status)) {
        return jsonResponse({ ok: false, error: 'Estado inválido.' }, 400);
      }
      const store = getStoreInstance();
      const all = ((await store.get(KEYS.PAYMENT_RECEIPTS, { type: 'json' })) || []) as Array<{
        id: string;
        status: string;
      }>;
      const next = (Array.isArray(all) ? all : []).map((r) =>
        r.id === receiptId ? { ...r, status: body.status! } : r
      );
      await store.setJSON(KEYS.PAYMENT_RECEIPTS, next);
      return jsonResponse({ ok: true });
    }

    // -------- Google Apps Script Web App Sync (Admin only) --------
    if (path === '/api/apps-script/config' && method === 'GET') {
      const secret = await getSessionSecret();
      const auth = requireAdmin(req, secret, 'Sesión de administrador requerida.');
      if (!auth.ok) return auth.response;
      const store = getStoreInstance();
      const { cfg, source } = await resolveAppsScriptConfig(store);
      return jsonResponse({
        ok: true,
        configured: Boolean(cfg),
        source,
        url: cfg?.url || '',
        hasToken: Boolean(cfg?.token),
        updatedAt: cfg?.updatedAt || null,
      });
    }

    if (path === '/api/apps-script/config' && method === 'PUT') {
      const secret = await getSessionSecret();
      const auth = requireAdmin(req, secret, 'Sesión de administrador requerida.');
      if (!auth.ok) return auth.response;
      const body = await readJsonBody<{ url?: string; token?: string }>(req);
      const urlInput = typeof body?.url === 'string' ? body.url.trim() : '';
      const tokenInput = typeof body?.token === 'string' ? body.token.trim() : '';
      if (!isValidAppsScriptUrl(urlInput)) {
        return jsonResponse(
          {
            ok: false,
            error:
              'Usa la URL de implementación Web App que empieza con https://script.google.com/ y termina en /exec.',
          },
          400
        );
      }
      const testCfg: StoredAppsScriptConfig = {
        url: urlInput,
        token: tokenInput || undefined,
        updatedAt: new Date().toISOString(),
      };
      const ping = await callAppsScript(testCfg, { action: 'ping' });
      if (!ping.ok) {
        return jsonResponse({ ok: false, error: ping.error }, 502);
      }
      const store = getStoreInstance();
      await store.setJSON(KEYS.APPS_SCRIPT_CONFIG, testCfg);
      return jsonResponse({
        ok: true,
        configured: true,
        url: testCfg.url,
        hasToken: Boolean(testCfg.token),
        spreadsheetTitle: ping.data?.spreadsheetTitle || '',
        spreadsheetUrl: ping.data?.spreadsheetUrl || '',
        tabs: ping.data?.tabs || [],
      });
    }

    if (path === '/api/apps-script/push' && method === 'POST') {
      const secret = await getSessionSecret();
      const auth = requireAdmin(req, secret, 'Sesión de administrador requerida.');
      if (!auth.ok) return auth.response;
      const store = getStoreInstance();
      const { cfg } = await resolveAppsScriptConfig(store);
      if (!cfg) {
        return jsonResponse(
          { ok: false, error: 'Primero guarda la URL de Google Apps Script.' },
          400
        );
      }
      const [siteCfg, ops, accounts] = await Promise.all([
        store.get(KEYS.SITE_CONFIG, { type: 'json' }),
        store.get(KEYS.ADMIN_OPS, { type: 'json' }),
        loadAccountsFromStore(store),
      ]);
      const body = await readJsonBody<{ config?: unknown; ops?: unknown }>(req);
      const result = await callAppsScript(cfg, {
        action: 'push',
        data: {
          config: body?.config ?? siteCfg ?? {},
          ops: body?.ops ?? ops ?? {},
          accounts: accounts.map(sanitizeUser),
        },
      });
      if (!result.ok) {
        return jsonResponse({ ok: false, error: result.error }, 502);
      }
      return jsonResponse({
        ok: true,
        spreadsheetTitle: result.data?.spreadsheetTitle || '',
        spreadsheetUrl: result.data?.spreadsheetUrl || '',
        syncedAt: result.data?.syncedAt || new Date().toISOString(),
      });
    }

    if (path === '/api/apps-script/pull' && method === 'POST') {
      const secret = await getSessionSecret();
      const auth = requireAdmin(req, secret, 'Sesión de administrador requerida.');
      if (!auth.ok) return auth.response;
      const store = getStoreInstance();
      const { cfg } = await resolveAppsScriptConfig(store);
      if (!cfg) {
        return jsonResponse(
          { ok: false, error: 'Primero guarda la URL de Google Apps Script.' },
          400
        );
      }
      const result = await callAppsScript(cfg, { action: 'pull' });
      if (!result.ok || !result.data?.data) {
        return jsonResponse({ ok: false, error: result.error || 'No se pudieron leer datos.' }, 502);
      }
      const imported = result.data.data as {
        products?: unknown[];
        shipments?: unknown[];
        lockers?: unknown[];
        quotes?: unknown[];
        configPatch?: Record<string, unknown>;
        spreadsheetTitle?: string;
        spreadsheetUrl?: string;
      };
      // Persist imported ops & site config patch into Netlify Blobs
      const nextOps = {
        shipments: Array.isArray(imported.shipments) ? imported.shipments : [],
        lockers: Array.isArray(imported.lockers) ? imported.lockers : [],
        quotes: Array.isArray(imported.quotes) ? imported.quotes : [],
      };
      await store.setJSON(KEYS.ADMIN_OPS, nextOps);
      const currentSiteCfg = ((await store.get(KEYS.SITE_CONFIG, { type: 'json' })) || {}) as Record<
        string,
        unknown
      >;
      await store.setJSON(KEYS.SITE_CONFIG, {
        ...currentSiteCfg,
        ...(imported.configPatch || {}),
        products: Array.isArray(imported.products) ? imported.products : currentSiteCfg.products || [],
        updatedAt: new Date().toISOString(),
      });
      return jsonResponse({ ok: true, data: imported });
    }

    // -------- Brevo email send (Admin only) --------
    if (path === '/api/email/send' && method === 'POST') {
      const secret = await getSessionSecret();
      const auth = requireAdmin(
        req,
        secret,
        'Inicia sesión como administrador para enviar correos.'
      );
      if (!auth.ok) return auth.response;
      const apiKey = getEnv('BREVO_API_KEY');
      const senderEmail = getEnv('BREVO_SENDER_EMAIL');
      const senderName = getEnv('BREVO_SENDER_NAME') || 'DOMODACHI SHOP';
      if (!apiKey) {
        return jsonResponse({ ok: false, error: 'BREVO_API_KEY no está configurada en Netlify.' }, 400);
      }
      if (!senderEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail)) {
        return jsonResponse(
          { ok: false, error: 'Configura BREVO_SENDER_EMAIL en Netlify con un remitente verificado en Brevo.' },
          400
        );
      }
      const body = await readJsonBody<{
        to?: string;
        toName?: string;
        subject?: string;
        message?: string;
      }>(req);
      const toEmail = typeof body?.to === 'string' ? body.to.trim() : '';
      const toName = typeof body?.toName === 'string' ? body.toName.trim().slice(0, 100) : '';
      const subject = typeof body?.subject === 'string' ? body.subject.trim() : '';
      const message = typeof body?.message === 'string' ? body.message.trim() : '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
        return jsonResponse({ ok: false, error: 'El correo destinatario no es válido.' }, 400);
      }
      if (!subject || subject.length > 160) {
        return jsonResponse({ ok: false, error: 'El asunto es obligatorio (máx. 160 caracteres).' }, 400);
      }
      if (!message || message.length > 5000) {
        return jsonResponse({ ok: false, error: 'El mensaje es obligatorio (máx. 5000 caracteres).' }, 400);
      }
      const safeBodyHtml = `
        <div style="font-family:Poppins,Arial,sans-serif;background:#121013;color:#FAF5F7;padding:24px;border-radius:16px;max-width:560px;margin:0 auto;">
          <div style="color:#F279AE;font-weight:700;font-size:14px;letter-spacing:0.06em;text-transform:uppercase;margin-bottom:8px;">
            ${escapeHtml(senderName)}
          </div>
          <h2 style="margin:0 0 16px;font-size:20px;color:#FAF5F7;">${escapeHtml(subject)}</h2>
          <div style="background:#1B171D;border:1px solid #2E242B;border-radius:12px;padding:16px;font-size:14px;line-height:1.6;color:#E8DDE2;white-space:pre-line;">
            ${escapeHtml(message)}
          </div>
        </div>
      `;
      const brevoRes = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          'api-key': apiKey,
        },
        body: JSON.stringify({
          sender: { name: senderName, email: senderEmail },
          to: [{ email: toEmail, name: toName || toEmail }],
          subject,
          htmlContent: safeBodyHtml,
          textContent: message,
        }),
      });
      if (!brevoRes.ok) {
        const errData = (await brevoRes.json().catch(() => ({}))) as { message?: string };
        return jsonResponse(
          { ok: false, error: errData.message || `Brevo rechazó el envío (HTTP ${brevoRes.status}).` },
          brevoRes.status === 401 ? 401 : 502
        );
      }
      const result = (await brevoRes.json().catch(() => ({}))) as { messageId?: string };
      return jsonResponse({ ok: true, messageId: result.messageId || null });
    }

    return jsonResponse({ error: 'Ruta de API no encontrada.' }, 404);
  } catch (err) {
    console.error('API error:', err);
    return jsonResponse({ error: 'Error interno del servidor.' }, 500);
  }
}

import crypto from 'node:crypto';
import path from 'node:path';
import express, { NextFunction, Request, Response } from 'express';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

// Simple in-memory rate limiter for PIN attempts
const pinAttempts = new Map<string, { count: number; resetAt: number }>();

function getClientKey(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const entry = pinAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    return false;
  }
  return entry.count >= 8;
}

function recordFailedPin(key: string): void {
  const now = Date.now();
  const entry = pinAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    pinAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
}

function clearPinAttempts(key: string): void {
  pinAttempts.delete(key);
}

function signAdminSession(role: string): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ role, expiresAt })).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

function verifyAdminSession(authHeader: string | undefined): { valid: boolean; role?: string } {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { valid: false };
  }
  const raw = authHeader.slice('Bearer '.length).trim();
  const parts = raw.split('.');
  if (parts.length !== 2) return { valid: false };
  const [payload, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false };
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      expiresAt?: number;
    };
    if (!parsed.expiresAt || parsed.expiresAt < Date.now()) {
      return { valid: false };
    }
    return { valid: true, role: parsed.role };
  } catch {
    return { valid: false };
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function timingSafeHexEquals(aHex: string, bHex: string): boolean {
  const aNorm = aHex.trim().toLowerCase();
  const bNorm = bHex.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(aNorm) || !/^[0-9a-f]{64}$/.test(bNorm)) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(aNorm, 'hex'), Buffer.from(bNorm, 'hex'));
}

// ---------- API Routes ----------

app.get('/api/config/status', (_req: Request, res: Response) => {
  const hasAdminPin = Boolean(
    process.env.ADMIN_PIN_HASH && /^[0-9a-fA-F]{64}$/.test(process.env.ADMIN_PIN_HASH.trim())
  );
  const hasBrevoKey = Boolean(process.env.BREVO_API_KEY && process.env.BREVO_API_KEY.trim());
  const hasBrevoSender = Boolean(
    process.env.BREVO_SENDER_EMAIL &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(process.env.BREVO_SENDER_EMAIL.trim())
  );
  res.json({
    hasAdminPin,
    hasBrevoKey,
    hasBrevoSender,
  });
});

app.post('/api/admin/verify-pin', (req: Request, res: Response) => {
  const configuredHash = process.env.ADMIN_PIN_HASH?.trim() || '';
  if (!configuredHash || !/^[0-9a-fA-F]{64}$/.test(configuredHash)) {
    res.status(400).json({
      configured: false,
      ok: false,
      error: 'ADMIN_PIN_HASH no está configurado en Secrets.',
    });
    return;
  }

  const clientKey = getClientKey(req);
  if (isRateLimited(clientKey)) {
    res.status(429).json({
      configured: true,
      ok: false,
      error: 'Demasiados intentos. Espera unos minutos antes de volver a intentar.',
    });
    return;
  }

  const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
  if (!pin || pin.length > 128) {
    res.status(400).json({
      configured: true,
      ok: false,
      error: 'Ingresa un PIN válido.',
    });
    return;
  }

  const candidateHash = crypto.createHash('sha256').update(pin, 'utf8').digest('hex');
  const match = timingSafeHexEquals(candidateHash, configuredHash);

  if (!match) {
    recordFailedPin(clientKey);
    res.status(401).json({
      configured: true,
      ok: false,
      error: 'El PIN ingresado no es correcto.',
    });
    return;
  }

  clearPinAttempts(clientKey);
  const { token, expiresAt } = signAdminSession('admin');
  res.json({
    configured: true,
    ok: true,
    token,
    expiresAt,
  });
});

app.post('/api/admin/verify-session', (req: Request, res: Response) => {
  const session = verifyAdminSession(req.headers.authorization);
  if (!session.valid) {
    res.status(401).json({ valid: false });
    return;
  }
  res.json({ valid: true, role: session.role });
});

app.post('/api/email/send', async (req: Request, res: Response) => {
  const session = verifyAdminSession(req.headers.authorization);
  if (!session.valid) {
    res.status(401).json({
      ok: false,
      error: 'Inicia sesión como administrador con tu PIN para enviar correos.',
    });
    return;
  }

  const apiKey = process.env.BREVO_API_KEY?.trim();
  const senderEmail = process.env.BREVO_SENDER_EMAIL?.trim();
  const senderName = process.env.BREVO_SENDER_NAME?.trim() || 'DOMODACHI SHOP';

  if (!apiKey) {
    res.status(400).json({
      ok: false,
      error: 'BREVO_API_KEY no está configurada en Secrets.',
    });
    return;
  }

  if (!senderEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail)) {
    res.status(400).json({
      ok: false,
      error: 'Configura BREVO_SENDER_EMAIL en Secrets con un remitente verificado en Brevo.',
    });
    return;
  }

  const toEmail = typeof req.body?.to === 'string' ? req.body.to.trim() : '';
  const toName = typeof req.body?.toName === 'string' ? req.body.toName.trim().slice(0, 100) : '';
  const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
    res.status(400).json({ ok: false, error: 'El correo destinatario no es válido.' });
    return;
  }
  if (!subject || subject.length > 160) {
    res.status(400).json({ ok: false, error: 'El asunto es obligatorio (máx. 160 caracteres).' });
    return;
  }
  if (!message || message.length > 5000) {
    res.status(400).json({ ok: false, error: 'El mensaje es obligatorio (máx. 5000 caracteres).' });
    return;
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

  try {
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
      res.status(brevoRes.status === 401 ? 401 : 502).json({
        ok: false,
        error: errData.message || `Brevo rechazó el envío (HTTP ${brevoRes.status}).`,
      });
      return;
    }

    const result = (await brevoRes.json().catch(() => ({}))) as { messageId?: string };
    res.json({ ok: true, messageId: result.messageId || null });
  } catch {
    res.status(502).json({
      ok: false,
      error: 'No se pudo conectar con Brevo para enviar el correo.',
    });
  }
});

// Unknown API route handler
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Ruta de API no encontrada.' });
});

// Error handler (no stack traces leaked)
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (err && 'status' in err && (err as { status?: number }).status === 400) {
    res.status(400).json({ error: 'Solicitud inválida.' });
    return;
  }
  res.status(500).json({ error: 'Error interno del servidor.' });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DOMODACHI SHOP server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

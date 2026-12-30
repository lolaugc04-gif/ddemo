import { FormEvent, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  Check,
  Database,
  ExternalLink,
  Link2,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Upload,
  Download,
  X,
} from 'lucide-react';
import { SiteConfig } from '../data/siteConfig';
import {
  AdminOpsData,
  LockerItem,
  QuoteItem,
  ShipmentItem,
} from '../data/adminData';
import { UserAccount } from '../utils/storage';
import {
  initGoogleSheetsAuth,
  isFirebaseSheetsConfigured,
  signInWithGoogleForSheets,
  signOutGoogleForSheets,
} from '../services/googleAuth';
import {
  REQUIRED_TABS,
  createDomodachiSpreadsheet,
  extractSpreadsheetId,
  inspectAndEnsureTabs,
  loadSavedSpreadsheetId,
  pullFromGoogleSheets,
  pushAllToGoogleSheets,
  saveSpreadsheetId,
} from '../services/googleSheets';
import { GoogleSignInButton } from './GoogleSignInButton';

import {
  apiGetAppsScriptConfig,
  apiPullAppsScript,
  apiPushAppsScript,
  apiSaveAppsScriptConfig,
} from '../services/api';

export interface ServerConfigStatus {
  hasAdminPin: boolean;
  hasBrevoKey: boolean;
  hasBrevoSender: boolean;
  hasEditorAccount?: boolean;
  hasAppsScript?: boolean;
  backend?: string;
}

interface IntegrationsPanelProps {
  config: SiteConfig;
  accounts: UserAccount[];
  ops: AdminOpsData;
  serverStatus: ServerConfigStatus | null;
  adminToken: string | null;
  readOnly?: boolean;
  onReadOnlyBlock?: () => void;
  onRefreshServerStatus: () => void;
  onApplyImportedData: (imported: {
    products: SiteConfig['products'];
    shipments: ShipmentItem[];
    lockers: LockerItem[];
    quotes: QuoteItem[];
    configPatch: Partial<SiteConfig>;
  }) => void;
  onToast: (msg: string) => void;
  onRequestPinUnlock?: (pin: string) => Promise<{ ok: boolean; error?: string }>;
}

type ConfirmAction = null | 'push' | 'pull';

export function IntegrationsPanel({
  config,
  accounts,
  ops,
  serverStatus,
  adminToken,
  readOnly = false,
  onReadOnlyBlock,
  onRefreshServerStatus,
  onApplyImportedData,
  onToast,
  onRequestPinUnlock,
}: IntegrationsPanelProps) {
  // Google Sheets OAuth state (token kept strictly in memory by googleAuth.ts)
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [sheetsToken, setSheetsToken] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Connected spreadsheet state
  const [sheetIdInput, setSheetIdInput] = useState<string>(() => loadSavedSpreadsheetId());
  const [connectedSheetId, setConnectedSheetId] = useState<string>(() => loadSavedSpreadsheetId());
  const [connectedTitle, setConnectedTitle] = useState<string>('');
  const [connectedTabs, setConnectedTabs] = useState<string[]>([]);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);

  // Async action states
  const [sheetsBusy, setSheetsBusy] = useState(false);
  const [sheetsError, setSheetsError] = useState<string | null>(null);
  const [sheetsNeedsReauth, setSheetsNeedsReauth] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);

  // Brevo email test form
  const [testTo, setTestTo] = useState('');
  const [testName, setTestName] = useState('');
  const [testSubject, setTestSubject] = useState(`Prueba de correo · ${config.brandName}`);
  const [testMessage, setTestMessage] = useState(
    'Este es un correo de prueba enviado desde tu panel de administración usando Brevo.'
  );
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailSuccess, setEmailSuccess] = useState<string | null>(null);

  // Optional inline PIN unlock if editor signed in locally
  const [inlinePin, setInlinePin] = useState('');
  const [inlinePinError, setInlinePinError] = useState<string | null>(null);
  const [inlinePinBusy, setInlinePinBusy] = useState(false);

  useEffect(() => {
    const unsubscribe = initGoogleSheetsAuth(
      (user, token) => {
        setGoogleUser(user);
        setSheetsToken(token);
        setSheetsNeedsReauth(false);
      },
      () => {
        setGoogleUser(null);
        setSheetsToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleGoogleError = (err: unknown, fallbackMsg: string) => {
    if (err instanceof Error && err.message === 'AUTH_EXPIRED') {
      setSheetsToken(null);
      setSheetsNeedsReauth(true);
      setSheetsError('Tu sesión de Google Sheets expiró. Vuelve a iniciar sesión con Google.');
      return;
    }
    setSheetsError(err instanceof Error ? err.message : fallbackMsg);
  };

  const handleConnectGoogle = async () => {
    setSheetsError(null);
    setSheetsNeedsReauth(false);
    setAuthBusy(true);
    try {
      const { user, accessToken } = await signInWithGoogleForSheets();
      setGoogleUser(user);
      setSheetsToken(accessToken);
      onToast(`Conectado a Google Sheets como ${user.email || 'usuario'}.`);

      if (connectedSheetId) {
        setSheetsBusy(true);
        try {
          const info = await inspectAndEnsureTabs(accessToken, connectedSheetId);
          setConnectedTitle(info.title);
          setConnectedTabs(info.tabs);
        } catch (err) {
          handleGoogleError(err, 'No se pudo verificar la hoja guardada.');
        } finally {
          setSheetsBusy(false);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('popup')) {
        setSheetsError('Se cerró la ventana de Google antes de completar el inicio de sesión.');
      } else {
        setSheetsError(msg || 'No se pudo conectar con Google Sheets.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    setSheetsError(null);
    setSheetsNeedsReauth(false);
    await signOutGoogleForSheets();
    setGoogleUser(null);
    setSheetsToken(null);
    onToast('Sesión de Google Sheets desconectada.');
  };

  const handleCreateSpreadsheet = async () => {
    if (!sheetsToken) return;
    setSheetsError(null);
    setSheetsBusy(true);
    try {
      const created = await createDomodachiSpreadsheet(sheetsToken, config.brandName);
      saveSpreadsheetId(created.spreadsheetId);
      setConnectedSheetId(created.spreadsheetId);
      setSheetIdInput(created.spreadsheetId);
      setConnectedTitle(created.title);
      setConnectedTabs([...REQUIRED_TABS]);
      onToast('Nueva hoja de Google Sheets creada y conectada.');
    } catch (err) {
      handleGoogleError(err, 'No se pudo crear la hoja de Google Sheets.');
    } finally {
      setSheetsBusy(false);
    }
  };

  const handleConnectExisting = async (e: FormEvent) => {
    e.preventDefault();
    if (!sheetsToken) return;
    setSheetsError(null);
    const extracted = extractSpreadsheetId(sheetIdInput);
    if (!extracted) {
      setSheetsError('Pega un enlace válido de Google Sheets o el ID de la hoja.');
      return;
    }
    setSheetsBusy(true);
    try {
      const info = await inspectAndEnsureTabs(sheetsToken, extracted);
      saveSpreadsheetId(extracted);
      setConnectedSheetId(extracted);
      setSheetIdInput(extracted);
      setConnectedTitle(info.title);
      setConnectedTabs(info.tabs);
      onToast(`Hoja «${info.title}» conectada correctamente.`);
    } catch (err) {
      handleGoogleError(err, 'No se pudo abrir esa hoja. Revisa permisos o el ID.');
    } finally {
      setSheetsBusy(false);
    }
  };

  const handleDisconnectSheet = () => {
    saveSpreadsheetId('');
    setConnectedSheetId('');
    setSheetIdInput('');
    setConnectedTitle('');
    setConnectedTabs([]);
    setLastSyncAt(null);
    onToast('Hoja desvinculada del panel.');
  };

  const executeConfirmedSheetAction = async () => {
    const action = confirmAction;
    setConfirmAction(null);
    if (!action || !sheetsToken || !connectedSheetId) return;

    setSheetsError(null);
    setSheetsBusy(true);
    try {
      if (action === 'push') {
        await pushAllToGoogleSheets(sheetsToken, connectedSheetId, {
          config,
          accounts,
          ops,
        });
        setLastSyncAt(new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }));
        onToast('Datos sincronizados en Google Sheets.');
      } else {
        const imported = await pullFromGoogleSheets(sheetsToken, connectedSheetId);
        onApplyImportedData(imported);
        setLastSyncAt(new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }));
        onToast('Datos importados desde Google Sheets.');
      }
    } catch (err) {
      handleGoogleError(
        err,
        action === 'push'
          ? 'Error al guardar en Google Sheets.'
          : 'Error al leer desde Google Sheets.'
      );
    } finally {
      setSheetsBusy(false);
    }
  };

  const handleSendTestEmail = async (e: FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    setEmailSuccess(null);

    if (!adminToken) {
      setEmailError('Primero desbloquea el acceso de servidor con tu PIN de administrador.');
      return;
    }

    setEmailBusy(true);
    try {
      const res = await fetch('/api/email/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          to: testTo.trim(),
          toName: testName.trim(),
          subject: testSubject.trim(),
          message: testMessage.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        messageId?: string | null;
      };
      if (!res.ok || !data.ok) {
        setEmailError(data.error || 'No se pudo enviar el correo.');
        return;
      }
      setEmailSuccess(
        data.messageId
          ? `Correo enviado correctamente (ID: ${data.messageId}).`
          : 'Correo enviado correctamente.'
      );
      onToast('Correo de prueba enviado con Brevo.');
    } catch {
      setEmailError('Error de red al contactar el servidor.');
    } finally {
      setEmailBusy(false);
    }
  };

  const handleInlinePinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!onRequestPinUnlock) return;
    setInlinePinError(null);
    setInlinePinBusy(true);
    try {
      const result = await onRequestPinUnlock(inlinePin);
      if (!result.ok) {
        setInlinePinError(result.error || 'PIN incorrecto.');
        return;
      }
      setInlinePin('');
      onToast('Sesión de administrador verificada en el servidor.');
    } finally {
      setInlinePinBusy(false);
    }
  };

  // Apps Script Web App state (no Firebase OAuth required)
  const [appsScriptUrl, setAppsScriptUrl] = useState('');
  const [appsScriptToken, setAppsScriptToken] = useState('');
  const [appsScriptConfigured, setAppsScriptConfigured] = useState(false);
  const [appsScriptSheetUrl, setAppsScriptSheetUrl] = useState('');
  const [appsScriptTitle, setAppsScriptTitle] = useState('');
  const [appsScriptBusy, setAppsScriptBusy] = useState(false);
  const [appsScriptMsg, setAppsScriptMsg] = useState<string | null>(null);
  const [appsScriptErr, setAppsScriptErr] = useState<string | null>(null);

  useEffect(() => {
    if (readOnly || !adminToken) return;
    apiGetAppsScriptConfig(adminToken).then((info) => {
      if (!info) return;
      setAppsScriptConfigured(info.configured);
      if (info.url) setAppsScriptUrl(info.url);
    });
  }, [adminToken, readOnly]);

  const handleSaveAppsScript = async (e: FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onReadOnlyBlock?.();
      return;
    }
    if (!adminToken) {
      setAppsScriptErr('Inicia sesión como administrador primero.');
      return;
    }
    setAppsScriptErr(null);
    setAppsScriptMsg(null);
    setAppsScriptBusy(true);
    try {
      const res = await apiSaveAppsScriptConfig(appsScriptUrl.trim(), appsScriptToken.trim(), adminToken);
      if (!res.ok) {
        setAppsScriptErr(res.error || 'No se pudo conectar con Apps Script.');
        return;
      }
      setAppsScriptConfigured(true);
      setAppsScriptSheetUrl(res.spreadsheetUrl || '');
      setAppsScriptTitle(res.spreadsheetTitle || '');
      setAppsScriptToken('');
      setAppsScriptMsg(
        res.spreadsheetTitle
          ? `Conectado correctamente a «${res.spreadsheetTitle}».`
          : 'Google Apps Script conectado y guardado.'
      );
      onRefreshServerStatus();
      onToast('Google Apps Script conectado.');
    } finally {
      setAppsScriptBusy(false);
    }
  };

  const handleAppsScriptPush = async () => {
    if (!adminToken) return;
    setAppsScriptErr(null);
    setAppsScriptMsg(null);
    setAppsScriptBusy(true);
    try {
      const res = await apiPushAppsScript(adminToken, { config, ops });
      if (!res.ok) {
        setAppsScriptErr(res.error || 'Error al subir datos.');
        return;
      }
      if (res.spreadsheetUrl) setAppsScriptSheetUrl(res.spreadsheetUrl);
      if (res.spreadsheetTitle) setAppsScriptTitle(res.spreadsheetTitle);
      setAppsScriptMsg('Datos sincronizados en Google Sheets correctamente.');
      onToast('Datos subidos a Google Sheets.');
    } finally {
      setAppsScriptBusy(false);
    }
  };

  const handleAppsScriptPull = async () => {
    if (!adminToken) return;
    setAppsScriptErr(null);
    setAppsScriptMsg(null);
    setAppsScriptBusy(true);
    try {
      const res = await apiPullAppsScript(adminToken);
      if (!res.ok || !res.data) {
        setAppsScriptErr(res.error || 'Error al importar datos.');
        return;
      }
      if (res.data.spreadsheetUrl) setAppsScriptSheetUrl(res.data.spreadsheetUrl);
      if (res.data.spreadsheetTitle) setAppsScriptTitle(res.data.spreadsheetTitle);
      onApplyImportedData({
        products: res.data.products,
        shipments: res.data.shipments,
        lockers: res.data.lockers,
        quotes: res.data.quotes,
        configPatch: res.data.configPatch,
      });
      setAppsScriptMsg('Datos importados desde Google Sheets y guardados en el servidor.');
      onToast('Datos importados desde Google Sheets.');
    } finally {
      setAppsScriptBusy(false);
    }
  };

  const brevoReady = Boolean(serverStatus?.hasBrevoKey && serverStatus?.hasBrevoSender);

  return (
    <div className="flex flex-col gap-5">
      {/* ========== Google Apps Script Card (No Firebase needed) ========== */}
      <article className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-primary-container text-primary inline-flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="text-[18px] font-semibold text-on-surface">
                Conexión con Google Apps Script
              </h2>
              <p className="text-[13px] text-on-surface-variant max-w-2xl">
                Conecta tu hoja de cálculo usando la URL Web App (terminada en <code className="font-mono">/exec</code>) de tu proyecto en Google Apps Script. No requiere Firebase.
              </p>
            </div>
          </div>
          {appsScriptConfigured && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success-container text-success text-[12px] font-semibold shrink-0">
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Conectado</span>
            </span>
          )}
        </div>

        <form onSubmit={handleSaveAppsScript} className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-on-surface">URL de implementación Web App</span>
            <input
              type="url"
              required
              value={appsScriptUrl}
              onChange={(e) => setAppsScriptUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-on-surface">Token secreto (opcional)</span>
            <input
              type="password"
              value={appsScriptToken}
              onChange={(e) => setAppsScriptToken(e.target.value)}
              placeholder="SECRET_TOKEN de Propiedades del script"
              className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] text-on-surface"
            />
          </label>
          <div className="md:col-span-2 flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              disabled={readOnly || appsScriptBusy || !adminToken}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-primary text-on-primary text-[13px] font-semibold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <Link2 className="w-4 h-4" aria-hidden="true" />
              <span>{readOnly ? 'Bloqueado (invitado)' : appsScriptBusy ? 'Conectando...' : 'Guardar y probar'}</span>
            </button>
            {appsScriptConfigured && (
              <>
                <button
                  type="button"
                  disabled={appsScriptBusy || !adminToken}
                  onClick={handleAppsScriptPush}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface-container border border-outline hover:border-primary text-[13px] font-semibold text-on-surface disabled:opacity-50 cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-primary" aria-hidden="true" />
                  <span>Subir a Sheets</span>
                </button>
                <button
                  type="button"
                  disabled={appsScriptBusy || !adminToken}
                  onClick={handleAppsScriptPull}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface-container border border-outline hover:border-primary text-[13px] font-semibold text-on-surface disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-primary" aria-hidden="true" />
                  <span>Importar de Sheets</span>
                </button>
              </>
            )}
            {appsScriptSheetUrl && (
              <a
                href={appsScriptSheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12px] font-semibold text-primary hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Abrir {appsScriptTitle || 'hoja'}</span>
              </a>
            )}
          </div>
        </form>

        {appsScriptErr && (
          <div
            role="alert"
            className="flex items-start gap-2 bg-error-container border border-error/30 text-on-error-container rounded-xl px-4 py-2.5 text-[13px]"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{appsScriptErr}</span>
          </div>
        )}
        {appsScriptMsg && (
          <div className="flex items-start gap-2 bg-success-container/50 border border-success/30 text-on-surface rounded-xl px-4 py-2.5 text-[13px]">
            <Check className="w-4 h-4 text-success shrink-0 mt-0.5" aria-hidden="true" />
            <span>{appsScriptMsg}</span>
          </div>
        )}
      </article>

      {/* ========== Google Sheets Database Card (only when Firebase OAuth is configured) ========== */}
      {isFirebaseSheetsConfigured ? (
        <article className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-primary-container text-primary inline-flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="text-[18px] font-semibold text-on-surface">
                Base de datos en Google Sheets (OAuth / Firebase — opcional)
              </h2>
              <p className="text-[13px] text-on-surface-variant max-w-2xl">
                Alternativa con inicio de sesión de Google y variables <code className="font-mono">VITE_FIREBASE_*</code>. Si ya usas <strong>Conexión con Google Apps Script</strong> arriba, no necesitas configurar esta sección.
              </p>
            </div>
          </div>

          {googleUser && sheetsToken && (
            <button
              type="button"
              onClick={handleDisconnectGoogle}
              className="self-start inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-outline text-[12px] font-semibold text-on-surface-variant hover:text-error hover:border-error/40 cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Desconectar</span>
            </button>
          )}
        </div>

        {sheetsError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 bg-error-container border border-error/30 text-on-error-container rounded-xl px-4 py-3 text-[13px]"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex-1">
              <p>{sheetsError}</p>
              {sheetsNeedsReauth && (
                <button
                  type="button"
                  onClick={handleConnectGoogle}
                  className="mt-2 text-[12px] font-semibold underline cursor-pointer"
                >
                  Volver a iniciar sesión con Google
                </button>
              )}
            </div>
          </div>
        )}

        {!sheetsToken ? (
          <div className="bg-surface-container rounded-xl border border-outline-variant p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-[14px] font-semibold text-on-surface">
                Conecta tu cuenta de Google Sheets
              </span>
              <span className="text-[13px] text-on-surface-variant">
                Inicia sesión para crear o vincular la hoja de cálculo que funcionará como base de datos.
              </span>
            </div>
            <GoogleSignInButton
              onClick={handleConnectGoogle}
              loading={authBusy}
              label="Sign in with Google"
            />
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-success-container/40 border border-success/30 rounded-xl px-4 py-2.5 text-[13px]">
              <span className="inline-flex items-center gap-2 text-on-surface">
                <Check className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                <span>
                  Google Sheets conectado:{' '}
                  <strong>{googleUser?.email || 'Cuenta autorizada'}</strong>
                </span>
              </span>
              {lastSyncAt && (
                <span className="text-[12px] text-on-surface-variant tabular-nums">
                  Última sincronización: {lastSyncAt}
                </span>
              )}
            </div>

            {!connectedSheetId ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-surface-container rounded-xl border border-outline-variant p-5 flex flex-col justify-between gap-4">
                  <div className="flex flex-col gap-1">
                    <h3 className="text-[15px] font-semibold text-on-surface">
                      Crear una hoja nueva
                    </h3>
                    <p className="text-[13px] text-on-surface-variant">
                      Genera automáticamente las 7 pestañas (Productos, Envíos, Casilleros, Cotizaciones, Clientes, Pedidos y Config) con sus encabezados.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={sheetsBusy}
                    onClick={handleCreateSpreadsheet}
                    className="self-start inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-on-primary text-[13px] font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>{sheetsBusy ? 'Creando...' : 'Crear base de datos'}</span>
                  </button>
                </div>

                <form
                  onSubmit={handleConnectExisting}
                  className="bg-surface-container rounded-xl border border-outline-variant p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex flex-col gap-1.5">
                    <h3 className="text-[15px] font-semibold text-on-surface">
                      Vincular hoja existente
                    </h3>
                    <p className="text-[13px] text-on-surface-variant">
                      Pega la URL completa o el ID de tu hoja de Google Sheets.
                    </p>
                    <input
                      type="text"
                      value={sheetIdInput}
                      onChange={(e) => setSheetIdInput(e.target.value)}
                      placeholder="https://docs.google.com/spreadsheets/d/..."
                      className="w-full rounded-xl bg-surface border border-outline px-3 py-2 text-[13px] text-on-surface focus:outline-none focus:border-primary"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={sheetsBusy}
                    className="self-start inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-surface border border-outline hover:border-primary text-[13px] font-semibold text-on-surface disabled:opacity-50 cursor-pointer"
                  >
                    <Link2 className="w-4 h-4 text-primary" aria-hidden="true" />
                    <span>{sheetsBusy ? 'Verificando...' : 'Conectar hoja'}</span>
                  </button>
                </form>
              </div>
            ) : (
              <div className="bg-surface-container rounded-xl border border-outline-variant p-5 flex flex-col gap-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="text-[12px] font-semibold uppercase tracking-wider text-primary">
                      Hoja vinculada
                    </span>
                    <span className="text-[16px] font-bold text-on-surface truncate">
                      {connectedTitle || 'Google Sheet conectada'}
                    </span>
                    <span className="text-[12px] text-on-surface-variant font-mono truncate">
                      ID: {connectedSheetId}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={`https://docs.google.com/spreadsheets/d/${encodeURIComponent(connectedSheetId)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-surface border border-outline hover:border-primary text-[12px] font-semibold text-on-surface"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                      <span>Abrir hoja</span>
                    </a>
                    <button
                      type="button"
                      onClick={handleDisconnectSheet}
                      className="px-3 py-2 rounded-full text-[12px] font-semibold text-on-surface-variant hover:text-error cursor-pointer"
                    >
                      Cambiar hoja
                    </button>
                  </div>
                </div>

                {connectedTabs.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {REQUIRED_TABS.map((tab) => (
                      <span
                        key={tab}
                        className="px-2.5 py-0.5 rounded-md bg-surface border border-outline-variant text-[11px] font-semibold text-on-surface-variant"
                      >
                        {tab}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-outline-variant">
                  <button
                    type="button"
                    disabled={sheetsBusy}
                    onClick={() => setConfirmAction('push')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-on-primary text-[13px] font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" aria-hidden="true" />
                    <span>{sheetsBusy ? 'Sincronizando...' : 'Guardar en Google Sheets'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={sheetsBusy}
                    onClick={() => setConfirmAction('pull')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-surface border border-outline hover:border-primary text-[13px] font-semibold text-on-surface disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-primary" aria-hidden="true" />
                    <span>Importar desde Google Sheets</span>
                  </button>
                </div>

                <p className="text-[12px] text-on-surface-variant">
                  Nota: Las fotos subidas localmente (sin URL pública) no se copian a celdas de Sheets; usa enlaces públicos para sincronizar imágenes entre dispositivos.
                </p>
              </div>
            )}
          </div>
        )}
      </article>
      ) : (
        <details className="bg-surface rounded-2xl border border-outline-variant px-5 py-3.5 text-[13px] text-on-surface-variant">
          <summary className="cursor-pointer font-semibold text-on-surface hover:text-primary select-none">
            Alternativa opcional: Google Sheets con OAuth / Firebase
          </summary>
          <p className="mt-2.5 leading-[20px]">
            No necesitas esto si ya usas <strong>Conexión con Google Apps Script</strong> arriba. Si prefieres iniciar sesión con Google mediante Firebase, agrega <code className="font-mono text-[12px]">VITE_FIREBASE_API_KEY</code>, <code className="font-mono text-[12px]">VITE_FIREBASE_AUTH_DOMAIN</code> y <code className="font-mono text-[12px]">VITE_FIREBASE_PROJECT_ID</code> en{' '}
            <a
              href="https://app.netlify.com/projects/ddomodachistore/configuration/env"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary font-semibold hover:underline"
            >
              Netlify → Environment variables
            </a>{' '}
            y vuelve a desplegar el sitio para activar el botón de Google.
          </p>
        </details>
      )}

      {/* ========== Server APIs & Brevo Card ========== */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        <article className="lg:col-span-2 bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
              <h2 className="text-[16px] font-semibold text-on-surface">Estado del servidor</h2>
            </div>
            <button
              type="button"
              onClick={onRefreshServerStatus}
              aria-label="Actualizar estado"
              className="p-1.5 rounded-lg text-on-surface-variant hover:text-primary cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <ul className="flex flex-col gap-2.5 text-[13px]">
            <StatusRow label="NETLIFY_BLOBS (DB)" configured={Boolean(serverStatus?.backend)} />
            <StatusRow
              label="GOOGLE_APPS_SCRIPT_URL"
              configured={Boolean(serverStatus?.hasAppsScript || appsScriptConfigured)}
            />
            <StatusRow label="ADMIN_PIN_HASH" configured={Boolean(serverStatus?.hasAdminPin)} />
            <StatusRow label="BREVO_API_KEY" configured={Boolean(serverStatus?.hasBrevoKey)} />
            <StatusRow
              label="BREVO_SENDER_EMAIL"
              configured={Boolean(serverStatus?.hasBrevoSender)}
            />
          </ul>

          <p className="text-[12px] leading-[18px] text-on-surface-variant pt-2 border-t border-outline-variant">
            Configura las variables pendientes en{' '}
            <a
              href="https://app.netlify.com/projects/ddomodachistore/configuration/env"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary font-semibold hover:underline"
            >
              Netlify → Environment variables
            </a>{' '}
            y vuelve a desplegar. Ninguna llave ni hash se guarda en el navegador ni en el código fuente.
          </p>

          {serverStatus?.hasAdminPin && !adminToken && onRequestPinUnlock && (
            <form
              onSubmit={handleInlinePinSubmit}
              className="flex flex-col gap-2 pt-3 border-t border-outline-variant"
            >
              <span className="text-[12px] font-semibold text-on-surface">
                Desbloquear envío de correos (PIN)
              </span>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={inlinePin}
                  onChange={(e) => setInlinePin(e.target.value)}
                  placeholder="PIN de administrador"
                  className="flex-1 min-w-0 rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] text-on-surface"
                />
                <button
                  type="submit"
                  disabled={inlinePinBusy || !inlinePin.trim()}
                  className="px-4 py-2 rounded-full bg-primary text-on-primary text-[12px] font-semibold disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {inlinePinBusy ? '...' : 'Verificar'}
                </button>
              </div>
              {inlinePinError && (
                <p className="text-[12px] text-error">{inlinePinError}</p>
              )}
            </form>
          )}
        </article>

        <article className="lg:col-span-3 bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-4">
          <div className="flex items-center gap-2.5">
            <Mail className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-[16px] font-semibold text-on-surface">
              Correo transaccional (Brevo)
            </h2>
          </div>

          <form onSubmit={handleSendTestEmail} className="flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-semibold text-on-surface">Destinatario</span>
                <input
                  type="email"
                  required
                  value={testTo}
                  onChange={(e) => setTestTo(e.target.value)}
                  placeholder="cliente@correo.com"
                  className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] text-on-surface focus:outline-none focus:border-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-semibold text-on-surface">Nombre (opcional)</span>
                <input
                  type="text"
                  value={testName}
                  onChange={(e) => setTestName(e.target.value)}
                  placeholder="Valeria Mendoza"
                  className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] text-on-surface focus:outline-none focus:border-primary"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-on-surface">Asunto</span>
              <input
                type="text"
                required
                value={testSubject}
                onChange={(e) => setTestSubject(e.target.value)}
                className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] text-on-surface focus:outline-none focus:border-primary"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-on-surface">Mensaje</span>
              <textarea
                rows={3}
                required
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] text-on-surface focus:outline-none focus:border-primary resize-y"
              />
            </label>

            {emailError && (
              <p className="text-[12px] text-on-error-container bg-error-container border border-error/30 rounded-xl px-3.5 py-2">
                {emailError}
              </p>
            )}
            {emailSuccess && (
              <p className="text-[12px] text-on-success-container bg-success-container/70 border border-success/30 rounded-xl px-3.5 py-2">
                {emailSuccess}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[12px] text-on-surface-variant">
                {!brevoReady
                  ? 'Configura BREVO_API_KEY y BREVO_SENDER_EMAIL en Netlify para enviar correos.'
                  : !adminToken
                    ? 'Inicia sesión como administrador para habilitar el envío.'
                    : 'Listo para enviar correos desde el servidor.'}
              </span>
              <button
                type="submit"
                disabled={readOnly || emailBusy || !brevoReady || !adminToken}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-on-primary text-[13px] font-semibold hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>{readOnly ? 'Bloqueado (invitado)' : emailBusy ? 'Enviando...' : 'Enviar correo'}</span>
              </button>
            </div>
          </form>
        </article>
      </div>

      {/* ========== Inline Confirmation Modal (No window.confirm) ========== */}
      {confirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-outline-variant">
              <h3 className="text-[17px] font-bold text-on-surface">
                {confirmAction === 'push'
                  ? 'Confirmar guardado en Google Sheets'
                  : 'Confirmar importación desde Google Sheets'}
              </h3>
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                aria-label="Cerrar"
                className="p-1 text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-[14px] leading-[21px] text-on-surface-variant">
              {confirmAction === 'push'
                ? `Se reemplazarán las filas actuales de las 7 pestañas en «${connectedTitle || connectedSheetId}» con los datos actuales de tu panel (${config.products.length} productos, ${ops.shipments.length} envíos, ${ops.lockers.length} casilleros, ${ops.quotes.length} cotizaciones, ${accounts.length} clientes).`
                : `Se actualizará el catálogo, envíos, casilleros, cotizaciones y textos básicos locales con los registros leídos de «${connectedTitle || connectedSheetId}».`}
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-full border border-outline text-[13px] font-semibold text-on-surface-variant cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={executeConfirmedSheetAction}
                className="px-5 py-2 rounded-full bg-primary text-on-primary text-[13px] font-semibold cursor-pointer"
              >
                {confirmAction === 'push' ? 'Sí, guardar en Sheets' : 'Sí, importar datos'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatusRow({ label, configured }: { label: string; configured: boolean }) {
  return (
    <li className="flex items-center justify-between gap-2 bg-surface-container rounded-xl border border-outline-variant px-3.5 py-2.5">
      <span className="font-mono text-[12px] text-on-surface">{label}</span>
      <span
        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
          configured
            ? 'bg-success-container text-success'
            : 'bg-warning-container text-warning'
        }`}
      >
        {configured ? 'Configurado' : 'Pendiente'}
      </span>
    </li>
  );
}

import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  ImagePlus,
  Inbox,
  KeyRound,
  LayoutGrid,
  LogOut,
  Menu,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Settings,
  Shield,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { TermItem, TermSection } from '../data/terms';
import {
  DEFAULT_SITE_CONFIG,
  EditorAccount,
  ProductItem,
  ProductStatus,
  SiteConfig,
  SiteThemeConfig,
  applyThemeToDocument,
  normalizeSiteConfig,
} from '../data/siteConfig';
import {
  apiForgotAdminPassword,
  apiLoginEditor,
  apiResetAdminPassword,
  apiSetupEditor,
  apiStartGuestSession,
  apiUpdateEditorPassword,
  apiVerifyAdminSession,
  fetchRemoteAccounts,
  fetchRemoteOps,
  getAdminToken,
  saveRemoteOps,
  setAdminTokenStored,
} from '../services/api';
import {
  DEMO_ADMIN_ACCOUNTS,
  DEMO_ADMIN_CONFIG,
  DEMO_ADMIN_OPS,
  DEMO_ADMIN_RECEIPTS,
} from '../data/demoAdminData';
import {
  AdminOpsData,
  LockerItem,
  LockerStatus,
  QuoteItem,
  QuoteStatus,
  ShipmentItem,
  ShipmentStatus,
  generateQuoteCode,
  generateShipmentCode,
  generateTrackingCode,
  loadAdminOps,
  saveAdminOps,
} from '../data/adminData';
import {
  OrderRequest,
  OrderStatus,
  UserAccount,
  formatMxn,
  generateOrderCode,
} from '../utils/storage';
import { normalizeImageUrl, readImageFileAsDataUrl } from '../utils/imageUrl';
import { SmartImage } from './SmartImage';
import { IntegrationsPanel, ServerConfigStatus } from './IntegrationsPanel';
import { AdminPaymentsPanel } from './AdminPaymentsPanel';

type AdminSection =
  | 'resumen'
  | 'catalogo'
  | 'pedidos'
  | 'casilleros'
  | 'cotizaciones'
  | 'clientes'
  | 'envios'
  | 'configuracion';

type ConfigSubTab = 'textos' | 'reglas' | 'ems' | 'apariencia' | 'pagos' | 'integraciones' | 'seguridad';

interface EditorViewProps {
  config: SiteConfig;
  accounts: UserAccount[];
  editorAccount: EditorAccount | null;
  onEditorAuthenticated: (account: EditorAccount) => void;
  onEditorSignOut: () => void;
  onSaveConfig: (next: SiteConfig) => void;
  onResetConfig: () => SiteConfig;
  onUpdateAccounts: (next: UserAccount[]) => void;
  onAccountsHydrated?: (next: UserAccount[]) => void;
  onViewCatalog: () => void;
  onExit: () => void;
}

const THEME_PRESETS: { name: string; theme: SiteThemeConfig }[] = [
  { name: 'Domodachi Rosa', theme: { ...DEFAULT_SITE_CONFIG.theme } },
  {
    name: 'Lavanda Nocturna',
    theme: {
      primary: '#B794F6',
      onPrimary: '#160D29',
      background: '#111015',
      surface: '#1A1822',
      surfaceContainer: '#242031',
    },
  },
  {
    name: 'Cereza Suave',
    theme: {
      primary: '#FB7185',
      onPrimary: '#24070D',
      background: '#130F11',
      surface: '#1D161A',
      surfaceContainer: '#2B1B22',
    },
  },
  {
    name: 'Menta Obsidiana',
    theme: {
      primary: '#5EEAD4',
      onPrimary: '#042522',
      background: '#0E1313',
      surface: '#161E1E',
      surfaceContainer: '#1E2A2A',
    },
  },
];

const SHIPMENT_STATUS_META: Record<
  ShipmentStatus,
  { label: string; badgeClass: string }
> = {
  por_cotizar: {
    label: 'Por cotizar',
    badgeClass: 'bg-warning-container text-warning',
  },
  en_transito: {
    label: 'En tránsito',
    badgeClass: 'bg-secondary-container text-on-primary-container',
  },
  etiqueta_lista: {
    label: 'Etiqueta lista',
    badgeClass: 'bg-success-container text-success',
  },
  entregado: {
    label: 'Entregado',
    badgeClass: 'bg-surface-container-high text-on-surface',
  },
};

const ORDER_STATUS_OPTIONS: { value: OrderStatus; label: string }[] = [
  { value: 'pendiente', label: 'Pendiente' },
  { value: 'confirmado', label: 'Confirmado' },
  { value: 'en_camino', label: 'En camino' },
  { value: 'cerrado', label: 'Cerrado' },
  { value: 'cedido', label: 'Cedido' },
];

const PRODUCT_STATUS_OPTIONS: { value: ProductStatus; label: string }[] = [
  { value: 'disponible', label: 'Disponible' },
  { value: 'preorden', label: 'Pre-orden abierta' },
  { value: 'agotado', label: 'Agotado' },
  { value: 'borrador', label: 'Borrador (oculto)' },
];

const LOCKER_STATUS_META: Record<LockerStatus, { label: string; badgeClass: string }> = {
  en_bodega: { label: 'En bodega', badgeClass: 'bg-secondary-container text-on-primary-container' },
  por_consolidar: { label: 'Por consolidar', badgeClass: 'bg-warning-container text-warning' },
  despachado: { label: 'Despachado', badgeClass: 'bg-success-container text-success' },
};

const QUOTE_STATUS_META: Record<QuoteStatus, { label: string; badgeClass: string }> = {
  pendiente: { label: 'Pendiente', badgeClass: 'bg-warning-container text-warning' },
  enviada: { label: 'Enviada', badgeClass: 'bg-secondary-container text-on-primary-container' },
  aceptada: { label: 'Aceptada', badgeClass: 'bg-success-container text-success' },
  rechazada: { label: 'Rechazada', badgeClass: 'bg-error-container text-on-error-container' },
};

export function EditorView({
  config: realConfig,
  accounts: realAccounts,
  editorAccount,
  onEditorAuthenticated,
  onEditorSignOut,
  onSaveConfig: realOnSaveConfig,
  onResetConfig: realOnResetConfig,
  onUpdateAccounts: realOnUpdateAccounts,
  onAccountsHydrated,
  onViewCatalog,
  onExit,
}: EditorViewProps) {
  // Guest (demo_readonly) mode — strictly isolated in memory, never grants admin rights
  const [guestMode, setGuestMode] = useState(false);
  const [guestBusy, setGuestBusy] = useState(false);
  const [guestToken, setGuestToken] = useState<string | null>(null);
  const isGuest = guestMode && !editorAccount;

  const config = isGuest ? DEMO_ADMIN_CONFIG : realConfig;
  const accounts = isGuest ? DEMO_ADMIN_ACCOUNTS : realAccounts;
  // Auth state (determined by server status)
  const [hasExistingEditor, setHasExistingEditor] = useState<boolean>(false);
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirm, setAuthConfirm] = useState('');
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Admin password reset state
  const [showResetForm, setShowResetForm] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [resetInfo, setResetInfo] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);

  // Server config status & admin bearer token (persisted in sessionStorage for active tab)
  const [serverStatus, setServerStatus] = useState<ServerConfigStatus | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(() => getAdminToken());
  const [authMode, setAuthMode] = useState<'pin' | 'local'>('local');
  const [authPin, setAuthPin] = useState('');

  // Navigation (default to 'envios' to match attached reference screenshot)
  const [activeSection, setActiveSection] = useState<AdminSection>('envios');
  const [configSubTab, setConfigSubTab] = useState<ConfigSubTab>('textos');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // SiteConfig editing state
  const [draft, setDraft] = useState<SiteConfig>(config);
  const [hasUnsaved, setHasUnsaved] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  // Admin Ops (shipments, lockers, quotes)
  const [realOps, setOps] = useState<AdminOpsData>(() => loadAdminOps());
  const ops = isGuest ? DEMO_ADMIN_OPS : realOps;

  // Shipments modals
  const [quoteShipment, setQuoteShipment] = useState<ShipmentItem | null>(null);
  const [viewShipment, setViewShipment] = useState<ShipmentItem | null>(null);
  const [printShipment, setPrintShipment] = useState<ShipmentItem | null>(null);
  const [showNewShipmentModal, setShowNewShipmentModal] = useState(false);
  const [batchSummary, setBatchSummary] = useState<string[] | null>(null);

  // Shipment form fields
  const [shipClient, setShipClient] = useState('');
  const [shipMasterlist, setShipMasterlist] = useState('');
  const [shipDest, setShipDest] = useState('');
  const [shipCarrier, setShipCarrier] = useState('DHL Express');
  const [shipWeight, setShipWeight] = useState('1.00');
  const [shipQuoteAmount, setShipQuoteAmount] = useState('');
  const [shipTracking, setShipTracking] = useState('');
  const [shipSendEmail, setShipSendEmail] = useState(false);
  const [shipEmailTo, setShipEmailTo] = useState('');

  // Locker form fields
  const [showNewLockerForm, setShowNewLockerForm] = useState(false);
  const [locClient, setLocClient] = useState('');
  const [locMasterlist, setLocMasterlist] = useState('');
  const [locItem, setLocItem] = useState('');
  const [locStore, setLocStore] = useState(config.proxyStores[0] ?? 'Weverse Shop');
  const [locWeight, setLocWeight] = useState('0.50');

  // Quote form fields
  const [showNewQuoteForm, setShowNewQuoteForm] = useState(false);
  const [qClient, setQClient] = useState('');
  const [qMasterlist, setQMasterlist] = useState('');
  const [qProduct, setQProduct] = useState('');
  const [qStore, setQStore] = useState(config.proxyStores[0] ?? 'Mercari Japón');
  const [qAmount, setQAmount] = useState('');
  const [qUrl, setQUrl] = useState('');

  // Catalog / product editor fields
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prodTitle, setProdTitle] = useState('');
  const [prodCategory, setProdCategory] = useState('Álbumes');
  const [prodStore, setProdStore] = useState(config.proxyStores[0] ?? 'Weverse Shop');
  const [prodPrice, setProdPrice] = useState('');
  const [prodSlots, setProdSlots] = useState('10');
  const [prodStatus, setProdStatus] = useState<ProductStatus>('disponible');
  const [prodImageUrl, setProdImageUrl] = useState('');
  const [prodDeadline, setProdDeadline] = useState('');
  const [prodExternalUrl, setProdExternalUrl] = useState('');
  const [prodDescription, setProdDescription] = useState('');
  const [prodError, setProdError] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [confirmDeleteProdId, setConfirmDeleteProdId] = useState<string | null>(null);

  // Clients management
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [confirmDeleteAccountId, setConfirmDeleteAccountId] = useState<string | null>(null);

  // Pedidos manual add
  const [orderFilter, setOrderFilter] = useState<'todos' | OrderStatus>('todos');

  // Security & stores
  const [newPassword, setNewPassword] = useState('');
  const [pwdMsg, setPwdMsg] = useState<string | null>(null);
  const [newStoreName, setNewStoreName] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const productImageInputRef = useRef<HTMLInputElement | null>(null);
  const logoImageInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editorAccount && !isGuest) {
      applyThemeToDocument(draft.theme);
    }
  }, [draft.theme, editorAccount, isGuest]);

  const hydrateAdminData = async (token: string) => {
    if (isGuest) return;
    const [remoteOps, remoteAccounts] = await Promise.all([
      fetchRemoteOps(token),
      fetchRemoteAccounts(token),
    ]);
    if (remoteOps) {
      setOps(remoteOps);
      saveAdminOps(remoteOps);
    }
    if (remoteAccounts && onAccountsHydrated) {
      onAccountsHydrated(remoteAccounts);
    }
  };

  useEffect(() => {
    if (isGuest) {
      setDraft(DEMO_ADMIN_CONFIG);
      setHasUnsaved(false);
      return;
    }
    if (!hasUnsaved) {
      setDraft(realConfig);
    }
  }, [realConfig, hasUnsaved, isGuest]);

  useEffect(() => {
    const existingToken = getAdminToken();
    if (!existingToken) return;
    apiVerifyAdminSession(existingToken).then((valid) => {
      if (valid) {
        setAdminToken(existingToken);
        hydrateAdminData(existingToken);
      } else {
        setAdminTokenStored(null);
        setAdminToken(null);
      }
    });
  }, []);

  const fetchServerStatus = async () => {
    try {
      const res = await fetch('/api/config/status');
      if (!res.ok) return;
      const data = (await res.json()) as ServerConfigStatus;
      setServerStatus(data);
      setHasExistingEditor(Boolean(data.hasEditorAccount));
      if (data.hasAdminPin) {
        setAuthMode('pin');
      } else {
        setAuthMode('local');
      }
    } catch {
      setServerStatus({ hasAdminPin: false, hasBrevoKey: false, hasBrevoSender: false });
      setAuthMode('local');
    }
  };

  useEffect(() => {
    fetchServerStatus();
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const notifyReadOnly = () => {
    showToast('Modo invitado (solo lectura): los cambios no se guardan.');
  };

  const onSaveConfig = (next: SiteConfig) => {
    if (isGuest) {
      notifyReadOnly();
      return;
    }
    realOnSaveConfig(next);
  };

  const onResetConfig = (): SiteConfig => {
    if (isGuest) {
      notifyReadOnly();
      return DEMO_ADMIN_CONFIG;
    }
    return realOnResetConfig();
  };

  const onUpdateAccounts = (next: UserAccount[]) => {
    if (isGuest) {
      notifyReadOnly();
      return;
    }
    realOnUpdateAccounts(next);
  };

  const persistOps = (next: AdminOpsData, msg?: string) => {
    if (isGuest) {
      notifyReadOnly();
      return;
    }
    setOps(next);
    saveAdminOps(next);
    if (adminToken) {
      saveRemoteOps(next, adminToken);
    }
    if (msg) showToast(msg);
  };

  const updateDraft = (updater: (prev: SiteConfig) => SiteConfig) => {
    if (isGuest) {
      notifyReadOnly();
      return;
    }
    setDraft((prev) => {
      const next = updater(prev);
      setHasUnsaved(true);
      return next;
    });
  };

  const persistConfig = (next: SiteConfig, msg?: string) => {
    if (isGuest) {
      notifyReadOnly();
      return;
    }
    const saved: SiteConfig = { ...next, updatedAt: new Date().toISOString() };
    setDraft(saved);
    onSaveConfig(saved);
    setHasUnsaved(false);
    if (msg) showToast(msg);
  };

  const allOrders = useMemo(
    () =>
      accounts.flatMap((acc) =>
        acc.orders.map((ord) => ({ account: acc, order: ord }))
      ),
    [accounts]
  );

  const filteredAllOrders = useMemo(() => {
    if (orderFilter === 'todos') return allOrders;
    return allOrders.filter((row) => row.order.status === orderFilter);
  }, [allOrders, orderFilter]);

  const brandShort = useMemo(
    () => draft.brandName.replace(/\s+SHOP$/i, '').trim() || draft.brandName,
    [draft.brandName]
  );

  // --- Auth handlers ---
  const handleCreateEditor = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const normalizedEmail = authEmail.trim().toLowerCase();
    if (authName.trim().length < 2) {
      setAuthError('Ingresa tu nombre de administradora o editor.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setAuthError('Ingresa un correo electrónico válido.');
      return;
    }
    if (authPassword.length < 6) {
      setAuthError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (authPassword !== authConfirm) {
      setAuthError('Las contraseñas no coinciden.');
      return;
    }
    setAuthLoading(true);
    try {
      const result = await apiSetupEditor(authName, normalizedEmail, authPassword);
      if (!result.ok || !result.editor || !result.token) {
        setAuthError(result.error || 'No se pudo crear la cuenta de editor.');
        return;
      }
      setAdminTokenStored(result.token);
      setAdminToken(result.token);
      setHasExistingEditor(true);
      await hydrateAdminData(result.token);
      onEditorAuthenticated(result.editor);
    } catch {
      setAuthError('No se pudo crear la cuenta de editor.');
    } finally {
      setAuthLoading(false);
    }
  };

  const verifyServerPin = async (pinValue: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/admin/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pinValue }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        token?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.token) {
        return { ok: false, error: data.error || 'El PIN no es válido.' };
      }
      setAdminTokenStored(data.token);
      setAdminToken(data.token);
      await hydrateAdminData(data.token);
      return { ok: true };
    } catch {
      return { ok: false, error: 'No se pudo conectar con el servidor.' };
    }
  };

  const handlePinSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!authPin.trim()) {
      setAuthError('Ingresa tu PIN de administrador.');
      return;
    }
    setAuthLoading(true);
    try {
      const result = await verifyServerPin(authPin.trim());
      if (!result.ok) {
        setAuthError(result.error || 'PIN incorrecto.');
        return;
      }
      setAuthPin('');
      onEditorAuthenticated({
        name: 'Administrador',
        email: 'admin@domodachi',
        passwordHash: '',
        createdAt: new Date().toISOString(),
      });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEditorSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const result = await apiLoginEditor(authEmail, authPassword);
      if (!result.ok || !result.editor || !result.token) {
        setAuthError(result.error || 'Correo o contraseña de editor incorrectos.');
        return;
      }
      setAdminTokenStored(result.token);
      setAdminToken(result.token);
      setAuthPassword('');
      await hydrateAdminData(result.token);
      onEditorAuthenticated(result.editor);
    } catch {
      setAuthError('No se pudo iniciar sesión como editor.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRequestResetCode = async () => {
    setAuthError(null);
    setResetInfo(null);
    if (!resetEmail.trim()) {
      setAuthError('Ingresa tu correo de administradora para recibir el código.');
      return;
    }
    setResetBusy(true);
    try {
      const res = await apiForgotAdminPassword(resetEmail.trim());
      if (!res.ok) {
        setAuthError(res.error || 'No se pudo enviar el código.');
        return;
      }
      setResetInfo(
        res.message || 'Revisa tu correo: te enviamos un código de 6 dígitos (válido 15 min).'
      );
    } finally {
      setResetBusy(false);
    }
  };

  const handleResetPasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setResetInfo(null);
    if (!resetCode.trim()) {
      setAuthError('Ingresa el código de recuperación.');
      return;
    }
    if (resetNewPassword.length < 6) {
      setAuthError('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setAuthError('Las contraseñas no coinciden.');
      return;
    }
    setResetBusy(true);
    try {
      const res = await apiResetAdminPassword(resetCode.trim(), resetNewPassword);
      if (!res.ok || !res.editor || !res.token) {
        setAuthError(res.error || 'No se pudo restablecer la contraseña.');
        return;
      }
      setAdminTokenStored(res.token);
      setAdminToken(res.token);
      setResetCode('');
      setResetNewPassword('');
      setResetConfirmPassword('');
      setShowResetForm(false);
      await hydrateAdminData(res.token);
      onEditorAuthenticated(res.editor);
    } finally {
      setResetBusy(false);
    }
  };

  // --- Shipment handlers ---
  const handleGenerateBatchLabels = () => {
    if (isGuest) {
      notifyReadOnly();
      return;
    }
    const generated: string[] = [];
    const nextShipments = ops.shipments.map((s) => {
      if (s.status === 'por_cotizar' || !s.trackingCode) {
        const tracking = generateTrackingCode(s.carrier);
        generated.push(`${s.code} → ${tracking}`);
        return {
          ...s,
          trackingCode: tracking,
          status: 'etiqueta_lista' as ShipmentStatus,
          quoteMxn: s.quoteMxn ?? Math.round(s.weightKg * 260),
        };
      }
      return s;
    });
    if (generated.length === 0) {
      showToast('Todos los envíos ya tienen guía asignada.');
      return;
    }
    persistOps({ ...ops, shipments: nextShipments });
    setBatchSummary(generated);
  };

  const handleSendQuoteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      notifyReadOnly();
      return;
    }
    if (!quoteShipment) return;
    const amount = Math.max(0, Number.parseFloat(shipQuoteAmount) || 0);
    const weight = Math.max(0.1, Number.parseFloat(shipWeight) || quoteShipment.weightKg);
    const tracking = shipTracking.trim() || generateTrackingCode(shipCarrier);
    const nextShipments = ops.shipments.map((s) =>
      s.id === quoteShipment.id
        ? {
            ...s,
            carrier: shipCarrier.trim() || s.carrier,
            weightKg: weight,
            quoteMxn: amount,
            trackingCode: tracking,
            status: 'etiqueta_lista' as ShipmentStatus,
          }
        : s
    );
    persistOps({ ...ops, shipments: nextShipments });

    let toastMessage = `Cotización guardada y guía lista para ${quoteShipment.code}.`;
    const canSendBrevo = Boolean(
      shipSendEmail &&
        shipEmailTo.trim() &&
        adminToken &&
        serverStatus?.hasBrevoKey &&
        serverStatus?.hasBrevoSender
    );

    if (canSendBrevo) {
      try {
        const res = await fetch('/api/email/send', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({
            to: shipEmailTo.trim(),
            toName: quoteShipment.clientName,
            subject: `Cotización de envío ${quoteShipment.code} · ${draft.brandName}`,
            message: [
              `Hola ${quoteShipment.clientName},`,
              '',
              `Tu consolidación ${quoteShipment.code} (${quoteShipment.destination}) ya fue cotizada:`,
              `• Paquetería: ${shipCarrier.trim() || quoteShipment.carrier}`,
              `• Peso final: ${weight.toFixed(2)} kg`,
              `• Costo de envío: ${formatMxn(amount)}`,
              `• Guía asignada: ${tracking}`,
              '',
              'Gracias por comprar con nosotros.',
            ].join('\n'),
          }),
        });
        if (res.ok) {
          toastMessage = `Cotización enviada por correo y guía lista para ${quoteShipment.code}.`;
        } else {
          toastMessage = `Guía lista para ${quoteShipment.code}, pero no se pudo enviar el correo.`;
        }
      } catch {
        toastMessage = `Guía lista para ${quoteShipment.code}, pero falló la conexión con Brevo.`;
      }
    }

    showToast(toastMessage);
    setQuoteShipment(null);
    setShipSendEmail(false);
    setShipEmailTo('');
  };

  const handleCreateShipment = (e: FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      notifyReadOnly();
      return;
    }
    if (!shipClient.trim() || !shipDest.trim()) return;
    const newShip: ShipmentItem = {
      id: `ship_${Date.now()}`,
      code: generateShipmentCode(ops.shipments.length),
      clientName: shipClient.trim(),
      masterlistId: shipMasterlist.trim() || 'DMD-0000',
      destination: shipDest.trim(),
      carrier: shipCarrier.trim() || 'Paquetería privada',
      weightKg: Math.max(0.1, Number.parseFloat(shipWeight) || 1),
      trackingCode: shipTracking.trim(),
      status: shipTracking.trim() ? 'etiqueta_lista' : 'por_cotizar',
      quoteMxn: shipQuoteAmount ? Math.max(0, Number.parseFloat(shipQuoteAmount) || 0) : undefined,
      createdAt: new Date().toISOString(),
    };
    persistOps({ ...ops, shipments: [newShip, ...ops.shipments] }, `Envío ${newShip.code} agregado.`);
    setShowNewShipmentModal(false);
    setShipClient('');
    setShipMasterlist('');
    setShipDest('');
    setShipWeight('1.00');
    setShipTracking('');
    setShipQuoteAmount('');
  };

  // --- Locker handlers ---
  const handleCreateLocker = (e: FormEvent) => {
    e.preventDefault();
    if (!locClient.trim() || !locItem.trim()) return;
    const nextItem: LockerItem = {
      id: `loc_${Date.now()}`,
      clientName: locClient.trim(),
      masterlistId: locMasterlist.trim() || 'DMD-0000',
      itemTitle: locItem.trim(),
      store: locStore,
      weightKg: Math.max(0.05, Number.parseFloat(locWeight) || 0.5),
      storageDays: 0,
      status: 'en_bodega',
      arrivedAt: new Date().toISOString(),
    };
    persistOps({ ...ops, lockers: [nextItem, ...ops.lockers] }, 'Artículo registrado en casillero.');
    setShowNewLockerForm(false);
    setLocClient('');
    setLocMasterlist('');
    setLocItem('');
    setLocWeight('0.50');
  };

  const handleConsolidateLockerToShipment = (locker: LockerItem) => {
    const newShip: ShipmentItem = {
      id: `ship_${Date.now()}`,
      code: generateShipmentCode(ops.shipments.length),
      clientName: locker.clientName,
      masterlistId: locker.masterlistId,
      destination: 'Por confirmar destino',
      carrier: 'Paquetería privada',
      weightKg: locker.weightKg,
      trackingCode: '',
      status: 'por_cotizar',
      notes: `Consolidado desde casillero: ${locker.itemTitle}`,
      createdAt: new Date().toISOString(),
    };
    persistOps(
      {
        ...ops,
        lockers: ops.lockers.map((l) =>
          l.id === locker.id ? { ...l, status: 'despachado' } : l
        ),
        shipments: [newShip, ...ops.shipments],
      },
      `Enviado a Envíos y Guías (${newShip.code}).`
    );
    setActiveSection('envios');
  };

  // --- Quote handlers ---
  const handleCreateQuote = (e: FormEvent) => {
    e.preventDefault();
    if (!qClient.trim() || !qProduct.trim()) return;
    const newQuote: QuoteItem = {
      id: `cot_${Date.now()}`,
      code: generateQuoteCode(ops.quotes.length),
      clientName: qClient.trim(),
      masterlistId: qMasterlist.trim() || 'DMD-0000',
      productTitle: qProduct.trim(),
      store: qStore,
      productUrl: qUrl.trim() || undefined,
      amountMxn: Math.max(0, Number.parseFloat(qAmount) || 0),
      status: 'pendiente',
      createdAt: new Date().toISOString(),
    };
    persistOps({ ...ops, quotes: [newQuote, ...ops.quotes] }, `Cotización ${newQuote.code} creada.`);
    setShowNewQuoteForm(false);
    setQClient('');
    setQMasterlist('');
    setQProduct('');
    setQAmount('');
    setQUrl('');
  };

  // --- Product handlers ---
  const clearProductForm = () => {
    setEditingProductId(null);
    setProdTitle('');
    setProdCategory('Álbumes');
    setProdStore(draft.proxyStores[0] ?? 'Weverse Shop');
    setProdPrice('');
    setProdSlots('10');
    setProdStatus('disponible');
    setProdImageUrl('');
    setProdDeadline('');
    setProdExternalUrl('');
    setProdDescription('');
    setProdError(null);
  };

  const openEditProduct = (product: ProductItem) => {
    setEditingProductId(product.id);
    setProdTitle(product.title);
    setProdCategory(product.category);
    setProdStore(product.store);
    setProdPrice(String(product.priceMxn));
    setProdSlots(String(product.slotsAvailable));
    setProdStatus(product.status);
    setProdImageUrl(product.imageUrl ?? '');
    setProdDeadline(product.deadline ?? '');
    setProdExternalUrl(product.externalUrl ?? '');
    setProdDescription(product.description);
    setProdError(null);
    setShowProductForm(true);
  };

  const handleUploadProductImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProdError(null);
    setUploadingImage(true);
    try {
      const dataUrl = await readImageFileAsDataUrl(file, 960, 0.8);
      setProdImageUrl(dataUrl);
    } catch (err) {
      setProdError(err instanceof Error ? err.message : 'No se pudo cargar la imagen.');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleUploadLogoImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readImageFileAsDataUrl(file, 256, 0.85);
      updateDraft((p) => ({ ...p, brandLogoUrl: dataUrl }));
      showToast('Logo cargado. Pulsa «Guardar cambios».');
    } catch {
      showToast('No se pudo cargar el archivo de imagen.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmitProduct = (e: FormEvent) => {
    e.preventDefault();
    setProdError(null);
    if (prodTitle.trim().length < 2) {
      setProdError('Escribe el nombre del producto.');
      return;
    }
    const price = Number.parseFloat(prodPrice);
    if (!Number.isFinite(price) || price <= 0) {
      setProdError('Ingresa un precio válido mayor a $0 MXN.');
      return;
    }
    const payload: ProductItem = {
      id: editingProductId ?? `prod_${Date.now()}`,
      title: prodTitle.trim(),
      category: prodCategory.trim() || 'General',
      store: prodStore.trim() || draft.proxyStores[0] || 'Weverse Shop',
      priceMxn: price,
      slotsAvailable: Math.max(0, Number.parseInt(prodSlots, 10) || 0),
      status: prodStatus,
      imageUrl: normalizeImageUrl(prodImageUrl) || undefined,
      description: prodDescription.trim(),
      deadline: prodDeadline.trim() || undefined,
      externalUrl: prodExternalUrl.trim() || undefined,
      publishedAt: new Date().toISOString(),
    };
    const nextProducts = editingProductId
      ? draft.products.map((p) => (p.id === editingProductId ? payload : p))
      : [payload, ...draft.products];
    persistConfig(
      { ...draft, products: nextProducts },
      editingProductId ? 'Producto actualizado.' : 'Producto publicado en el catálogo.'
    );
    clearProductForm();
    setShowProductForm(false);
  };

  // --- Rules / Config helpers ---
  const updateSection = (idx: number, updater: (section: TermSection) => TermSection) => {
    updateDraft((prev) => ({
      ...prev,
      terms: prev.terms.map((s, i) => (i === idx ? updater(s) : s)),
    }));
  };

  const updateItem = (sIdx: number, iIdx: number, nextItem: TermItem) => {
    updateSection(sIdx, (section) => ({
      ...section,
      items: section.items.map((it, i) => (i === iIdx ? nextItem : it)),
    }));
  };

  const updateOrderStatus = (accountId: string, orderId: string, nextStatus: OrderStatus) => {
    onUpdateAccounts(
      accounts.map((acc) =>
        acc.id === accountId
          ? {
              ...acc,
              orders: acc.orders.map((o) =>
                o.id === orderId ? { ...o, status: nextStatus } : o
              ),
            }
          : acc
      )
    );
    showToast('Estado del pedido actualizado.');
  };

  const deleteOrder = (accountId: string, orderId: string) => {
    onUpdateAccounts(
      accounts.map((acc) =>
        acc.id === accountId
          ? { ...acc, orders: acc.orders.filter((o) => o.id !== orderId) }
          : acc
      )
    );
    showToast('Pedido eliminado.');
  };

  const updateSingleAccount = (id: string, updater: (acc: UserAccount) => UserAccount) => {
    onUpdateAccounts(accounts.map((acc) => (acc.id === id ? updater(acc) : acc)));
  };

  const handleEnterGuestMode = async () => {
    setAuthError(null);
    setGuestBusy(true);
    try {
      const session = await apiStartGuestSession();
      setGuestToken(session.token || null);
      setGuestMode(true);
      setDraft(DEMO_ADMIN_CONFIG);
      setHasUnsaved(false);
      setActiveSection('envios');
      showToast('Entraste en modo invitado (solo lectura).');
    } finally {
      setGuestBusy(false);
    }
  };

  const handleExitGuestMode = () => {
    setGuestMode(false);
    setGuestToken(null);
    setDraft(realConfig);
    setHasUnsaved(false);
    setActiveSection('envios');
  };

  const handleExportJson = () => {
    if (isGuest) {
      notifyReadOnly();
      return;
    }
    const blob = new Blob([JSON.stringify({ config: draft, ops }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `domodachi-admin-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Respaldo JSON descargado.');
  };

  const handleImportJson = (e: ChangeEvent<HTMLInputElement>) => {
    if (isGuest) {
      notifyReadOnly();
      e.target.value = '';
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const rawConfig = parsed.config ?? parsed;
        const normalized = normalizeSiteConfig(rawConfig);
        persistConfig(normalized, 'Configuración importada correctamente.');
        if (parsed.ops && Array.isArray(parsed.ops.shipments)) {
          persistOps({
            shipments: parsed.ops.shipments,
            lockers: Array.isArray(parsed.ops.lockers) ? parsed.ops.lockers : [],
            quotes: Array.isArray(parsed.ops.quotes) ? parsed.ops.quotes : [],
          });
        }
      } catch {
        showToast('El archivo JSON no tiene un formato válido.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // --- Admin Login Screen (styled to match screenshot identity) ---
  if (!editorAccount && !isGuest) {
    return (
      <main className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-background text-on-background">
        <section className="w-full max-w-md bg-surface rounded-2xl border border-outline-variant p-6 sm:p-8 flex flex-col gap-6">
          <header className="flex items-center justify-between gap-4 pb-4 border-b border-outline-variant">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-primary-container text-primary inline-flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5" strokeWidth={2.2} aria-hidden="true" />
              </span>
              <div className="flex flex-col">
                <span className="text-[15px] font-bold tracking-wide text-on-surface uppercase leading-tight">
                  {brandShort}
                </span>
                <span className="text-[11px] font-semibold tracking-wider text-primary uppercase leading-tight">
                  ADMIN PANEL
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onExit}
              className="text-[12px] font-semibold text-on-surface-variant hover:text-primary cursor-pointer"
            >
              Volver
            </button>
          </header>

          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-[24px] leading-[32px] font-bold text-on-surface">
              {serverStatus?.hasAdminPin && authMode === 'pin'
                ? 'Acceso de administrador'
                : hasExistingEditor
                  ? 'Iniciar sesión'
                  : 'Configurar Admin Panel'}
            </h1>
            <p className="text-[14px] text-on-surface-variant">
              {serverStatus?.hasAdminPin && authMode === 'pin'
                ? 'Ingresa tu PIN de administrador verificado en el servidor para acceder al panel y enviar correos.'
                : hasExistingEditor
                  ? 'Ingresa con tu cuenta de administradora para gestionar catálogo, pedidos, casilleros y envíos.'
                  : 'Crea tu cuenta de administradora para acceder al panel de control y publicar productos.'}
            </p>
          </div>

          {serverStatus?.hasAdminPin && (
            <div className="flex items-center gap-1 p-1 bg-surface-container rounded-xl border border-outline-variant">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('pin');
                  setAuthError(null);
                }}
                className={`flex-1 py-1.5 px-3 rounded-lg text-[12px] font-semibold cursor-pointer ${
                  authMode === 'pin'
                    ? 'bg-surface text-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                PIN del servidor
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('local');
                  setAuthError(null);
                }}
                className={`flex-1 py-1.5 px-3 rounded-lg text-[12px] font-semibold cursor-pointer ${
                  authMode === 'local'
                    ? 'bg-surface text-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Cuenta local
              </button>
            </div>
          )}

          {showResetForm ? (
            <form onSubmit={handleResetPasswordSubmit} noValidate className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <h2 className="text-[16px] font-semibold text-on-surface">
                  Restablecer contraseña de administrador
                </h2>
                <p className="text-[13px] text-on-surface-variant">
                  Ingresa tu código de recuperación único (o solicita uno por correo si Brevo está activo) y elige una nueva contraseña.
                </p>
              </div>

              {serverStatus?.hasBrevoKey && serverStatus?.hasBrevoSender && (
                <div className="flex flex-col gap-2 bg-surface-container rounded-xl border border-outline-variant p-3.5">
                  <span className="text-[12px] font-semibold text-on-surface">
                    1. Enviar código a tu correo
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="email"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="Correo de administradora"
                      className="flex-1 min-w-[180px] rounded-xl bg-surface border border-outline px-3 py-2 text-[13px] text-on-surface"
                    />
                    <button
                      type="button"
                      disabled={resetBusy}
                      onClick={handleRequestResetCode}
                      className="px-4 py-2 rounded-full bg-surface border border-primary text-primary text-[12px] font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      Enviar código
                    </button>
                  </div>
                </div>
              )}

              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-on-surface">Código de recuperación</span>
                <input
                  type="text"
                  required
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="Pega tu código único"
                  className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] font-mono text-on-surface focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-on-surface">Nueva contraseña</span>
                <input
                  type={showAuthPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={resetNewPassword}
                  onChange={(e) => setResetNewPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-on-surface">Confirmar nueva contraseña</span>
                <input
                  type={showAuthPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={resetConfirmPassword}
                  onChange={(e) => setResetConfirmPassword(e.target.value)}
                  placeholder="Repite la nueva contraseña"
                  className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                />
              </label>

              {resetInfo && (
                <p className="text-[13px] text-on-surface bg-success-container/50 border border-success/30 rounded-xl px-4 py-2">
                  {resetInfo}
                </p>
              )}

              {authError && (
                <p
                  role="alert"
                  className="text-[13px] text-on-error-container bg-error-container border border-error/30 rounded-xl px-4 py-2"
                >
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={resetBusy}
                className="w-full px-6 py-3 rounded-full bg-primary text-on-primary font-semibold text-[14px] hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer"
              >
                {resetBusy ? 'Restableciendo...' : 'Guardar nueva contraseña y entrar'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowResetForm(false);
                  setAuthError(null);
                  setResetInfo(null);
                }}
                className="text-[13px] font-semibold text-on-surface-variant hover:text-primary cursor-pointer"
              >
                Volver a iniciar sesión
              </button>
            </form>
          ) : serverStatus?.hasAdminPin && authMode === 'pin' ? (
            <form onSubmit={handlePinSignIn} noValidate className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-on-surface">PIN de administrador</span>
                <div className="relative">
                  <input
                    type={showAuthPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={authPin}
                    onChange={(e) => setAuthPin(e.target.value)}
                    placeholder="Ingresa tu PIN"
                    className="w-full rounded-xl bg-surface-container border border-outline pl-3.5 pr-11 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAuthPassword((p) => !p)}
                    aria-label="Mostrar u ocultar PIN"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-on-surface-variant hover:text-primary cursor-pointer"
                  >
                    {showAuthPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>

              {authError && (
                <p
                  role="alert"
                  className="text-[13px] text-on-error-container bg-error-container border border-error/30 rounded-xl px-4 py-2"
                >
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full px-6 py-3 rounded-full bg-primary text-on-primary font-semibold text-[14px] hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer"
              >
                {authLoading ? 'Verificando...' : 'Entrar con PIN'}
              </button>
            </form>
          ) : (
            <form
              onSubmit={hasExistingEditor ? handleEditorSignIn : handleCreateEditor}
              noValidate
              className="flex flex-col gap-4"
            >
              {!hasExistingEditor && (
                <Field
                  label="Nombre de administradora"
                  value={authName}
                  onChange={setAuthName}
                  placeholder="Ej. Admin Domodachi"
                />
              )}

              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-on-surface">Correo</span>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="admin@domodachishop.com"
                  className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-on-surface">Contraseña</span>
                <div className="relative">
                  <input
                    type={showAuthPassword ? 'text' : 'password'}
                    autoComplete={hasExistingEditor ? 'current-password' : 'new-password'}
                    required
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full rounded-xl bg-surface-container border border-outline pl-3.5 pr-11 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAuthPassword((p) => !p)}
                    aria-label="Mostrar u ocultar contraseña"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-on-surface-variant hover:text-primary cursor-pointer"
                  >
                    {showAuthPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>

              {!hasExistingEditor && (
                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-semibold text-on-surface">Confirmar contraseña</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    value={authConfirm}
                    onChange={(e) => setAuthConfirm(e.target.value)}
                    placeholder="Repite la contraseña"
                    className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                  />
                </label>
              )}

              {authError && (
                <p
                  role="alert"
                  className="text-[13px] text-on-error-container bg-error-container border border-error/30 rounded-xl px-4 py-2"
                >
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full px-6 py-3 rounded-full bg-primary text-on-primary font-semibold text-[14px] hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer"
              >
                {authLoading
                  ? 'Entrando...'
                  : hasExistingEditor
                    ? 'Entrar al Admin Panel'
                    : 'Crear cuenta y entrar'}
              </button>

              {hasExistingEditor && (
                <button
                  type="button"
                  onClick={() => {
                    setShowResetForm(true);
                    setResetEmail(authEmail);
                    setAuthError(null);
                    setResetInfo(null);
                  }}
                  className="text-[13px] font-semibold text-primary hover:underline cursor-pointer self-center"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              )}
            </form>
          )}

          <div className="pt-4 border-t border-outline-variant flex flex-col gap-2">
            <button
              type="button"
              disabled={guestBusy}
              onClick={handleEnterGuestMode}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-surface-container border border-outline hover:border-primary text-[13px] font-semibold text-on-surface hover:text-primary transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Eye className="w-4 h-4" aria-hidden="true" />
              <span>{guestBusy ? 'Abriendo vista previa...' : 'Entrar como invitado (vista previa)'}</span>
            </button>
            <p className="text-[11px] text-center text-on-surface-variant leading-snug">
              Solo lectura con datos de ejemplo. No expone datos reales ni permite guardar cambios.
            </p>
          </div>
        </section>
      </main>
    );
  }

  // --- Sidebar Navigation Items (matching attached screenshot order & icons) ---
  const navItems: {
    id: AdminSection;
    label: string;
    icon: typeof LayoutGrid;
    badge?: number;
  }[] = [
    { id: 'resumen', label: 'Resumen', icon: LayoutGrid },
    { id: 'catalogo', label: 'Catálogo', icon: Store },
    { id: 'pedidos', label: 'Pedidos y Proxy', icon: ShoppingBag },
    {
      id: 'casilleros',
      label: 'Casilleros',
      icon: Inbox,
      badge: ops.lockers.filter((l) => l.status !== 'despachado').length,
    },
    { id: 'cotizaciones', label: 'Cotizaciones', icon: FileText },
    { id: 'clientes', label: 'Clientes', icon: Users },
    { id: 'envios', label: 'Envíos', icon: Truck },
  ];

  const handleSelectNav = (id: AdminSection) => {
    setActiveSection(id);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between py-6">
      <div className="flex flex-col gap-6">
        {/* Top Brand Lockup matching screenshot */}
        <div className="px-6 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => handleSelectNav('resumen')}
            className="flex items-center gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
          >
            <span className="w-10 h-10 rounded-xl bg-primary-container text-primary inline-flex items-center justify-center shrink-0 overflow-hidden">
              {draft.brandLogoUrl ? (
                <SmartImage src={draft.brandLogoUrl} alt={brandShort} compact />
              ) : (
                <Shield className="w-5 h-5" strokeWidth={2.2} aria-hidden="true" />
              )}
            </span>
            <div className="flex flex-col leading-tight">
              <span className="text-[15px] font-bold tracking-[0.02em] text-on-surface uppercase whitespace-nowrap">
                {brandShort}
              </span>
              <span className="text-[11px] font-semibold tracking-[0.06em] text-primary uppercase whitespace-nowrap">
                ADMIN PANEL
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Cerrar menú"
            className="lg:hidden p-1.5 text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links with flush-left pink pill active indicator */}
        <nav aria-label="Navegación del panel de administrador" className="flex flex-col gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`group flex items-center justify-between gap-3 py-3 pl-6 pr-4 text-[14px] whitespace-nowrap transition-colors duration-150 cursor-pointer text-left ${
                  isActive
                    ? 'mr-3 rounded-r-full bg-primary text-on-primary font-semibold'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container/60 font-semibold'
                }`}
              >
                <span className="inline-flex items-center gap-3 min-w-0">
                  <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={2} aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>

                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`min-w-[26px] h-[22px] px-2 rounded-full inline-flex items-center justify-center text-[11px] font-bold tabular-nums ${
                      isActive
                        ? 'bg-on-primary/15 text-on-primary'
                        : 'bg-primary-container text-on-primary-container'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Footer Links matching screenshot */}
      <div className="pt-4 mt-6 border-t border-outline-variant flex flex-col gap-1">
        <button
          type="button"
          onClick={() => handleSelectNav('configuracion')}
          className={`flex items-center gap-3 py-2.5 pl-6 pr-4 text-[14px] font-semibold whitespace-nowrap transition-colors cursor-pointer text-left ${
            activeSection === 'configuracion'
              ? 'mr-3 rounded-r-full bg-primary text-on-primary'
              : 'text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <Settings className="w-[18px] h-[18px] shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>Configuración</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (hasUnsaved) applyThemeToDocument(config.theme);
            onExit();
          }}
          className="flex items-center gap-3 py-2.5 pl-6 pr-4 text-[14px] font-semibold text-on-surface-variant hover:text-on-surface whitespace-nowrap transition-colors cursor-pointer text-left"
        >
          <ExternalLink className="w-[18px] h-[18px] shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>Ir al Portal</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (isGuest) {
              handleExitGuestMode();
              return;
            }
            setAdminToken(null);
            onEditorSignOut();
          }}
          className="flex items-center gap-3 py-2 pl-6 pr-4 text-[13px] font-semibold text-on-surface-variant/80 hover:text-error whitespace-nowrap transition-colors cursor-pointer text-left"
        >
          <LogOut className="w-[16px] h-[16px] shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>{isGuest ? 'Salir de modo invitado' : 'Cerrar sesión'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-on-background flex">
      {/* Desktop Fixed Left Sidebar */}
      <aside className="hidden lg:flex lg:w-[252px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-surface-container-low border-r border-outline-variant flex-col">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-[264px] max-w-[82vw] h-full bg-surface-container-low border-r border-outline-variant z-10 flex flex-col">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Right Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Top Bar */}
        <header className="lg:hidden h-14 px-4 border-b border-outline-variant bg-surface-container-low flex items-center justify-between gap-3 sticky top-0 z-30">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Abrir menú"
            className="p-2 -ml-2 text-on-surface hover:text-primary cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="text-[14px] font-bold tracking-wide text-on-surface uppercase truncate">
            {brandShort} · ADMIN
          </span>
          <button
            type="button"
            onClick={onViewCatalog}
            className="text-[12px] font-semibold text-primary whitespace-nowrap cursor-pointer"
          >
            Catálogo
          </button>
        </header>

        {/* Persistent Guest Read-Only Banner */}
        {isGuest && (
          <div
            role="alert"
            className="sticky top-0 z-40 w-full bg-warning-container border-b border-warning/40 text-on-warning-container px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px]"
          >
            <div className="flex items-center gap-2 font-semibold min-w-0">
              <Eye className="w-4 h-4 text-warning shrink-0" aria-hidden="true" />
              <span>
                Modo invitado (solo lectura) — Puedes explorar todas las funciones del panel, pero los cambios no se guardan.
              </span>
            </div>
            <button
              type="button"
              onClick={handleExitGuestMode}
              className="px-3 py-1 rounded-full bg-surface border border-outline text-[12px] font-semibold text-on-surface hover:border-primary shrink-0 cursor-pointer"
            >
              Salir
            </button>
          </div>
        )}

        <main
          onSubmitCapture={(e) => {
            if (isGuest) {
              e.preventDefault();
              e.stopPropagation();
              notifyReadOnly();
            }
          }}
          className="flex-1 w-full max-w-[1200px] px-5 sm:px-8 lg:px-10 py-8 flex flex-col gap-6"
        >
          {toast && (
            <div
              role="status"
              className="flex items-center gap-2 bg-success-container/80 border border-success/30 text-on-success-container rounded-xl px-4 py-2.5 text-[13px]"
            >
              <Check className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
              <span>{toast}</span>
            </div>
          )}

          {/* ===================== ENVÍOS Y GUÍAS (Matches screenshot!) ===================== */}
          {activeSection === 'envios' && (
            <section className="flex flex-col gap-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex flex-col gap-1.5 max-w-2xl">
                  <h1 className="font-headline text-[30px] sm:text-[34px] leading-[38px] sm:leading-[42px] font-bold tracking-[-0.5px] text-on-surface">
                    Envíos y Guías
                  </h1>
                  <p className="text-[14px] leading-[21px] text-on-surface-variant">
                    Consolidaciones solicitadas, cotización final de peso, generación de guías y despacho internacional o nacional.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleGenerateBatchLabels}
                  className="self-start md:self-auto inline-flex items-center gap-2 px-5 py-3 rounded-full bg-primary text-on-primary text-[14px] font-semibold whitespace-nowrap shrink-0 hover:opacity-95 transition-opacity cursor-pointer"
                >
                  <Printer className="w-4 h-4" strokeWidth={2.2} aria-hidden="true" />
                  <span>Generar lote de guías</span>
                </button>
              </div>

              <div className="bg-surface rounded-2xl border border-outline-variant overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[780px]">
                    <thead>
                      <tr className="border-b border-outline-variant text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant">
                        <th className="py-4 px-5">ENVÍO</th>
                        <th className="py-4 px-5">CLIENTE / DESTINO</th>
                        <th className="py-4 px-5">PAQUETERÍA / PESO</th>
                        <th className="py-4 px-5">GUÍA</th>
                        <th className="py-4 px-5">ESTADO</th>
                        <th className="py-4 px-5 text-right">ACCIÓN</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant text-[14px]">
                      {ops.shipments.map((shipment) => {
                        const statusMeta = SHIPMENT_STATUS_META[shipment.status];
                        return (
                          <tr
                            key={shipment.id}
                            className="hover:bg-surface-container/35 transition-colors"
                          >
                            <td className="py-5 px-5 font-semibold text-on-surface tabular-nums align-middle whitespace-nowrap">
                              {shipment.code}
                            </td>
                            <td className="py-5 px-5 align-middle">
                              <div className="font-semibold text-on-surface">
                                {shipment.clientName} · {shipment.masterlistId}
                              </div>
                              <div className="text-[13px] text-on-surface-variant">
                                {shipment.destination}
                              </div>
                            </td>
                            <td className="py-5 px-5 text-on-surface-variant align-middle tabular-nums">
                              {shipment.carrier} · {shipment.weightKg.toFixed(2)} kg
                            </td>
                            <td className="py-5 px-5 align-middle tabular-nums">
                              {shipment.trackingCode ? (
                                <span className="font-semibold text-on-surface">
                                  {shipment.trackingCode}
                                </span>
                              ) : (
                                <span className="text-on-surface-variant">Por cotizar</span>
                              )}
                            </td>
                            <td className="py-5 px-5 align-middle">
                              <span
                                className={`inline-flex items-center px-3 py-1 rounded-full text-[12px] font-semibold whitespace-nowrap ${statusMeta.badgeClass}`}
                              >
                                {statusMeta.label}
                              </span>
                            </td>
                            <td className="py-5 px-5 text-right align-middle whitespace-nowrap">
                              {shipment.status === 'por_cotizar' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setQuoteShipment(shipment);
                                    setShipCarrier(shipment.carrier);
                                    setShipWeight(shipment.weightKg.toFixed(2));
                                    setShipQuoteAmount(
                                      shipment.quoteMxn
                                        ? String(shipment.quoteMxn)
                                        : String(Math.round(shipment.weightKg * 260))
                                    );
                                    setShipTracking(shipment.trackingCode);
                                    const matchedClient = accounts.find(
                                      (a) =>
                                        a.masterlistId.toLowerCase() ===
                                        shipment.masterlistId.toLowerCase()
                                    );
                                    setShipEmailTo(matchedClient?.email || '');
                                    setShipSendEmail(false);
                                  }}
                                  className="px-4 py-1.5 rounded-full bg-primary text-on-primary text-[12px] font-semibold hover:opacity-95 transition-opacity cursor-pointer"
                                >
                                  Enviar cotización
                                </button>
                              ) : shipment.status === 'en_transito' ? (
                                <button
                                  type="button"
                                  onClick={() => setViewShipment(shipment)}
                                  className="px-4 py-1.5 rounded-full bg-surface-container border border-outline text-on-surface text-[12px] font-semibold hover:border-primary transition-colors cursor-pointer"
                                >
                                  Ver guía
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setPrintShipment(shipment)}
                                  className="px-4 py-1.5 rounded-full bg-surface-container border border-outline text-on-surface text-[12px] font-semibold hover:border-primary transition-colors cursor-pointer"
                                >
                                  Imprimir
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {ops.shipments.length === 0 && (
                  <div className="p-8 text-center text-[14px] text-on-surface-variant">
                    Aún no hay envíos registrados.
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setShipClient('');
                    setShipMasterlist('');
                    setShipDest('');
                    setShipCarrier('DHL Express');
                    setShipWeight('1.00');
                    setShipTracking('');
                    setShipQuoteAmount('');
                    setShowNewShipmentModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Registrar nuevo envío</span>
                </button>
              </div>
            </section>
          )}

          {/* ===================== RESUMEN ===================== */}
          {activeSection === 'resumen' && (
            <section className="flex flex-col gap-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="font-headline text-[30px] sm:text-[34px] font-bold tracking-[-0.5px] text-on-surface">
                    Resumen general
                  </h1>
                  <p className="text-[14px] text-on-surface-variant">
                    Hola, {isGuest ? 'Invitado (solo lectura)' : editorAccount?.name}. Estado actual de {draft.brandName}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    clearProductForm();
                    setShowProductForm(true);
                    setActiveSection('catalogo');
                  }}
                  className="self-start sm:self-auto inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-on-primary text-[14px] font-semibold hover:opacity-95 cursor-pointer"
                >
                  <Plus className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
                  <span>Publicar producto</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                  label="Productos publicados"
                  value={draft.products.filter((p) => p.status !== 'borrador').length}
                  sub={`${draft.products.length} en total`}
                  onClick={() => setActiveSection('catalogo')}
                />
                <StatCard
                  label="Pedidos registrados"
                  value={allOrders.length}
                  sub={`${accounts.length} clientes`}
                  onClick={() => setActiveSection('pedidos')}
                />
                <StatCard
                  label="En casilleros"
                  value={ops.lockers.filter((l) => l.status !== 'despachado').length}
                  sub="Listos o en bodega"
                  onClick={() => setActiveSection('casilleros')}
                />
                <StatCard
                  label="Envíos por cotizar"
                  value={ops.shipments.filter((s) => s.status === 'por_cotizar').length}
                  sub={`${ops.shipments.length} envíos activos`}
                  onClick={() => setActiveSection('envios')}
                />
              </div>

              <div className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-[18px] font-semibold text-on-surface">
                    Envíos recientes
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveSection('envios')}
                    className="text-[13px] font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Ver envíos y guías
                  </button>
                </div>
                <div className="divide-y divide-outline-variant">
                  {ops.shipments.slice(0, 4).map((s) => (
                    <div
                      key={s.id}
                      className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2 text-[14px]"
                    >
                      <div>
                        <span className="font-semibold text-on-surface tabular-nums">
                          {s.code}
                        </span>
                        <span className="text-on-surface-variant">
                          {' '}
                          · {s.clientName} · {s.carrier}
                        </span>
                      </div>
                      <span
                        className={`px-3 py-0.5 rounded-full text-[12px] font-semibold ${SHIPMENT_STATUS_META[s.status].badgeClass}`}
                      >
                        {SHIPMENT_STATUS_META[s.status].label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* ===================== CATÁLOGO (Publicar productos con fotos) ===================== */}
          {activeSection === 'catalogo' && (
            <section className="flex flex-col gap-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="font-headline text-[30px] sm:text-[34px] font-bold tracking-[-0.5px] text-on-surface">
                    Catálogo
                  </h1>
                  <p className="text-[14px] text-on-surface-variant">
                    Publica y edita productos con fotos desde tu dispositivo o enlaces públicos de imagen.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onViewCatalog}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-surface-container border border-outline text-on-surface text-[13px] font-semibold hover:border-primary cursor-pointer"
                  >
                    <Eye className="w-4 h-4" aria-hidden="true" />
                    <span>Ver tienda</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearProductForm();
                      setShowProductForm((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-on-primary text-[14px] font-semibold hover:opacity-95 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
                    <span>{showProductForm && !editingProductId ? 'Cerrar formulario' : 'Nuevo producto'}</span>
                  </button>
                </div>
              </div>

              {showProductForm && (
                <form
                  onSubmit={handleSubmitProduct}
                  noValidate
                  className="bg-surface rounded-2xl border border-outline-variant p-6 grid grid-cols-1 lg:grid-cols-5 gap-6"
                >
                  <div className="lg:col-span-2 flex flex-col gap-3">
                    <span className="text-[13px] font-semibold text-on-surface">Foto del producto</span>
                    <div className="aspect-[4/3] w-full rounded-xl bg-surface-container border border-outline-variant overflow-hidden">
                      <SmartImage
                        src={prodImageUrl}
                        alt={prodTitle || 'Vista previa'}
                        fallbackLabel="Sube una foto o pega un enlace"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={uploadingImage}
                        onClick={() => productImageInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface-container border border-outline hover:border-primary text-[12px] font-semibold text-on-surface cursor-pointer"
                      >
                        <ImagePlus className="w-4 h-4 text-primary" aria-hidden="true" />
                        <span>{uploadingImage ? 'Procesando...' : 'Subir foto'}</span>
                      </button>
                      {prodImageUrl && (
                        <button
                          type="button"
                          onClick={() => setProdImageUrl('')}
                          className="text-[12px] font-semibold text-error hover:underline cursor-pointer"
                        >
                          Quitar
                        </button>
                      )}
                      <input
                        ref={productImageInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleUploadProductImage}
                        className="hidden"
                      />
                    </div>
                    <input
                      type="url"
                      value={prodImageUrl.startsWith('data:') ? '' : prodImageUrl}
                      onChange={(e) => setProdImageUrl(e.target.value)}
                      placeholder="O pega un enlace público de imagen"
                      className="w-full rounded-xl bg-surface-container border border-outline px-3 py-2 text-[12px] text-on-surface focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div className="lg:col-span-3 flex flex-col gap-4">
                    <Field
                      label="Nombre del producto"
                      value={prodTitle}
                      onChange={setProdTitle}
                      placeholder="Ej. Álbum TXT — Sanctuary Ver."
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Field
                        label="Categoría"
                        value={prodCategory}
                        onChange={setProdCategory}
                        placeholder="Álbumes, Photocards..."
                      />
                      <label className="flex flex-col gap-1.5">
                        <span className="text-[13px] font-semibold text-on-surface">Tienda</span>
                        <select
                          value={prodStore}
                          onChange={(e) => setProdStore(e.target.value)}
                          className="w-full rounded-xl bg-surface-container border border-outline px-3 py-2.5 text-[14px] text-on-surface focus:outline-none focus:border-primary"
                        >
                          {draft.proxyStores.map((s) => (
                            <option key={s} value={s} className="bg-surface">
                              {s}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <label className="flex flex-col gap-1.5">
                        <span className="text-[13px] font-semibold text-on-surface">Precio MXN</span>
                        <input
                          type="number"
                          min="1"
                          step="0.01"
                          value={prodPrice}
                          onChange={(e) => setProdPrice(e.target.value)}
                          className="w-full rounded-xl bg-surface-container border border-outline px-3 py-2.5 text-[14px] text-on-surface tabular-nums focus:outline-none focus:border-primary"
                        />
                      </label>
                      <label className="flex flex-col gap-1.5">
                        <span className="text-[13px] font-semibold text-on-surface">Espacios</span>
                        <input
                          type="number"
                          min="0"
                          value={prodSlots}
                          onChange={(e) => setProdSlots(e.target.value)}
                          className="w-full rounded-xl bg-surface-container border border-outline px-3 py-2.5 text-[14px] text-on-surface tabular-nums focus:outline-none focus:border-primary"
                        />
                      </label>
                      <label className="flex flex-col gap-1.5">
                        <span className="text-[13px] font-semibold text-on-surface">Estado</span>
                        <select
                          value={prodStatus}
                          onChange={(e) => setProdStatus(e.target.value as ProductStatus)}
                          className="w-full rounded-xl bg-surface-container border border-outline px-2.5 py-2.5 text-[13px] text-on-surface focus:outline-none focus:border-primary"
                        >
                          {PRODUCT_STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value} className="bg-surface">
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <Field
                        label="Cierre"
                        value={prodDeadline}
                        onChange={setProdDeadline}
                        placeholder="15 ene"
                      />
                    </div>
                    <Field
                      label="Enlace externo (opcional)"
                      value={prodExternalUrl}
                      onChange={setProdExternalUrl}
                      placeholder="https://..."
                    />
                    <TextAreaField
                      label="Descripción"
                      value={prodDescription}
                      onChange={setProdDescription}
                      placeholder="Versión, beneficios POB, notas de pago..."
                    />

                    {prodError && (
                      <p className="text-[13px] text-on-error-container bg-error-container border border-error/30 rounded-xl px-4 py-2">
                        {prodError}
                      </p>
                    )}

                    <div className="flex items-center justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          clearProductForm();
                          setShowProductForm(false);
                        }}
                        className="px-4 py-2.5 rounded-full border border-outline text-[13px] font-semibold text-on-surface-variant cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="px-6 py-2.5 rounded-full bg-primary text-on-primary text-[14px] font-semibold hover:opacity-95 cursor-pointer"
                      >
                        {editingProductId ? 'Guardar producto' : 'Publicar producto'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="bg-surface rounded-2xl border border-outline-variant overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[740px]">
                    <thead>
                      <tr className="border-b border-outline-variant text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant">
                        <th className="py-4 px-5">PRODUCTO</th>
                        <th className="py-4 px-5">TIENDA / CATEGORÍA</th>
                        <th className="py-4 px-5">PRECIO</th>
                        <th className="py-4 px-5">ESPACIOS</th>
                        <th className="py-4 px-5">ESTADO</th>
                        <th className="py-4 px-5 text-right">ACCIÓN</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant text-[14px]">
                      {draft.products.map((product) => (
                        <tr key={product.id} className="hover:bg-surface-container/35">
                          <td className="py-4 px-5">
                            <div className="flex items-center gap-3">
                              <div className="w-12 h-10 rounded-lg bg-surface-container overflow-hidden shrink-0">
                                <SmartImage src={product.imageUrl} alt={product.title} compact />
                              </div>
                              <div className="font-semibold text-on-surface max-w-[240px] truncate">
                                {product.title}
                              </div>
                            </div>
                          </td>
                          <td className="py-4 px-5 text-on-surface-variant">
                            {product.store} · {product.category}
                          </td>
                          <td className="py-4 px-5 font-semibold text-on-surface tabular-nums">
                            {formatMxn(product.priceMxn)}
                          </td>
                          <td className="py-4 px-5 text-on-surface-variant tabular-nums">
                            {product.slotsAvailable}
                          </td>
                          <td className="py-4 px-5">
                            <span
                              className={`inline-flex px-3 py-1 rounded-full text-[12px] font-semibold whitespace-nowrap ${
                                product.status === 'disponible'
                                  ? 'bg-success-container text-success'
                                  : product.status === 'preorden'
                                    ? 'bg-secondary-container text-on-primary-container'
                                    : product.status === 'agotado'
                                      ? 'bg-error-container text-on-error-container'
                                      : 'bg-warning-container text-warning'
                              }`}
                            >
                              {PRODUCT_STATUS_OPTIONS.find((o) => o.value === product.status)?.label}
                            </span>
                          </td>
                          <td className="py-4 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openEditProduct(product)}
                                className="px-3.5 py-1.5 rounded-full bg-surface-container border border-outline text-[12px] font-semibold text-on-surface hover:border-primary cursor-pointer"
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const copy: ProductItem = {
                                    ...product,
                                    id: `prod_${Date.now()}`,
                                    title: `${product.title} (copia)`,
                                    status: 'borrador',
                                    publishedAt: new Date().toISOString(),
                                  };
                                  persistConfig(
                                    { ...draft, products: [copy, ...draft.products] },
                                    'Duplicado como borrador.'
                                  );
                                }}
                                aria-label="Duplicar"
                                className="p-1.5 text-on-surface-variant hover:text-on-surface cursor-pointer"
                              >
                                <Copy className="w-4 h-4" />
                              </button>
                              {confirmDeleteProdId !== product.id ? (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteProdId(product.id)}
                                  aria-label="Eliminar"
                                  className="p-1.5 text-on-surface-variant hover:text-error cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    persistConfig(
                                      {
                                        ...draft,
                                        products: draft.products.filter((p) => p.id !== product.id),
                                      },
                                      'Producto eliminado.'
                                    );
                                    setConfirmDeleteProdId(null);
                                  }}
                                  className="px-3 py-1 rounded-full bg-error text-on-error text-[11px] font-semibold cursor-pointer"
                                >
                                  Confirmar
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {draft.products.length === 0 && (
                  <div className="p-8 text-center text-[14px] text-on-surface-variant">
                    Aún no hay productos publicados. Pulsa «Nuevo producto» para subir tu primer artículo con foto.
                  </div>
                )}
              </div>
            </section>
          )}

          {/* ===================== PEDIDOS Y PROXY ===================== */}
          {activeSection === 'pedidos' && (
            <section className="flex flex-col gap-6">
              <div>
                <h1 className="font-headline text-[30px] sm:text-[34px] font-bold tracking-[-0.5px] text-on-surface">
                  Pedidos y Proxy
                </h1>
                <p className="text-[14px] text-on-surface-variant">
                  Solicitudes registradas por tus clientes en masterlist. Actualiza el estado conforme confirmes compras.
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-surface rounded-xl border border-outline-variant w-fit max-w-full overflow-x-auto">
                {([{ value: 'todos', label: 'Todos' }, ...ORDER_STATUS_OPTIONS] as const).map(
                  (opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setOrderFilter(opt.value)}
                      className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold whitespace-nowrap cursor-pointer ${
                        orderFilter === opt.value
                          ? 'bg-surface-container-high text-primary'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {opt.label}
                    </button>
                  )
                )}
              </div>

              <div className="bg-surface rounded-2xl border border-outline-variant overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[740px]">
                    <thead>
                      <tr className="border-b border-outline-variant text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant">
                        <th className="py-4 px-5">CÓDIGO</th>
                        <th className="py-4 px-5">CLIENTE</th>
                        <th className="py-4 px-5">PRODUCTO / TIENDA</th>
                        <th className="py-4 px-5">ESTIMADO</th>
                        <th className="py-4 px-5">ESTADO</th>
                        <th className="py-4 px-5 text-right">ACCIÓN</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant text-[14px]">
                      {filteredAllOrders.map(({ account, order }) => (
                        <tr key={order.id} className="hover:bg-surface-container/35">
                          <td className="py-4 px-5 font-semibold text-on-surface tabular-nums">
                            {order.masterlistCode}
                          </td>
                          <td className="py-4 px-5">
                            <div className="font-semibold text-on-surface">{account.fullName}</div>
                            <div className="text-[12px] text-on-surface-variant">
                              {account.masterlistId}
                            </div>
                          </td>
                          <td className="py-4 px-5">
                            <div className="font-semibold text-on-surface">{order.productName}</div>
                            <div className="text-[12px] text-on-surface-variant">
                              {order.store} · {order.quantity} pza
                            </div>
                          </td>
                          <td className="py-4 px-5 font-semibold text-on-surface tabular-nums">
                            {formatMxn(order.estimatedMxn * order.quantity)}
                          </td>
                          <td className="py-4 px-5">
                            <select
                              aria-label="Estado del pedido"
                              value={order.status}
                              onChange={(e) =>
                                updateOrderStatus(
                                  account.id,
                                  order.id,
                                  e.target.value as OrderStatus
                                )
                              }
                              className="rounded-full bg-surface-container border border-outline px-3 py-1 text-[12px] font-semibold text-on-surface focus:outline-none focus:border-primary"
                            >
                              {ORDER_STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value} className="bg-surface">
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-4 px-5 text-right">
                            <button
                              type="button"
                              onClick={() => deleteOrder(account.id, order.id)}
                              aria-label="Eliminar pedido"
                              className="p-1.5 text-on-surface-variant hover:text-error cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {filteredAllOrders.length === 0 && (
                  <div className="p-8 text-center text-[14px] text-on-surface-variant">
                    No hay pedidos registrados en esta vista.
                  </div>
                )}
              </div>
            </section>
          )}

          {/* ===================== CASILLEROS ===================== */}
          {activeSection === 'casilleros' && (
            <section className="flex flex-col gap-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="font-headline text-[30px] sm:text-[34px] font-bold tracking-[-0.5px] text-on-surface">
                    Casilleros
                  </h1>
                  <p className="text-[14px] text-on-surface-variant">
                    Artículos recibidos en bodega listos para consolidar y enviar a Envíos y Guías.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewLockerForm((p) => !p)}
                  className="self-start md:self-auto inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-on-primary text-[14px] font-semibold hover:opacity-95 cursor-pointer"
                >
                  <Plus className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
                  <span>Registrar llegada</span>
                </button>
              </div>

              {showNewLockerForm && (
                <form
                  onSubmit={handleCreateLocker}
                  className="bg-surface rounded-2xl border border-outline-variant p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
                >
                  <Field
                    label="Cliente"
                    value={locClient}
                    onChange={setLocClient}
                    placeholder="Nombre"
                  />
                  <Field
                    label="Masterlist ID"
                    value={locMasterlist}
                    onChange={setLocMasterlist}
                    placeholder="DMD-8492"
                  />
                  <Field
                    label="Artículo"
                    value={locItem}
                    onChange={setLocItem}
                    placeholder="Ej. Álbum Stray Kids"
                  />
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[13px] font-semibold text-on-surface">Peso (kg)</span>
                    <input
                      type="number"
                      min="0.05"
                      step="0.05"
                      value={locWeight}
                      onChange={(e) => setLocWeight(e.target.value)}
                      className="w-full rounded-xl bg-surface-container border border-outline px-3 py-2.5 text-[14px] text-on-surface tabular-nums focus:outline-none focus:border-primary"
                    />
                  </label>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-full bg-primary text-on-primary text-[14px] font-semibold cursor-pointer"
                  >
                    Guardar
                  </button>
                  <div className="sm:col-span-2 lg:col-span-2">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[12px] font-semibold text-on-surface-variant">Tienda origen</span>
                      <select
                        value={locStore}
                        onChange={(e) => setLocStore(e.target.value)}
                        className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] text-on-surface"
                      >
                        {draft.proxyStores.map((s) => (
                          <option key={s} value={s} className="bg-surface">
                            {s}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </form>
              )}

              <div className="bg-surface rounded-2xl border border-outline-variant overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[700px]">
                    <thead>
                      <tr className="border-b border-outline-variant text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant">
                        <th className="py-4 px-5">CLIENTE</th>
                        <th className="py-4 px-5">ARTÍCULO / TIENDA</th>
                        <th className="py-4 px-5">PESO</th>
                        <th className="py-4 px-5">ESTADO</th>
                        <th className="py-4 px-5 text-right">ACCIÓN</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant text-[14px]">
                      {ops.lockers.map((locker) => (
                        <tr key={locker.id} className="hover:bg-surface-container/35">
                          <td className="py-4 px-5">
                            <div className="font-semibold text-on-surface">{locker.clientName}</div>
                            <div className="text-[12px] text-on-surface-variant">
                              {locker.masterlistId}
                            </div>
                          </td>
                          <td className="py-4 px-5">
                            <div className="font-semibold text-on-surface">{locker.itemTitle}</div>
                            <div className="text-[12px] text-on-surface-variant">{locker.store}</div>
                          </td>
                          <td className="py-4 px-5 text-on-surface-variant tabular-nums">
                            {locker.weightKg.toFixed(2)} kg
                          </td>
                          <td className="py-4 px-5">
                            <span
                              className={`inline-flex px-3 py-1 rounded-full text-[12px] font-semibold ${LOCKER_STATUS_META[locker.status].badgeClass}`}
                            >
                              {LOCKER_STATUS_META[locker.status].label}
                            </span>
                          </td>
                          <td className="py-4 px-5 text-right whitespace-nowrap">
                            {locker.status !== 'despachado' ? (
                              <button
                                type="button"
                                onClick={() => handleConsolidateLockerToShipment(locker)}
                                className="px-4 py-1.5 rounded-full bg-primary text-on-primary text-[12px] font-semibold hover:opacity-95 cursor-pointer"
                              >
                                Consolidar envío
                              </button>
                            ) : (
                              <span className="text-[12px] text-on-surface-variant">En envíos</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {ops.lockers.length === 0 && (
                  <div className="p-8 text-center text-[14px] text-on-surface-variant">
                    No hay artículos en casilleros todavía. Pulsa «Registrar llegada» para agregar uno.
                  </div>
                )}
              </div>
            </section>
          )}

          {/* ===================== COTIZACIONES ===================== */}
          {activeSection === 'cotizaciones' && (
            <section className="flex flex-col gap-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="font-headline text-[30px] sm:text-[34px] font-bold tracking-[-0.5px] text-on-surface">
                    Cotizaciones
                  </h1>
                  <p className="text-[14px] text-on-surface-variant">
                    Cotizaciones personalizadas para compras proxy en Corea, Japón y otras tiendas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewQuoteForm((p) => !p)}
                  className="self-start md:self-auto inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-on-primary text-[14px] font-semibold hover:opacity-95 cursor-pointer"
                >
                  <Plus className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
                  <span>Nueva cotización</span>
                </button>
              </div>

              {showNewQuoteForm && (
                <form
                  onSubmit={handleCreateQuote}
                  className="bg-surface rounded-2xl border border-outline-variant p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
                >
                  <Field label="Cliente" value={qClient} onChange={setQClient} placeholder="Nombre" />
                  <Field
                    label="Masterlist ID"
                    value={qMasterlist}
                    onChange={setQMasterlist}
                    placeholder="DMD-8492"
                  />
                  <Field
                    label="Producto"
                    value={qProduct}
                    onChange={setQProduct}
                    placeholder="Photocard / álbum..."
                  />
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[13px] font-semibold text-on-surface">Tienda</span>
                    <select
                      value={qStore}
                      onChange={(e) => setQStore(e.target.value)}
                      className="rounded-xl bg-surface-container border border-outline px-3 py-2.5 text-[14px] text-on-surface"
                    >
                      {draft.proxyStores.map((s) => (
                        <option key={s} value={s} className="bg-surface">
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[13px] font-semibold text-on-surface">Monto MXN</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={qAmount}
                      onChange={(e) => setQAmount(e.target.value)}
                      className="rounded-xl bg-surface-container border border-outline px-3 py-2.5 text-[14px] text-on-surface tabular-nums"
                    />
                  </label>
                  <Field label="Enlace (opcional)" value={qUrl} onChange={setQUrl} placeholder="https://..." />
                  <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
                    <button
                      type="submit"
                      className="px-6 py-2.5 rounded-full bg-primary text-on-primary text-[14px] font-semibold cursor-pointer"
                    >
                      Guardar cotización
                    </button>
                  </div>
                </form>
              )}

              <div className="bg-surface rounded-2xl border border-outline-variant overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[700px]">
                    <thead>
                      <tr className="border-b border-outline-variant text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant">
                        <th className="py-4 px-5">FOLIO</th>
                        <th className="py-4 px-5">CLIENTE</th>
                        <th className="py-4 px-5">PRODUCTO / TIENDA</th>
                        <th className="py-4 px-5">MONTO</th>
                        <th className="py-4 px-5">ESTADO</th>
                        <th className="py-4 px-5 text-right">ACCIÓN</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant text-[14px]">
                      {ops.quotes.map((q) => (
                        <tr key={q.id} className="hover:bg-surface-container/35">
                          <td className="py-4 px-5 font-semibold text-on-surface tabular-nums">
                            {q.code}
                          </td>
                          <td className="py-4 px-5">
                            <div className="font-semibold text-on-surface">{q.clientName}</div>
                            <div className="text-[12px] text-on-surface-variant">{q.masterlistId}</div>
                          </td>
                          <td className="py-4 px-5">
                            <div className="font-semibold text-on-surface">{q.productTitle}</div>
                            <div className="text-[12px] text-on-surface-variant">{q.store}</div>
                          </td>
                          <td className="py-4 px-5 font-semibold text-on-surface tabular-nums">
                            {formatMxn(q.amountMxn)}
                          </td>
                          <td className="py-4 px-5">
                            <select
                              aria-label="Estado de cotización"
                              value={q.status}
                              onChange={(e) =>
                                persistOps(
                                  {
                                    ...ops,
                                    quotes: ops.quotes.map((item) =>
                                      item.id === q.id
                                        ? { ...item, status: e.target.value as QuoteStatus }
                                        : item
                                    ),
                                  },
                                  'Estado actualizado.'
                                )
                              }
                              className={`rounded-full px-3 py-1 text-[12px] font-semibold border-0 ${QUOTE_STATUS_META[q.status].badgeClass}`}
                            >
                              <option value="pendiente">Pendiente</option>
                              <option value="enviada">Enviada</option>
                              <option value="aceptada">Aceptada</option>
                              <option value="rechazada">Rechazada</option>
                            </select>
                          </td>
                          <td className="py-4 px-5 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                persistOps(
                                  { ...ops, quotes: ops.quotes.filter((item) => item.id !== q.id) },
                                  'Cotización eliminada.'
                                )
                              }
                              className="p-1.5 text-on-surface-variant hover:text-error cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {ops.quotes.length === 0 && (
                  <div className="p-8 text-center text-[14px] text-on-surface-variant">
                    Aún no hay cotizaciones registradas.
                  </div>
                )}
              </div>
            </section>
          )}

          {/* ===================== CLIENTES ===================== */}
          {activeSection === 'clientes' && (
            <section className="flex flex-col gap-6">
              <div>
                <h1 className="font-headline text-[30px] sm:text-[34px] font-bold tracking-[-0.5px] text-on-surface">
                  Clientes
                </h1>
                <p className="text-[14px] text-on-surface-variant">
                  Administra las cuentas registradas, su masterlist y su saldo a favor.
                </p>
              </div>

              <div className="bg-surface rounded-2xl border border-outline-variant overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[720px]">
                    <thead>
                      <tr className="border-b border-outline-variant text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant">
                        <th className="py-4 px-5">CLIENTE</th>
                        <th className="py-4 px-5">MASTERLIST</th>
                        <th className="py-4 px-5">WHATSAPP</th>
                        <th className="py-4 px-5">PEDIDOS</th>
                        <th className="py-4 px-5">SALDO A FAVOR</th>
                        <th className="py-4 px-5 text-right">ACCIÓN</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant text-[14px]">
                      {accounts.map((acc) => {
                        const isEditing = editingClientId === acc.id;
                        return (
                          <tr key={acc.id} className="hover:bg-surface-container/35">
                            <td className="py-4 px-5">
                              {isEditing ? (
                                <input
                                  type="text"
                                  value={acc.fullName}
                                  onChange={(e) =>
                                    updateSingleAccount(acc.id, (a) => ({
                                      ...a,
                                      fullName: e.target.value,
                                    }))
                                  }
                                  className="rounded-lg bg-surface-container border border-outline px-2.5 py-1 text-[13px] text-on-surface"
                                />
                              ) : (
                                <>
                                  <div className="font-semibold text-on-surface">{acc.fullName}</div>
                                  <div className="text-[12px] text-on-surface-variant">{acc.email}</div>
                                </>
                              )}
                            </td>
                            <td className="py-4 px-5 text-on-surface-variant tabular-nums">
                              {isEditing ? (
                                <input
                                  type="text"
                                  value={acc.masterlistId}
                                  onChange={(e) =>
                                    updateSingleAccount(acc.id, (a) => ({
                                      ...a,
                                      masterlistId: e.target.value,
                                    }))
                                  }
                                  className="w-28 rounded-lg bg-surface-container border border-outline px-2.5 py-1 text-[13px] text-on-surface tabular-nums"
                                />
                              ) : (
                                acc.masterlistId
                              )}
                            </td>
                            <td className="py-4 px-5 text-on-surface-variant tabular-nums">
                              {acc.whatsapp}
                            </td>
                            <td className="py-4 px-5 text-on-surface tabular-nums">
                              {acc.orders.length}
                            </td>
                            <td className="py-4 px-5 font-semibold text-primary tabular-nums">
                              {isEditing ? (
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={acc.saldoFavorMxn}
                                  onChange={(e) =>
                                    updateSingleAccount(acc.id, (a) => ({
                                      ...a,
                                      saldoFavorMxn: Math.max(0, Number.parseFloat(e.target.value) || 0),
                                    }))
                                  }
                                  className="w-28 rounded-lg bg-surface-container border border-outline px-2.5 py-1 text-[13px] text-on-surface tabular-nums"
                                />
                              ) : (
                                formatMxn(acc.saldoFavorMxn)
                              )}
                            </td>
                            <td className="py-4 px-5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingClientId(isEditing ? null : acc.id)
                                  }
                                  className="px-3.5 py-1.5 rounded-full bg-surface-container border border-outline text-[12px] font-semibold text-on-surface hover:border-primary cursor-pointer"
                                >
                                  {isEditing ? 'Listo' : 'Editar'}
                                </button>
                                {confirmDeleteAccountId !== acc.id ? (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteAccountId(acc.id)}
                                    className="p-1.5 text-on-surface-variant hover:text-error cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onUpdateAccounts(accounts.filter((a) => a.id !== acc.id));
                                      setConfirmDeleteAccountId(null);
                                      showToast('Cuenta eliminada.');
                                    }}
                                    className="px-3 py-1 rounded-full bg-error text-on-error text-[11px] font-semibold cursor-pointer"
                                  >
                                    Confirmar
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {accounts.length === 0 && (
                  <div className="p-8 text-center text-[14px] text-on-surface-variant">
                    Aún no hay clientes registrados en este navegador.
                  </div>
                )}
              </div>
            </section>
          )}

          {/* ===================== CONFIGURACIÓN (Marca, Reglas, Tiendas/EMS, Colores, Seguridad) ===================== */}
          {activeSection === 'configuracion' && (
            <section className="flex flex-col gap-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="font-headline text-[30px] sm:text-[34px] font-bold tracking-[-0.5px] text-on-surface">
                    Configuración
                  </h1>
                  <p className="text-[14px] text-on-surface-variant">
                    Edita marca, logo, textos, reglas, tiendas proxy, EMS, colores y respaldo.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => persistConfig(draft, 'Configuración guardada en toda la app.')}
                  className="self-start md:self-auto inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-on-primary text-[14px] font-semibold hover:opacity-95 cursor-pointer"
                >
                  <Save className="w-4 h-4" aria-hidden="true" />
                  <span>{hasUnsaved ? 'Guardar cambios' : 'Guardado'}</span>
                </button>
              </div>

              <div className="flex items-center gap-1 p-1 bg-surface rounded-xl border border-outline-variant w-fit max-w-full overflow-x-auto">
                {(
                  [
                    { id: 'textos', label: 'Marca y Textos' },
                    { id: 'reglas', label: 'Reglas' },
                    { id: 'ems', label: 'Tiendas y EMS' },
                    { id: 'apariencia', label: 'Apariencia' },
                    { id: 'pagos', label: 'Pagos y comprobantes' },
                    { id: 'integraciones', label: 'Base de datos' },
                    { id: 'seguridad', label: 'Seguridad y Respaldo' },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setConfigSubTab(sub.id)}
                    className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold whitespace-nowrap cursor-pointer ${
                      configSubTab === sub.id
                        ? 'bg-surface-container-high text-primary'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              {configSubTab === 'textos' && (
                <div className="bg-surface rounded-2xl border border-outline-variant p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Field
                    label="Nombre de la tienda"
                    value={draft.brandName}
                    onChange={(v) => updateDraft((p) => ({ ...p, brandName: v }))}
                  />
                  <Field
                    label="Versión de términos"
                    value={draft.termsVersion}
                    onChange={(v) => updateDraft((p) => ({ ...p, termsVersion: v }))}
                  />
                  <div className="md:col-span-2 bg-surface-container rounded-xl border border-outline-variant p-4 flex flex-wrap items-center gap-4">
                    <div className="w-12 h-12 rounded-lg bg-primary-container text-primary overflow-hidden shrink-0">
                      {draft.brandLogoUrl ? (
                        <SmartImage src={draft.brandLogoUrl} alt={draft.brandName} compact />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Shield className="w-5 h-5" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => logoImageInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface border border-outline text-[12px] font-semibold text-on-surface cursor-pointer"
                      >
                        <ImagePlus className="w-3.5 h-3.5 text-primary" />
                        <span>Subir logo</span>
                      </button>
                      <input
                        type="url"
                        value={draft.brandLogoUrl?.startsWith('data:') ? '' : draft.brandLogoUrl ?? ''}
                        onChange={(e) => updateDraft((p) => ({ ...p, brandLogoUrl: e.target.value }))}
                        placeholder="O pega un enlace público de logo"
                        className="flex-1 min-w-[200px] rounded-lg bg-surface border border-outline px-3 py-1.5 text-[12px] text-on-surface"
                      />
                      {draft.brandLogoUrl && (
                        <button
                          type="button"
                          onClick={() => updateDraft((p) => ({ ...p, brandLogoUrl: '' }))}
                          className="text-[12px] font-semibold text-error hover:underline cursor-pointer"
                        >
                          Quitar logo
                        </button>
                      )}
                      <input
                        ref={logoImageInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleUploadLogoImage}
                        className="hidden"
                      />
                    </div>
                  </div>
                  <Field
                    label="Título principal (Términos)"
                    value={draft.termsHeadline}
                    onChange={(v) => updateDraft((p) => ({ ...p, termsHeadline: v }))}
                  />
                  <Field
                    label="Texto del botón (Términos)"
                    value={draft.termsCtaLabel}
                    onChange={(v) => updateDraft((p) => ({ ...p, termsCtaLabel: v }))}
                  />
                  <div className="md:col-span-2">
                    <TextAreaField
                      label="Descripción (Términos)"
                      value={draft.termsSubtitle}
                      onChange={(v) => updateDraft((p) => ({ ...p, termsSubtitle: v }))}
                    />
                  </div>
                  <Field
                    label="Título del catálogo"
                    value={draft.catalogTitle}
                    onChange={(v) => updateDraft((p) => ({ ...p, catalogTitle: v }))}
                  />
                  <Field
                    label="Subtítulo del catálogo"
                    value={draft.catalogSubtitle}
                    onChange={(v) => updateDraft((p) => ({ ...p, catalogSubtitle: v }))}
                  />
                </div>
              )}

              {configSubTab === 'reglas' && (
                <div className="flex flex-col gap-4">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((prev) => ({
                          ...prev,
                          terms: [
                            ...prev.terms,
                            {
                              id: `rule_${Date.now()}`,
                              title: `${prev.terms.length + 1}. Nueva regla`,
                              items: [{ text: 'Escribe la condición.' }],
                            },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-primary text-on-primary text-[13px] font-semibold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Agregar regla</span>
                    </button>
                  </div>
                  {draft.terms.map((section, sIdx) => (
                    <article
                      key={section.id}
                      className="bg-surface rounded-2xl border border-outline-variant p-5 flex flex-col gap-3"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={section.title}
                          onChange={(e) =>
                            updateSection(sIdx, (s) => ({ ...s, title: e.target.value }))
                          }
                          className="flex-1 rounded-xl bg-surface-container border border-outline px-3 py-2 text-[15px] font-semibold text-primary"
                        />
                        <button
                          type="button"
                          disabled={sIdx === 0}
                          onClick={() =>
                            updateDraft((prev) => {
                              const copy = [...prev.terms];
                              const [m] = copy.splice(sIdx, 1);
                              copy.splice(sIdx - 1, 0, m);
                              return { ...prev, terms: copy };
                            })
                          }
                          className="p-2 rounded-lg border border-outline text-on-surface-variant disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={sIdx === draft.terms.length - 1}
                          onClick={() =>
                            updateDraft((prev) => {
                              const copy = [...prev.terms];
                              const [m] = copy.splice(sIdx, 1);
                              copy.splice(sIdx + 1, 0, m);
                              return { ...prev, terms: copy };
                            })
                          }
                          className="p-2 rounded-lg border border-outline text-on-surface-variant disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={draft.terms.length <= 1}
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              terms: prev.terms.filter((_, i) => i !== sIdx),
                            }))
                          }
                          className="p-2 rounded-lg border border-outline text-on-surface-variant hover:text-error disabled:opacity-35 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {section.items.map((item, iIdx) => (
                        <div key={iIdx} className="flex items-start gap-2">
                          <textarea
                            rows={2}
                            value={item.text}
                            onChange={(e) =>
                              updateItem(sIdx, iIdx, { ...item, text: e.target.value })
                            }
                            className="flex-1 rounded-lg bg-surface-container border border-outline px-3 py-2 text-[13px] text-on-surface"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateSection(sIdx, (s) => ({
                                ...s,
                                items: s.items.filter((_, i) => i !== iIdx),
                              }))
                            }
                            className="p-2 text-on-surface-variant hover:text-error cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() =>
                          updateSection(sIdx, (s) => ({
                            ...s,
                            items: [...s.items, { text: 'Nuevo punto.' }],
                          }))
                        }
                        className="self-start text-[12px] font-semibold text-primary hover:underline cursor-pointer"
                      >
                        + Agregar punto
                      </button>
                    </article>
                  ))}
                </div>
              )}

              {configSubTab === 'ems' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-4">
                    <h2 className="text-[16px] font-semibold text-primary">Reglas EMS</h2>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[13px] font-semibold text-on-surface">Días sin multa</span>
                      <input
                        type="number"
                        min="0"
                        value={draft.emsSettings.graceDays}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            emsSettings: {
                              ...p.emsSettings,
                              graceDays: Math.max(0, Number.parseInt(e.target.value, 10) || 0),
                            },
                          }))
                        }
                        className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[14px] text-on-surface tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[13px] font-semibold text-on-surface">Multa diaria (MXN)</span>
                      <input
                        type="number"
                        min="0"
                        value={draft.emsSettings.dailyPenaltyMxn}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            emsSettings: {
                              ...p.emsSettings,
                              dailyPenaltyMxn: Math.max(0, Number.parseFloat(e.target.value) || 0),
                            },
                          }))
                        }
                        className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[14px] text-on-surface tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[13px] font-semibold text-on-surface">Días para pasar a stock</span>
                      <input
                        type="number"
                        min="1"
                        value={draft.emsSettings.stockThresholdDays}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            emsSettings: {
                              ...p.emsSettings,
                              stockThresholdDays: Math.max(
                                1,
                                Number.parseInt(e.target.value, 10) || 1
                              ),
                            },
                          }))
                        }
                        className="rounded-xl bg-surface-container border border-outline px-3 py-2 text-[14px] text-on-surface tabular-nums"
                      />
                    </label>
                  </div>

                  <div className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-3">
                    <h2 className="text-[16px] font-semibold text-primary">Tiendas proxy</h2>
                    {draft.proxyStores.map((st, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={st}
                          onChange={(e) =>
                            updateDraft((p) => ({
                              ...p,
                              proxyStores: p.proxyStores.map((item, i) =>
                                i === idx ? e.target.value : item
                              ),
                            }))
                          }
                          className="flex-1 rounded-xl bg-surface-container border border-outline px-3 py-2 text-[14px] text-on-surface"
                        />
                        <button
                          type="button"
                          disabled={draft.proxyStores.length <= 1}
                          onClick={() =>
                            updateDraft((p) => ({
                              ...p,
                              proxyStores: p.proxyStores.filter((_, i) => i !== idx),
                            }))
                          }
                          className="p-2 text-on-surface-variant hover:text-error disabled:opacity-35 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                    <div className="flex items-center gap-2 pt-2">
                      <input
                        type="text"
                        value={newStoreName}
                        onChange={(e) => setNewStoreName(e.target.value)}
                        placeholder="Nueva tienda..."
                        className="flex-1 rounded-xl bg-surface-container border border-outline px-3 py-2 text-[13px] text-on-surface"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newStoreName.trim()) return;
                          updateDraft((p) => ({
                            ...p,
                            proxyStores: [...p.proxyStores, newStoreName.trim()],
                          }));
                          setNewStoreName('');
                        }}
                        className="px-4 py-2 rounded-full bg-primary text-on-primary text-[13px] font-semibold cursor-pointer"
                      >
                        Agregar
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {configSubTab === 'apariencia' && (
                <div className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-5 max-w-2xl">
                  <div className="flex flex-wrap gap-2">
                    {THEME_PRESETS.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => updateDraft((p) => ({ ...p, theme: { ...preset.theme } }))}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-container border border-outline-variant hover:border-primary text-[12px] font-semibold text-on-surface cursor-pointer"
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full"
                          style={{ backgroundColor: preset.theme.primary }}
                        />
                        <span>{preset.name}</span>
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-col gap-3">
                    <ColorRow
                      label="Color principal / acento"
                      value={draft.theme.primary}
                      onChange={(v) => updateDraft((p) => ({ ...p, theme: { ...p.theme, primary: v } }))}
                    />
                    <ColorRow
                      label="Texto sobre acento"
                      value={draft.theme.onPrimary}
                      onChange={(v) => updateDraft((p) => ({ ...p, theme: { ...p.theme, onPrimary: v } }))}
                    />
                    <ColorRow
                      label="Fondo general"
                      value={draft.theme.background}
                      onChange={(v) => updateDraft((p) => ({ ...p, theme: { ...p.theme, background: v } }))}
                    />
                    <ColorRow
                      label="Superficie principal"
                      value={draft.theme.surface}
                      onChange={(v) => updateDraft((p) => ({ ...p, theme: { ...p.theme, surface: v } }))}
                    />
                    <ColorRow
                      label="Tarjetas internas"
                      value={draft.theme.surfaceContainer}
                      onChange={(v) =>
                        updateDraft((p) => ({ ...p, theme: { ...p.theme, surfaceContainer: v } }))
                      }
                    />
                  </div>
                </div>
              )}

              {configSubTab === 'pagos' && (
                <AdminPaymentsPanel
                  config={draft}
                  adminToken={isGuest ? guestToken : adminToken}
                  readOnly={isGuest}
                  demoReceipts={DEMO_ADMIN_RECEIPTS}
                  onReadOnlyBlock={notifyReadOnly}
                  onSaveConfig={(next, msg) => persistConfig(next, msg)}
                  onToast={showToast}
                />
              )}

              {configSubTab === 'integraciones' && (
                <IntegrationsPanel
                  config={draft}
                  accounts={accounts}
                  ops={ops}
                  serverStatus={
                    isGuest
                      ? {
                          hasAdminPin: false,
                          hasBrevoKey: false,
                          hasBrevoSender: false,
                          hasEditorAccount: true,
                          hasAppsScript: false,
                          backend: 'demo_readonly',
                        }
                      : serverStatus
                  }
                  adminToken={isGuest ? null : adminToken}
                  readOnly={isGuest}
                  onReadOnlyBlock={notifyReadOnly}
                  onRefreshServerStatus={() => {
                    if (isGuest) {
                      notifyReadOnly();
                      return;
                    }
                    fetchServerStatus();
                  }}
                  onToast={showToast}
                  onRequestPinUnlock={isGuest ? undefined : verifyServerPin}
                  onApplyImportedData={(imported) => {
                    persistConfig(
                      {
                        ...draft,
                        ...imported.configPatch,
                        products:
                          imported.products.length > 0 ? imported.products : draft.products,
                      },
                      'Catálogo y configuración actualizados desde Google Sheets.'
                    );
                    persistOps({
                      shipments:
                        imported.shipments.length > 0 ? imported.shipments : ops.shipments,
                      lockers: imported.lockers.length > 0 ? imported.lockers : ops.lockers,
                      quotes: imported.quotes.length > 0 ? imported.quotes : ops.quotes,
                    });
                  }}
                />
              )}

              {configSubTab === 'seguridad' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-4">
                    <div className="flex items-center gap-2 text-primary">
                      <KeyRound className="w-5 h-5" />
                      <h2 className="text-[16px] font-semibold text-on-surface">
                        Cambiar contraseña
                      </h2>
                    </div>
                    <p className="text-[13px] text-on-surface-variant">
                      {isGuest ? 'invitado@demo.local (solo lectura)' : editorAccount?.email}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="password"
                        disabled={isGuest}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder={isGuest ? 'Bloqueado en modo invitado' : 'Nueva contraseña (mín. 6)'}
                        className="flex-1 min-w-[180px] rounded-xl bg-surface-container border border-outline px-3 py-2 text-[14px] text-on-surface disabled:opacity-50"
                      />
                      <button
                        type="button"
                        disabled={isGuest}
                        onClick={async () => {
                          if (isGuest) {
                            notifyReadOnly();
                            return;
                          }
                          if (newPassword.trim().length < 6) {
                            setPwdMsg('Usa al menos 6 caracteres.');
                            return;
                          }
                          if (!adminToken) {
                            setPwdMsg('Vuelve a iniciar sesión como editor para cambiar la contraseña.');
                            return;
                          }
                          const res = await apiUpdateEditorPassword(newPassword.trim(), adminToken);
                          setPwdMsg(res.ok ? 'Contraseña actualizada en el servidor.' : res.error || 'Error al actualizar.');
                          if (res.ok) setNewPassword('');
                        }}
                        className="px-5 py-2 rounded-full bg-primary text-on-primary text-[13px] font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {isGuest ? 'Bloqueado' : 'Actualizar'}
                      </button>
                    </div>
                    {pwdMsg && <p className="text-[12px] text-on-surface-variant">{pwdMsg}</p>}
                  </div>

                  <div className="bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-4">
                    <h2 className="text-[16px] font-semibold text-on-surface">Respaldo y datos</h2>
                    <div className="flex flex-wrap gap-2.5">
                      {!isGuest && (
                        <a
                          href="/domodachi-shop-proyecto.zip"
                          download="domodachi-shop-proyecto.zip"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-primary text-on-primary text-[13px] font-semibold hover:opacity-95 cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                          <span>Descargar código (.zip)</span>
                        </a>
                      )}
                      <button
                        type="button"
                        disabled={isGuest}
                        onClick={handleExportJson}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-surface-container border border-outline text-[13px] font-semibold text-on-surface hover:border-primary disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        <span>Exportar JSON</span>
                      </button>
                      <button
                        type="button"
                        disabled={isGuest}
                        onClick={() => {
                          if (isGuest) {
                            notifyReadOnly();
                            return;
                          }
                          fileInputRef.current?.click();
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-surface-container border border-outline text-[13px] font-semibold text-on-surface hover:border-primary disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        <span>Importar JSON</span>
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="application/json"
                        onChange={handleImportJson}
                        className="hidden"
                      />
                      {!confirmReset ? (
                        <button
                          type="button"
                          onClick={() => setConfirmReset(true)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-warning/40 text-[13px] font-semibold text-warning cursor-pointer"
                        >
                          <RotateCcw className="w-4 h-4" />
                          <span>Restaurar original</span>
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const fresh = onResetConfig();
                              setDraft(fresh);
                              setHasUnsaved(false);
                              setConfirmReset(false);
                              showToast('Diseño restaurado.');
                            }}
                            className="px-4 py-2 rounded-full bg-warning text-on-warning text-[13px] font-semibold cursor-pointer"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmReset(false)}
                            className="text-[12px] text-on-surface-variant cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}
        </main>
      </div>

      {/* ===================== MODALS FOR ENVÍOS Y GUÍAS ===================== */}
      {quoteShipment && (
        <Modal title={`Enviar cotización · ${quoteShipment.code}`} onClose={() => setQuoteShipment(null)}>
          <form onSubmit={handleSendQuoteSubmit} className="flex flex-col gap-4">
            <p className="text-[13px] text-on-surface-variant">
              Cliente: <strong className="text-on-surface">{quoteShipment.clientName}</strong> ·{' '}
              {quoteShipment.destination}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Paquetería" value={shipCarrier} onChange={setShipCarrier} />
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-on-surface">Peso final (kg)</span>
                <input
                  type="number"
                  min="0.1"
                  step="0.05"
                  value={shipWeight}
                  onChange={(e) => setShipWeight(e.target.value)}
                  className="rounded-xl bg-surface-container border border-outline px-3 py-2.5 text-[14px] text-on-surface tabular-nums"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-on-surface">Cotización (MXN)</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={shipQuoteAmount}
                  onChange={(e) => setShipQuoteAmount(e.target.value)}
                  className="rounded-xl bg-surface-container border border-outline px-3 py-2.5 text-[14px] text-on-surface tabular-nums"
                />
              </label>
              <Field
                label="Guía (opcional)"
                value={shipTracking}
                onChange={setShipTracking}
                placeholder="Automática si se deja vacío"
              />
            </div>

            {serverStatus?.hasBrevoKey && serverStatus?.hasBrevoSender && adminToken && (
              <div className="bg-surface-container rounded-xl border border-outline-variant p-3.5 flex flex-col gap-2.5">
                <label className="inline-flex items-center gap-2.5 text-[13px] font-semibold text-on-surface cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shipSendEmail}
                    onChange={(e) => setShipSendEmail(e.target.checked)}
                    className="domodachi-checkbox"
                  />
                  <span>Enviar cotización por correo (Brevo)</span>
                </label>
                {shipSendEmail && (
                  <input
                    type="email"
                    required
                    value={shipEmailTo}
                    onChange={(e) => setShipEmailTo(e.target.value)}
                    placeholder="correo-cliente@ejemplo.com"
                    className="w-full rounded-xl bg-surface border border-outline px-3 py-2 text-[13px] text-on-surface"
                  />
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setQuoteShipment(null)}
                className="px-4 py-2 rounded-full border border-outline text-[13px] font-semibold text-on-surface-variant cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-full bg-primary text-on-primary text-[13px] font-semibold cursor-pointer"
              >
                Guardar y generar guía
              </button>
            </div>
          </form>
        </Modal>
      )}

      {viewShipment && (
        <Modal title={`Guía ${viewShipment.code}`} onClose={() => setViewShipment(null)}>
          <div className="flex flex-col gap-4 text-[14px]">
            <div className="bg-surface-container rounded-xl border border-outline-variant p-4 flex flex-col gap-2">
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Cliente</span>
                <span className="font-semibold text-on-surface">
                  {viewShipment.clientName} · {viewShipment.masterlistId}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-on-surface-variant">Destino</span>
                <span className="text-on-surface text-right">{viewShipment.destination}</span>
              </div>
              {viewShipment.shippingPhone && (
                <div className="flex justify-between gap-4">
                  <span className="text-on-surface-variant">Teléfono</span>
                  <span className="text-on-surface font-mono">{viewShipment.shippingPhone}</span>
                </div>
              )}
              {viewShipment.shippingReferences && (
                <div className="flex justify-between gap-4">
                  <span className="text-on-surface-variant">Referencias</span>
                  <span className="text-on-surface text-right">{viewShipment.shippingReferences}</span>
                </div>
              )}
              {viewShipment.transitLine && (
                <div className="flex justify-between gap-4">
                  <span className="text-on-surface-variant">Línea / transporte</span>
                  <span className="text-on-surface text-right">{viewShipment.transitLine}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Paquetería / peso</span>
                <span className="text-on-surface tabular-nums">
                  {viewShipment.carrier} · {viewShipment.weightKg.toFixed(2)} kg
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Número de guía</span>
                <span className="font-bold text-primary tabular-nums">
                  {viewShipment.trackingCode || 'Sin asignar'}
                </span>
              </div>
              {viewShipment.quoteMxn !== undefined && (
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">Costo envío</span>
                  <span className="font-semibold text-on-surface tabular-nums">
                    {formatMxn(viewShipment.quoteMxn)}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                value={viewShipment.status}
                onChange={(e) => {
                  const status = e.target.value as ShipmentStatus;
                  persistOps(
                    {
                      ...ops,
                      shipments: ops.shipments.map((s) =>
                        s.id === viewShipment.id ? { ...s, status } : s
                      ),
                    },
                    'Estado del envío actualizado.'
                  );
                  setViewShipment({ ...viewShipment, status });
                }}
                className="rounded-full bg-surface-container border border-outline px-3 py-2 text-[13px] font-semibold text-on-surface"
              >
                <option value="por_cotizar">Por cotizar</option>
                <option value="etiqueta_lista">Etiqueta lista</option>
                <option value="en_transito">En tránsito</option>
                <option value="entregado">Entregado</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  setPrintShipment(viewShipment);
                  setViewShipment(null);
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-primary text-on-primary text-[13px] font-semibold cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir etiqueta</span>
              </button>
            </div>
          </div>
        </Modal>
      )}

      {printShipment && (
        <Modal title={`Etiqueta lista · ${printShipment.code}`} onClose={() => setPrintShipment(null)}>
          <div className="flex flex-col gap-4">
            <div className="bg-background border border-outline rounded-xl p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between border-b border-outline-variant pb-3">
                <div>
                  <div className="text-[16px] font-bold text-on-surface uppercase">
                    {brandShort} SHOP
                  </div>
                  <div className="text-[12px] text-primary font-semibold">
                    {printShipment.carrier}
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="text-[12px] text-on-surface-variant">{printShipment.code}</div>
                  <div className="text-[14px] font-bold text-on-surface">
                    {printShipment.weightKg.toFixed(2)} kg
                  </div>
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-on-surface-variant">
                  Destinatario
                </div>
                <div className="text-[16px] font-bold text-on-surface">
                  {printShipment.clientName} ({printShipment.masterlistId})
                </div>
                <div className="text-[14px] text-on-surface-variant">
                  {printShipment.destination}
                </div>
              </div>
              <div className="pt-2 border-t border-outline-variant flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider text-on-surface-variant">
                  Guía de rastreo
                </span>
                <span className="text-[15px] font-mono font-bold text-on-surface tabular-nums">
                  {printShipment.trackingCode || 'PENDIENTE'}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPrintShipment(null)}
                className="px-4 py-2 rounded-full border border-outline text-[13px] font-semibold text-on-surface-variant cursor-pointer"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-primary text-on-primary text-[13px] font-semibold cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir</span>
              </button>
            </div>
          </div>
        </Modal>
      )}

      {showNewShipmentModal && (
        <Modal title="Nuevo envío" onClose={() => setShowNewShipmentModal(false)}>
          <form onSubmit={handleCreateShipment} className="flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Cliente" value={shipClient} onChange={setShipClient} placeholder="Ej. Sofía López" />
              <Field label="Masterlist ID" value={shipMasterlist} onChange={setShipMasterlist} placeholder="DMD-9012" />
            </div>
            <Field label="Destino" value={shipDest} onChange={setShipDest} placeholder="CDMX, Monterrey..." />
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-on-surface">Paquetería</span>
                <select
                  value={shipCarrier}
                  onChange={(e) => setShipCarrier(e.target.value)}
                  className="rounded-xl bg-surface-container border border-outline px-3 py-2.5 text-[14px] text-on-surface"
                >
                  <option value="DHL">Paquetería privada — DHL</option>
                  <option value="Estafeta">Paquetería privada — Estafeta</option>
                  <option value="FedEx">Paquetería privada — FedEx</option>
                  <option value="Correos de México">Correos de México</option>
                  <option value="Entrega personal">Entrega personal</option>
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-on-surface">Peso (kg)</span>
                <input
                  type="number"
                  min="0.1"
                  step="0.05"
                  value={shipWeight}
                  onChange={(e) => setShipWeight(e.target.value)}
                  className="rounded-xl bg-surface-container border border-outline px-3 py-2.5 text-[14px] text-on-surface tabular-nums"
                />
              </label>
            </div>
            <Field label="Guía (opcional)" value={shipTracking} onChange={setShipTracking} />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewShipmentModal(false)}
                className="px-4 py-2 rounded-full border border-outline text-[13px] font-semibold text-on-surface-variant cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-full bg-primary text-on-primary text-[13px] font-semibold cursor-pointer"
              >
                Agregar envío
              </button>
            </div>
          </form>
        </Modal>
      )}

      {batchSummary && (
        <Modal title="Lote de guías generado" onClose={() => setBatchSummary(null)}>
          <div className="flex flex-col gap-3">
            <p className="text-[13px] text-on-surface-variant">
              Se generaron {batchSummary.length} guía(s) y quedaron listas para impresión:
            </p>
            <ul className="bg-surface-container rounded-xl border border-outline-variant p-4 flex flex-col gap-1.5 text-[13px] font-mono text-on-surface tabular-nums">
              {batchSummary.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setBatchSummary(null)}
                className="px-5 py-2 rounded-full bg-primary text-on-primary text-[13px] font-semibold cursor-pointer"
              >
                Listo
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  onClick,
}: {
  label: string;
  value: number;
  sub: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-left bg-surface rounded-2xl border border-outline-variant hover:border-primary/60 p-5 flex flex-col gap-1 transition-colors cursor-pointer"
    >
      <span className="text-[12px] font-semibold text-on-surface-variant">{label}</span>
      <span className="text-[30px] leading-[36px] font-bold text-on-surface tabular-nums">
        {value}
      </span>
      <span className="text-[12px] text-on-surface-variant">{sub}</span>
    </button>
  );
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg bg-surface rounded-2xl border border-outline-variant p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-outline-variant">
          <h2 className="text-[18px] font-bold text-on-surface">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1 text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-semibold text-on-surface">{label}</span>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface placeholder:text-on-surface-variant/55 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
      />
    </label>
  );
}

function TextAreaField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-semibold text-on-surface">{label}</span>
      <textarea
        rows={2}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface placeholder:text-on-surface-variant/55 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 resize-y"
      />
    </label>
  );
}

function ColorRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 bg-surface-container rounded-xl border border-outline-variant px-3.5 py-2.5">
      <span className="text-[13px] font-semibold text-on-surface">{label}</span>
      <div className="flex items-center gap-2 shrink-0">
        <input
          type="color"
          value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#F279AE'}
          onChange={(e) => onChange(e.target.value)}
          aria-label={label}
          className="w-8 h-8 rounded-md border border-outline bg-transparent cursor-pointer"
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={7}
          className="w-24 rounded-lg bg-surface border border-outline px-2.5 py-1.5 text-[12px] text-on-surface font-mono uppercase tabular-nums focus:outline-none focus:border-primary"
        />
      </div>
    </div>
  );
}

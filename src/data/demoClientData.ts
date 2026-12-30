import type { ShipmentItem } from './adminData';
import type { PaymentAccount, ProductItem, SiteConfig } from './siteConfig';
import { DEFAULT_SITE_CONFIG } from './siteConfig';
import type { PaymentReceipt, UserAccount } from '../utils/storage';
import type { CartEntry } from '../utils/shopLists';

/**
 * Rol completamente separado del modo invitado de administrador (`guest` / `demo_readonly`)
 * y de las cuentas reales de clientas.
 * Todo vive exclusivamente en `sessionStorage` con prefijo `domodachi_demo_client_*`.
 * Nunca se envía ninguna escritura a Netlify Functions, Google Apps Script ni producción.
 */
export const DEMO_CLIENT_ROLE = 'demo_client' as const;

export const DEMO_CLIENT_KEYS = {
  ACTIVE: 'domodachi_demo_client_active_v1',
  ACCOUNT: 'domodachi_demo_client_account_v1',
  SHIPMENTS: 'domodachi_demo_client_shipments_v1',
  RECEIPTS: 'domodachi_demo_client_receipts_v1',
  CART: 'domodachi_demo_client_cart_v1',
  WISHLIST: 'domodachi_demo_client_wishlist_v1',
} as const;

const DEMO_CLIENT_LISTS_EVENT = 'domodachi_demo_client_lists_change';

export const DEMO_CLIENT_SAMPLE_PRODUCTS: ProductItem[] = [
  {
    id: 'demo_cli_p1',
    title: 'Mini Álbum Vol. 4 — Edición Limitada (Demo)',
    category: 'Álbumes',
    store: 'Weverse Shop',
    priceMxn: 490,
    slotsAvailable: 8,
    status: 'preorden',
    description: 'Producto de ejemplo para probar búsqueda, filtros, carrito y pedidos simulados.',
    deadline: '2027-02-15',
    publishedAt: '2027-01-01T10:00:00.000Z',
  },
  {
    id: 'demo_cli_p2',
    title: 'Lightstick Oficial Ver. 2 (Demo)',
    category: 'Merch',
    store: 'Ktown4u',
    priceMxn: 1150,
    slotsAvailable: 4,
    status: 'disponible',
    description: 'Artículo de prueba disponible para entrega inmediata simulada.',
    publishedAt: '2027-01-02T12:00:00.000Z',
  },
  {
    id: 'demo_cli_p3',
    title: 'Set de Photocards POB Especial (Demo)',
    category: 'Photocards',
    store: 'Mercari Japón',
    priceMxn: 320,
    slotsAvailable: 6,
    status: 'disponible',
    description: 'Ejemplo de compra proxy para explorar el flujo de pedido y comprobante.',
    publishedAt: '2027-01-03T15:00:00.000Z',
  },
  {
    id: 'demo_cli_p4',
    title: 'Photobook Aniversario (Demo)',
    category: 'Álbumes',
    store: 'Bunjang',
    priceMxn: 780,
    slotsAvailable: 0,
    status: 'agotado',
    description: 'Ejemplo de artículo agotado en catálogo.',
    publishedAt: '2027-01-04T09:00:00.000Z',
  },
];

export const DEMO_CLIENT_SAMPLE_BANKS: PaymentAccount[] = [
  {
    id: 'demo_cli_bank_1',
    bankName: 'Banco Demo (Ejemplo)',
    accountHolder: 'Tienda Demo — No transferir',
    clabe: '000000000000000000',
    accountNumber: '0000 0000 0000 0000',
    instructions: 'Cuenta ficticia únicamente para probar el botón copiar y subir comprobantes.',
  },
];

export function createInitialDemoClientAccount(termsVersion?: string): UserAccount {
  return {
    id: 'demo_client_user',
    masterlistId: 'DEMO-C001',
    fullName: 'Clienta de Prueba',
    email: 'prueba-cliente@demo.local',
    whatsapp: '00-0000-0000',
    socialHandle: '@clienta_demo',
    passwordHash: '',
    isMinorWithConsent: true,
    termsAcceptedAt: '2027-01-01T10:00:00.000Z',
    termsVersion: termsVersion || DEFAULT_SITE_CONFIG.termsVersion,
    saldoFavorMxn: 150,
    orders: [
      {
        id: 'demo_cli_ord_1',
        masterlistCode: 'DEMO-GO-201',
        productName: 'Mini Álbum Vol. 4 — Edición Limitada (Demo)',
        store: 'Weverse Shop',
        quantity: 1,
        estimatedMxn: 490,
        paymentMode: 'apartado',
        status: 'confirmado',
        notes: 'Pedido de ejemplo en modo prueba.',
        createdAt: '2027-01-03T13:00:00.000Z',
      },
      {
        id: 'demo_cli_ord_2',
        masterlistCode: 'DEMO-GO-202',
        productName: 'Lightstick Oficial Ver. 2 (Demo)',
        store: 'Ktown4u',
        quantity: 1,
        estimatedMxn: 1150,
        paymentMode: 'completo',
        status: 'en_camino',
        emsPendingMxn: 320,
        emsDaysSinceNotice: 3,
        notes: 'Seguimiento de ejemplo.',
        createdAt: '2027-01-01T15:30:00.000Z',
      },
    ],
    savedAddresses: [
      {
        id: 'demo_cli_addr_1',
        label: 'Casa (Ejemplo)',
        fullName: 'Clienta de Prueba',
        phone: '0000000000',
        street: 'Calle Ejemplo 123',
        neighborhood: 'Colonia Demo',
        cityState: 'Ciudad Ejemplo, MX',
        postalCode: '00000',
        references: 'Puerta color crema (dato ficticio)',
        createdAt: '2027-01-01T10:00:00.000Z',
      },
    ],
    createdAt: '2027-01-01T10:00:00.000Z',
  };
}

export function createInitialDemoClientShipments(): ShipmentItem[] {
  return [
    {
      id: 'demo_cli_ship_1',
      code: '#DEMO-ENV-01',
      clientName: 'Clienta de Prueba',
      masterlistId: 'DEMO-C001',
      destination: 'Calle Ejemplo 123, Col. Colonia Demo, Ciudad Ejemplo, MX, CP 00000',
      carrier: 'Paquetería privada (DHL)',
      weightKg: 1.2,
      trackingCode: 'DEMO-GUIA-001',
      status: 'en_transito',
      quoteMxn: 260,
      deliveryType: 'paqueteria_privada',
      privateCarrier: 'DHL',
      shippingPhone: '0000000000',
      shippingReferences: 'Envío ficticio de ejemplo',
      createdAt: '2027-01-02T14:00:00.000Z',
    },
  ];
}

export function buildDemoClientConfig(baseConfig: SiteConfig): SiteConfig {
  const hasRealProducts = baseConfig.products.some((p) => p.status !== 'borrador');
  const hasRealBanks = (baseConfig.paymentAccounts || []).length > 0;
  return {
    ...baseConfig,
    products: hasRealProducts ? baseConfig.products : DEMO_CLIENT_SAMPLE_PRODUCTS,
    paymentAccounts: hasRealBanks ? baseConfig.paymentAccounts : DEMO_CLIENT_SAMPLE_BANKS,
  };
}

export function isDemoClientActive(): boolean {
  try {
    return sessionStorage.getItem(DEMO_CLIENT_KEYS.ACTIVE) === DEMO_CLIENT_ROLE;
  } catch {
    return false;
  }
}

export function startDemoClientSession(termsVersion?: string): UserAccount {
  const account = createInitialDemoClientAccount(termsVersion);
  try {
    sessionStorage.setItem(DEMO_CLIENT_KEYS.ACTIVE, DEMO_CLIENT_ROLE);
    sessionStorage.setItem(DEMO_CLIENT_KEYS.ACCOUNT, JSON.stringify(account));
    sessionStorage.setItem(
      DEMO_CLIENT_KEYS.SHIPMENTS,
      JSON.stringify(createInitialDemoClientShipments())
    );
    sessionStorage.setItem(DEMO_CLIENT_KEYS.RECEIPTS, JSON.stringify([]));
    sessionStorage.setItem(DEMO_CLIENT_KEYS.CART, JSON.stringify([]));
    sessionStorage.setItem(DEMO_CLIENT_KEYS.WISHLIST, JSON.stringify([]));
    window.dispatchEvent(new Event(DEMO_CLIENT_LISTS_EVENT));
  } catch {
    // Ignore storage errors gracefully
  }
  return account;
}

export function resetDemoClientSession(termsVersion?: string): UserAccount {
  return startDemoClientSession(termsVersion);
}

export function clearDemoClientSession(): void {
  try {
    Object.values(DEMO_CLIENT_KEYS).forEach((key) => sessionStorage.removeItem(key));
    window.dispatchEvent(new Event(DEMO_CLIENT_LISTS_EVENT));
  } catch {
    // Ignore storage errors gracefully
  }
}

export function loadDemoClientAccount(termsVersion?: string): UserAccount {
  try {
    const raw = sessionStorage.getItem(DEMO_CLIENT_KEYS.ACCOUNT);
    if (raw) {
      const parsed = JSON.parse(raw) as UserAccount;
      if (parsed && parsed.id === 'demo_client_user') return parsed;
    }
  } catch {
    // Fallback to fresh account
  }
  return createInitialDemoClientAccount(termsVersion);
}

export function saveDemoClientAccount(account: UserAccount): void {
  try {
    sessionStorage.setItem(DEMO_CLIENT_KEYS.ACCOUNT, JSON.stringify(account));
  } catch {
    // Ignore storage errors
  }
}

export function loadDemoClientShipments(): ShipmentItem[] {
  try {
    const raw = sessionStorage.getItem(DEMO_CLIENT_KEYS.SHIPMENTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore
  }
  return createInitialDemoClientShipments();
}

export function saveDemoClientShipments(shipments: ShipmentItem[]): void {
  try {
    sessionStorage.setItem(DEMO_CLIENT_KEYS.SHIPMENTS, JSON.stringify(shipments));
  } catch {
    // Ignore
  }
}

export function loadDemoClientReceipts(): PaymentReceipt[] {
  try {
    const raw = sessionStorage.getItem(DEMO_CLIENT_KEYS.RECEIPTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore
  }
  return [];
}

export function saveDemoClientReceipts(receipts: PaymentReceipt[]): void {
  try {
    sessionStorage.setItem(DEMO_CLIENT_KEYS.RECEIPTS, JSON.stringify(receipts));
  } catch {
    // Ignore
  }
}

export function loadDemoClientCart(): CartEntry[] {
  try {
    const raw = sessionStorage.getItem(DEMO_CLIENT_KEYS.CART);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDemoClientCart(entries: CartEntry[]): void {
  try {
    sessionStorage.setItem(DEMO_CLIENT_KEYS.CART, JSON.stringify(entries));
    window.dispatchEvent(new Event(DEMO_CLIENT_LISTS_EVENT));
  } catch {
    // Ignore
  }
}

export function loadDemoClientWishlist(): string[] {
  try {
    const raw = sessionStorage.getItem(DEMO_CLIENT_KEYS.WISHLIST);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDemoClientWishlist(ids: string[]): void {
  try {
    sessionStorage.setItem(DEMO_CLIENT_KEYS.WISHLIST, JSON.stringify(Array.from(new Set(ids))));
    window.dispatchEvent(new Event(DEMO_CLIENT_LISTS_EVENT));
  } catch {
    // Ignore
  }
}

export function subscribeDemoClientLists(listener: () => void): () => void {
  window.addEventListener(DEMO_CLIENT_LISTS_EVENT, listener);
  return () => window.removeEventListener(DEMO_CLIENT_LISTS_EVENT, listener);
}

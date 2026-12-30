import { ProductItem, ProductStatus, SiteConfig } from '../data/siteConfig';
import {
  AdminOpsData,
  LockerItem,
  LockerStatus,
  QuoteItem,
  QuoteStatus,
  ShipmentItem,
  ShipmentStatus,
} from '../data/adminData';
import { UserAccount } from '../utils/storage';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const SHEET_ID_STORAGE_KEY = 'domodachi_sheets_spreadsheet_id_v1';

export const REQUIRED_TABS = [
  'Productos',
  'Envios',
  'Casilleros',
  'Cotizaciones',
  'Clientes',
  'Pedidos',
  'Config',
] as const;

type TabName = (typeof REQUIRED_TABS)[number];

const TAB_HEADERS: Record<TabName, string[]> = {
  Productos: [
    'id',
    'title',
    'category',
    'store',
    'priceMxn',
    'slotsAvailable',
    'status',
    'imageUrl',
    'description',
    'deadline',
    'externalUrl',
    'publishedAt',
  ],
  Envios: [
    'id',
    'code',
    'clientName',
    'masterlistId',
    'destination',
    'carrier',
    'weightKg',
    'trackingCode',
    'status',
    'quoteMxn',
    'notes',
    'createdAt',
  ],
  Casilleros: [
    'id',
    'clientName',
    'masterlistId',
    'itemTitle',
    'store',
    'weightKg',
    'storageDays',
    'status',
    'arrivedAt',
  ],
  Cotizaciones: [
    'id',
    'code',
    'clientName',
    'masterlistId',
    'productTitle',
    'store',
    'productUrl',
    'amountMxn',
    'status',
    'createdAt',
  ],
  Clientes: [
    'id',
    'masterlistId',
    'fullName',
    'email',
    'whatsapp',
    'socialHandle',
    'saldoFavorMxn',
    'termsAcceptedAt',
    'createdAt',
  ],
  Pedidos: [
    'id',
    'clientEmail',
    'masterlistCode',
    'productName',
    'store',
    'quantity',
    'estimatedMxn',
    'paymentMode',
    'status',
    'notes',
    'createdAt',
  ],
  Config: ['key', 'value'],
};

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch && urlMatch[1]) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{20,80}$/.test(trimmed)) return trimmed;
  return null;
}

export function loadSavedSpreadsheetId(): string {
  try {
    return localStorage.getItem(SHEET_ID_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveSpreadsheetId(id: string): void {
  try {
    if (id.trim()) {
      localStorage.setItem(SHEET_ID_STORAGE_KEY, id.trim());
    } else {
      localStorage.removeItem(SHEET_ID_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

async function sheetsFetch(url: string, token: string, init: RequestInit = {}) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  if (res.status === 401) {
    const err = new Error('AUTH_EXPIRED');
    throw err;
  }
  if (!res.ok) {
    const payload = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(payload.error?.message || `Error de Google Sheets (HTTP ${res.status})`);
  }
  return res.json();
}

export async function createDomodachiSpreadsheet(
  token: string,
  brandName: string
): Promise<{ spreadsheetId: string; title: string }> {
  const title = `${brandName} — Base de Datos`;
  const created = (await sheetsFetch(SHEETS_API_BASE, token, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title },
      sheets: REQUIRED_TABS.map((name) => ({
        properties: { title: name },
      })),
    }),
  })) as { spreadsheetId: string; properties?: { title?: string } };

  // Write headers to every tab
  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(created.spreadsheetId)}/values:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: REQUIRED_TABS.map((tab) => ({
          range: `${tab}!A1`,
          values: [TAB_HEADERS[tab]],
        })),
      }),
    }
  );

  return {
    spreadsheetId: created.spreadsheetId,
    title: created.properties?.title || title,
  };
}

export async function inspectAndEnsureTabs(
  token: string,
  spreadsheetId: string
): Promise<{ title: string; tabs: string[] }> {
  const meta = (await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?fields=properties.title,sheets.properties.title`,
    token
  )) as {
    properties?: { title?: string };
    sheets?: { properties?: { title?: string } }[];
  };

  const existingTabs = (meta.sheets || [])
    .map((s) => s.properties?.title || '')
    .filter(Boolean);

  const missingTabs = REQUIRED_TABS.filter((tab) => !existingTabs.includes(tab));

  if (missingTabs.length > 0) {
    await sheetsFetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: { properties: { title } },
          })),
        }),
      }
    );
  }

  return {
    title: meta.properties?.title || 'Google Sheet',
    tabs: Array.from(new Set([...existingTabs, ...missingTabs])),
  };
}

function safeCell(value: unknown): string {
  if (value === undefined || value === null) return '';
  return String(value);
}

export async function pushAllToGoogleSheets(
  token: string,
  spreadsheetId: string,
  payload: {
    config: SiteConfig;
    accounts: UserAccount[];
    ops: AdminOpsData;
  }
): Promise<void> {
  await inspectAndEnsureTabs(token, spreadsheetId);

  // Clear existing data in all managed tabs before writing fresh snapshot
  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: REQUIRED_TABS.map((t) => `${t}!A1:Z5000`),
      }),
    }
  );

  const productRows = payload.config.products.map((p) => [
    p.id,
    p.title,
    p.category,
    p.store,
    String(p.priceMxn),
    String(p.slotsAvailable),
    p.status,
    p.imageUrl && !p.imageUrl.startsWith('data:') ? p.imageUrl : '',
    p.description,
    p.deadline || '',
    p.externalUrl || '',
    p.publishedAt,
  ]);

  const shipmentRows = payload.ops.shipments.map((s) => [
    s.id,
    s.code,
    s.clientName,
    s.masterlistId,
    s.destination,
    s.carrier,
    String(s.weightKg),
    s.trackingCode,
    s.status,
    s.quoteMxn !== undefined ? String(s.quoteMxn) : '',
    s.notes || '',
    s.createdAt,
  ]);

  const lockerRows = payload.ops.lockers.map((l) => [
    l.id,
    l.clientName,
    l.masterlistId,
    l.itemTitle,
    l.store,
    String(l.weightKg),
    String(l.storageDays),
    l.status,
    l.arrivedAt,
  ]);

  const quoteRows = payload.ops.quotes.map((q) => [
    q.id,
    q.code,
    q.clientName,
    q.masterlistId,
    q.productTitle,
    q.store,
    q.productUrl || '',
    String(q.amountMxn),
    q.status,
    q.createdAt,
  ]);

  const clientRows = payload.accounts.map((a) => [
    a.id,
    a.masterlistId,
    a.fullName,
    a.email,
    a.whatsapp,
    a.socialHandle || '',
    String(a.saldoFavorMxn),
    a.termsAcceptedAt,
    a.createdAt,
  ]);

  const orderRows = payload.accounts.flatMap((a) =>
    a.orders.map((o) => [
      o.id,
      a.email,
      o.masterlistCode,
      o.productName,
      o.store,
      String(o.quantity),
      String(o.estimatedMxn),
      o.paymentMode,
      o.status,
      o.notes || '',
      o.createdAt,
    ])
  );

  const configRows = [
    ['brandName', payload.config.brandName],
    ['termsVersion', payload.config.termsVersion],
    ['termsHeadline', payload.config.termsHeadline],
    ['termsSubtitle', payload.config.termsSubtitle],
    ['catalogTitle', payload.config.catalogTitle],
    ['catalogSubtitle', payload.config.catalogSubtitle],
    ['graceDays', String(payload.config.emsSettings.graceDays)],
    ['dailyPenaltyMxn', String(payload.config.emsSettings.dailyPenaltyMxn)],
    ['stockThresholdDays', String(payload.config.emsSettings.stockThresholdDays)],
    ['primaryColor', payload.config.theme.primary],
    ['backgroundColor', payload.config.theme.background],
    ['surfaceColor', payload.config.theme.surface],
    ['proxyStores', payload.config.proxyStores.join('|')],
    ['updatedAt', new Date().toISOString()],
  ];

  // RAW avoids spreadsheet formula execution from user-supplied text
  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: [
          { range: 'Productos!A1', values: [TAB_HEADERS.Productos, ...productRows] },
          { range: 'Envios!A1', values: [TAB_HEADERS.Envios, ...shipmentRows] },
          { range: 'Casilleros!A1', values: [TAB_HEADERS.Casilleros, ...lockerRows] },
          { range: 'Cotizaciones!A1', values: [TAB_HEADERS.Cotizaciones, ...quoteRows] },
          { range: 'Clientes!A1', values: [TAB_HEADERS.Clientes, ...clientRows] },
          { range: 'Pedidos!A1', values: [TAB_HEADERS.Pedidos, ...orderRows] },
          { range: 'Config!A1', values: [TAB_HEADERS.Config, ...configRows] },
        ],
      }),
    }
  );
}

export async function pullFromGoogleSheets(
  token: string,
  spreadsheetId: string
): Promise<{
  products: ProductItem[];
  shipments: ShipmentItem[];
  lockers: LockerItem[];
  quotes: QuoteItem[];
  configPatch: Partial<SiteConfig>;
}> {
  await inspectAndEnsureTabs(token, spreadsheetId);

  const query = REQUIRED_TABS.map((t) => `ranges=${encodeURIComponent(`${t}!A2:Z5000`)}`).join('&');
  const res = (await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchGet?${query}`,
    token
  )) as { valueRanges?: { range?: string; values?: string[][] }[] };

  const getRows = (tabName: TabName): string[][] => {
    const match = (res.valueRanges || []).find((vr) =>
      (vr.range || '').startsWith(`${tabName}!`) || (vr.range || '').startsWith(`'${tabName}'!`)
    );
    return match?.values || [];
  };

  const products: ProductItem[] = getRows('Productos')
    .filter((r) => r[1])
    .map((r, i) => ({
      id: safeCell(r[0]) || `prod_sheet_${i}`,
      title: safeCell(r[1]),
      category: safeCell(r[2]) || 'General',
      store: safeCell(r[3]) || 'Weverse Shop',
      priceMxn: Math.max(0, Number.parseFloat(r[4] || '0') || 0),
      slotsAvailable: Math.max(0, Number.parseInt(r[5] || '0', 10) || 0),
      status: (['disponible', 'preorden', 'agotado', 'borrador'].includes(r[6])
        ? r[6]
        : 'disponible') as ProductStatus,
      imageUrl: safeCell(r[7]) || undefined,
      description: safeCell(r[8]),
      deadline: safeCell(r[9]) || undefined,
      externalUrl: safeCell(r[10]) || undefined,
      publishedAt: safeCell(r[11]) || new Date().toISOString(),
    }));

  const shipments: ShipmentItem[] = getRows('Envios')
    .filter((r) => r[1] || r[2])
    .map((r, i) => ({
      id: safeCell(r[0]) || `ship_sheet_${i}`,
      code: safeCell(r[1]) || `#ENV-SHEET-${i + 1}`,
      clientName: safeCell(r[2]),
      masterlistId: safeCell(r[3]),
      destination: safeCell(r[4]),
      carrier: safeCell(r[5]) || 'Paquetería privada',
      weightKg: Math.max(0.1, Number.parseFloat(r[6] || '1') || 1),
      trackingCode: safeCell(r[7]),
      status: (['por_cotizar', 'en_transito', 'etiqueta_lista', 'entregado'].includes(r[8])
        ? r[8]
        : 'por_cotizar') as ShipmentStatus,
      quoteMxn: r[9] ? Math.max(0, Number.parseFloat(r[9]) || 0) : undefined,
      notes: safeCell(r[10]) || undefined,
      createdAt: safeCell(r[11]) || new Date().toISOString(),
    }));

  const lockers: LockerItem[] = getRows('Casilleros')
    .filter((r) => r[1] || r[3])
    .map((r, i) => ({
      id: safeCell(r[0]) || `loc_sheet_${i}`,
      clientName: safeCell(r[1]),
      masterlistId: safeCell(r[2]),
      itemTitle: safeCell(r[3]),
      store: safeCell(r[4]) || 'Weverse Shop',
      weightKg: Math.max(0.05, Number.parseFloat(r[5] || '0.5') || 0.5),
      storageDays: Math.max(0, Number.parseInt(r[6] || '0', 10) || 0),
      status: (['en_bodega', 'por_consolidar', 'despachado'].includes(r[7])
        ? r[7]
        : 'en_bodega') as LockerStatus,
      arrivedAt: safeCell(r[8]) || new Date().toISOString(),
    }));

  const quotes: QuoteItem[] = getRows('Cotizaciones')
    .filter((r) => r[2] || r[4])
    .map((r, i) => ({
      id: safeCell(r[0]) || `cot_sheet_${i}`,
      code: safeCell(r[1]) || `#COT-${i + 1}`,
      clientName: safeCell(r[2]),
      masterlistId: safeCell(r[3]),
      productTitle: safeCell(r[4]),
      store: safeCell(r[5]) || 'Mercari Japón',
      productUrl: safeCell(r[6]) || undefined,
      amountMxn: Math.max(0, Number.parseFloat(r[7] || '0') || 0),
      status: (['pendiente', 'enviada', 'aceptada', 'rechazada'].includes(r[8])
        ? r[8]
        : 'pendiente') as QuoteStatus,
      createdAt: safeCell(r[9]) || new Date().toISOString(),
    }));

  const configMap = new Map<string, string>();
  for (const row of getRows('Config')) {
    if (row[0]) configMap.set(row[0], row[1] || '');
  }

  const configPatch: Partial<SiteConfig> = {};
  if (configMap.get('brandName')) configPatch.brandName = configMap.get('brandName');
  if (configMap.get('termsVersion')) configPatch.termsVersion = configMap.get('termsVersion');
  if (configMap.get('termsHeadline')) configPatch.termsHeadline = configMap.get('termsHeadline');
  if (configMap.get('termsSubtitle')) configPatch.termsSubtitle = configMap.get('termsSubtitle');
  if (configMap.get('catalogTitle')) configPatch.catalogTitle = configMap.get('catalogTitle');
  if (configMap.get('catalogSubtitle')) configPatch.catalogSubtitle = configMap.get('catalogSubtitle');
  if (configMap.get('proxyStores')) {
    configPatch.proxyStores = (configMap.get('proxyStores') || '')
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  return { products, shipments, lockers, quotes, configPatch };
}

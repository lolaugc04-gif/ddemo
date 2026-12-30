/**
 * DOMODACHI SHOP — Google Apps Script Web App
 *
 * Instrucciones:
 * 1. Abre tu proyecto en Google Apps Script:
 *    https://script.google.com/u/3/home/projects/1i5S9vo7U55Icc9USV4rURt7mu1vIRCRVUSN_Lu4vYTorSmlJTJlg2r4D/edit
 * 2. Pega este código en Código.gs (reemplazando el contenido si está vacío).
 * 3. (Opcional recomendado) Configura las Propiedades del script:
 *    Engranaje "Configuración del proyecto" → "Propiedades de la secuencia de comandos":
 *      - SPREADSHEET_ID: ID de tu hoja de Google Sheets (si el script NO está vinculado a una hoja).
 *      - SECRET_TOKEN: una clave secreta larga (ej. 24+ caracteres) para proteger tu hoja.
 * 4. Haz clic en "Implementar" → "Nueva implementación":
 *    - Tipo: Aplicación web
 *    - Ejecutar como: Yo
 *    - Quién tiene acceso: Cualquier persona
 * 5. Copia la URL que termina en /exec (https://script.google.com/macros/s/.../exec)
 *    y pégala en el panel de DOMODACHI SHOP → Configuración → Integraciones
 *    (o en Netlify como GOOGLE_APPS_SCRIPT_URL).
 */

var TAB_HEADERS = {
  Productos: [
    'id', 'title', 'category', 'store', 'priceMxn', 'slotsAvailable',
    'status', 'imageUrl', 'description', 'deadline', 'externalUrl', 'publishedAt'
  ],
  Envios: [
    'id', 'code', 'clientName', 'masterlistId', 'destination', 'carrier',
    'weightKg', 'trackingCode', 'status', 'quoteMxn', 'notes',
    'shippingPhone', 'shippingReferences', 'deliveryType', 'transitLine', 'createdAt'
  ],
  Casilleros: [
    'id', 'clientName', 'masterlistId', 'itemTitle', 'store',
    'weightKg', 'storageDays', 'status', 'arrivedAt'
  ],
  Cotizaciones: [
    'id', 'code', 'clientName', 'masterlistId', 'productTitle',
    'store', 'productUrl', 'amountMxn', 'status', 'createdAt'
  ],
  Clientes: [
    'id', 'masterlistId', 'fullName', 'email', 'whatsapp',
    'socialHandle', 'saldoFavorMxn', 'termsAcceptedAt', 'createdAt'
  ],
  Pedidos: [
    'id', 'clientEmail', 'masterlistCode', 'productName', 'store',
    'quantity', 'estimatedMxn', 'paymentMode', 'status', 'notes', 'createdAt'
  ],
  Config: ['key', 'value']
};

var TAB_NAMES = Object.keys(TAB_HEADERS);

function getSpreadsheet_() {
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;

  var props = PropertiesService.getScriptProperties();
  var sheetId = props.getProperty('SPREADSHEET_ID');
  if (sheetId && sheetId.trim()) {
    return SpreadsheetApp.openById(sheetId.trim());
  }

  // Si no hay hoja vinculada ni SPREADSHEET_ID, crea una nueva y guarda su ID
  var created = SpreadsheetApp.create('DOMODACHI SHOP — Base de Datos');
  props.setProperty('SPREADSHEET_ID', created.getId());
  return created;
}

function checkSecret_(providedToken) {
  var expected = PropertiesService.getScriptProperties().getProperty('SECRET_TOKEN');
  if (!expected || !expected.trim()) return true; // sin token configurado
  return String(providedToken || '').trim() === expected.trim();
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function ensureTabs_(ss) {
  TAB_NAMES.forEach(function (name) {
    var sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(TAB_HEADERS[name]);
    }
  });
}

function writeTable_(ss, tabName, rows) {
  var headers = TAB_HEADERS[tabName];
  var sheet = ss.getSheetByName(tabName) || ss.insertSheet(tabName);
  sheet.clearContents();
  var values = [headers].concat(rows);
  sheet.getRange(1, 1, values.length, headers.length).setValues(values);
}

function readTable_(ss, tabName) {
  var sheet = ss.getSheetByName(tabName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var data = sheet.getDataRange().getValues();
  var headers = data[0].map(String);
  var out = [];
  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    var empty = row.every(function (c) { return c === '' || c === null || c === undefined; });
    if (empty) continue;
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      obj[headers[j]] = row[j];
    }
    out.push(obj);
  }
  return out;
}

function safe_(v) {
  if (v === undefined || v === null) return '';
  return v;
}

function pushSnapshot_(ss, payload) {
  ensureTabs_(ss);
  var config = payload.config || {};
  var ops = payload.ops || {};
  var accounts = Array.isArray(payload.accounts) ? payload.accounts : [];

  var products = Array.isArray(config.products) ? config.products : [];
  writeTable_(ss, 'Productos', products.map(function (p) {
    return [
      safe_(p.id), safe_(p.title), safe_(p.category), safe_(p.store),
      Number(p.priceMxn || 0), Number(p.slotsAvailable || 0), safe_(p.status || 'disponible'),
      safe_(p.imageUrl), safe_(p.description), safe_(p.deadline),
      safe_(p.externalUrl), safe_(p.publishedAt)
    ];
  }));

  var shipments = Array.isArray(ops.shipments) ? ops.shipments : [];
  writeTable_(ss, 'Envios', shipments.map(function (s) {
    return [
      safe_(s.id), safe_(s.code), safe_(s.clientName), safe_(s.masterlistId),
      safe_(s.destination), safe_(s.carrier), Number(s.weightKg || 0),
      safe_(s.trackingCode), safe_(s.status), safe_(s.quoteMxn),
      safe_(s.notes), safe_(s.shippingPhone), safe_(s.shippingReferences),
      safe_(s.deliveryType), safe_(s.transitLine), safe_(s.createdAt)
    ];
  }));

  var lockers = Array.isArray(ops.lockers) ? ops.lockers : [];
  writeTable_(ss, 'Casilleros', lockers.map(function (l) {
    return [
      safe_(l.id), safe_(l.clientName), safe_(l.masterlistId), safe_(l.itemTitle),
      safe_(l.store), Number(l.weightKg || 0), Number(l.storageDays || 0),
      safe_(l.status), safe_(l.arrivedAt)
    ];
  }));

  var quotes = Array.isArray(ops.quotes) ? ops.quotes : [];
  writeTable_(ss, 'Cotizaciones', quotes.map(function (q) {
    return [
      safe_(q.id), safe_(q.code), safe_(q.clientName), safe_(q.masterlistId),
      safe_(q.productTitle), safe_(q.store), safe_(q.productUrl),
      Number(q.amountMxn || 0), safe_(q.status), safe_(q.createdAt)
    ];
  }));

  writeTable_(ss, 'Clientes', accounts.map(function (a) {
    return [
      safe_(a.id), safe_(a.masterlistId), safe_(a.fullName), safe_(a.email),
      safe_(a.whatsapp), safe_(a.socialHandle), Number(a.saldoFavorMxn || 0),
      safe_(a.termsAcceptedAt), safe_(a.createdAt)
    ];
  }));

  var orderRows = [];
  accounts.forEach(function (a) {
    var orders = Array.isArray(a.orders) ? a.orders : [];
    orders.forEach(function (o) {
      orderRows.push([
        safe_(o.id), safe_(a.email), safe_(o.masterlistCode), safe_(o.productName),
        safe_(o.store), Number(o.quantity || 1), Number(o.estimatedMxn || 0),
        safe_(o.paymentMode), safe_(o.status), safe_(o.notes), safe_(o.createdAt)
      ]);
    });
  });
  writeTable_(ss, 'Pedidos', orderRows);

  var configRows = [
    ['brandName', safe_(config.brandName)],
    ['brandLogoUrl', safe_(config.brandLogoUrl)],
    ['termsVersion', safe_(config.termsVersion)],
    ['theme', JSON.stringify(config.theme || {})],
    ['emsSettings', JSON.stringify(config.emsSettings || {})],
    ['proxyStores', JSON.stringify(config.proxyStores || [])],
    ['updatedAt', new Date().toISOString()]
  ];
  writeTable_(ss, 'Config', configRows);
}

function pullSnapshot_(ss) {
  ensureTabs_(ss);
  var products = readTable_(ss, 'Productos').map(function (p) {
    return {
      id: String(p.id || ''),
      title: String(p.title || ''),
      category: String(p.category || 'General'),
      store: String(p.store || 'Weverse Shop'),
      priceMxn: Number(p.priceMxn || 0),
      slotsAvailable: Number(p.slotsAvailable || 0),
      status: String(p.status || 'disponible'),
      imageUrl: String(p.imageUrl || ''),
      description: String(p.description || ''),
      deadline: String(p.deadline || ''),
      externalUrl: String(p.externalUrl || ''),
      publishedAt: String(p.publishedAt || new Date().toISOString())
    };
  });

  var shipments = readTable_(ss, 'Envios').map(function (s) {
    return {
      id: String(s.id || ''),
      code: String(s.code || ''),
      clientName: String(s.clientName || ''),
      masterlistId: String(s.masterlistId || ''),
      destination: String(s.destination || ''),
      carrier: String(s.carrier || ''),
      weightKg: Number(s.weightKg || 0),
      trackingCode: String(s.trackingCode || ''),
      status: String(s.status || 'por_cotizar'),
      quoteMxn: s.quoteMxn === '' ? undefined : Number(s.quoteMxn),
      notes: String(s.notes || ''),
      shippingPhone: String(s.shippingPhone || ''),
      shippingReferences: String(s.shippingReferences || ''),
      deliveryType: String(s.deliveryType || ''),
      transitLine: String(s.transitLine || ''),
      createdAt: String(s.createdAt || new Date().toISOString())
    };
  });

  var lockers = readTable_(ss, 'Casilleros').map(function (l) {
    return {
      id: String(l.id || ''),
      clientName: String(l.clientName || ''),
      masterlistId: String(l.masterlistId || ''),
      itemTitle: String(l.itemTitle || ''),
      store: String(l.store || ''),
      weightKg: Number(l.weightKg || 0),
      storageDays: Number(l.storageDays || 0),
      status: String(l.status || 'en_bodega'),
      arrivedAt: String(l.arrivedAt || new Date().toISOString())
    };
  });

  var quotes = readTable_(ss, 'Cotizaciones').map(function (q) {
    return {
      id: String(q.id || ''),
      code: String(q.code || ''),
      clientName: String(q.clientName || ''),
      masterlistId: String(q.masterlistId || ''),
      productTitle: String(q.productTitle || ''),
      store: String(q.store || ''),
      productUrl: String(q.productUrl || ''),
      amountMxn: Number(q.amountMxn || 0),
      status: String(q.status || 'pendiente'),
      createdAt: String(q.createdAt || new Date().toISOString())
    };
  });

  var cfgRows = readTable_(ss, 'Config');
  var cfgPatch = {};
  cfgRows.forEach(function (r) {
    var k = String(r.key || '');
    var v = String(r.value || '');
    if (k === 'brandName' || k === 'brandLogoUrl' || k === 'termsVersion') {
      if (v) cfgPatch[k] = v;
    } else if (k === 'theme' || k === 'emsSettings' || k === 'proxyStores') {
      try { cfgPatch[k] = JSON.parse(v); } catch (e) {}
    }
  });

  return {
    products: products,
    shipments: shipments,
    lockers: lockers,
    quotes: quotes,
    configPatch: cfgPatch,
    spreadsheetUrl: ss.getUrl(),
    spreadsheetTitle: ss.getName()
  };
}

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    if (String(params.role || '').toLowerCase() === 'guest' || String(params.role || '').toLowerCase() === 'demo_readonly') {
      return jsonOut_({ ok: false, status: 403, error: 'Modo invitado (solo lectura): acceso denegado.' });
    }
    if (!checkSecret_(params.token)) {
      return jsonOut_({ ok: false, error: 'Token inválido.' });
    }
    var ss = getSpreadsheet_();
    ensureTabs_(ss);
    if (params.action === 'pull') {
      return jsonOut_({ ok: true, data: pullSnapshot_(ss) });
    }
    return jsonOut_({
      ok: true,
      service: 'DOMODACHI SHOP Apps Script',
      spreadsheetTitle: ss.getName(),
      spreadsheetUrl: ss.getUrl(),
      tabs: TAB_NAMES
    });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var reqRole = String(body.role || '').toLowerCase();
    if (reqRole === 'guest' || reqRole === 'demo_readonly') {
      return jsonOut_({ ok: false, status: 403, error: 'Modo invitado (solo lectura): operación de escritura bloqueada.' });
    }
    if (!checkSecret_(body.token)) {
      return jsonOut_({ ok: false, error: 'Token inválido.' });
    }
    var ss = getSpreadsheet_();
    var action = String(body.action || 'ping');

    if (action === 'ping') {
      ensureTabs_(ss);
      return jsonOut_({
        ok: true,
        spreadsheetTitle: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        tabs: TAB_NAMES
      });
    }

    if (action === 'push') {
      pushSnapshot_(ss, body.data || {});
      return jsonOut_({
        ok: true,
        spreadsheetTitle: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        syncedAt: new Date().toISOString()
      });
    }

    if (action === 'pull') {
      return jsonOut_({ ok: true, data: pullSnapshot_(ss) });
    }

    return jsonOut_({ ok: false, error: 'Acción no reconocida: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  }
}

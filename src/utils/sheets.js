// Google Sheets API integration
// Uses Google Sheets API v4 with OAuth2 implicit flow

const SCOPES = 'https://www.googleapis.com/auth/spreadsheets email';

let tokenClient = null;
let accessToken = null;

export const initGoogleAuth = (clientId) => {
  return new Promise((resolve) => {
    if (!window.google) { resolve(false); return; }
    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPES,
      callback: (resp) => {
        if (!resp.error) accessToken = resp.access_token;
      },
    });
    resolve(true);
  });
};

export const requestToken = (forcePrompt = false) => {
  return new Promise((resolve, reject) => {
    if (!tokenClient) {
      reject(new Error('Not initialized'));
      return;
    }
    const handleResponse = (resp, isRetry = false) => {
      if (resp.error) {
        if (!isRetry && !forcePrompt && (resp.error === 'interaction_required' || resp.error === 'access_denied' || resp.error === 'immediate_failed')) {
          tokenClient.callback = (resp2) => handleResponse(resp2, true);
          tokenClient.requestAccessToken({ prompt: 'select_account' });
          return;
        }
        reject(resp);
        return;
      }
      accessToken = resp.access_token;
      resolve(resp.access_token);
    };
    tokenClient.callback = (resp) => handleResponse(resp);
    tokenClient.requestAccessToken({ prompt: forcePrompt ? 'select_account' : '' });
  });
};

// Verify signed-in account email via Google tokeninfo API
export const verifyAllowedEmail = async (allowedEmails) => {
  if (!accessToken || allowedEmails.length === 0) return;
  const res = await fetch(`https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${accessToken}`);
  const data = await res.json();
  console.log('[verifyEmail] tokeninfo response:', data);
  if (data.error) throw new Error('Could not verify account');
  const email = data.email || '';
  console.log('[verifyEmail] signed-in email:', email, '| allowed:', allowedEmails);
  if (!allowedEmails.map(e => e.toLowerCase()).includes(email.toLowerCase())) {
    accessToken = null;
    throw new Error(`Access denied. This app is private.\nSigned in as: ${email}`);
  }
  console.log('[verifyEmail] ALLOWED ✓');
};

export const getAccessToken = () => accessToken;
export const getTokenClient = () => tokenClient;

// Called by AppContext when a 401 is detected so UI can reflect disconnected state
let onTokenExpired = null;
export const setTokenExpiredCallback = (cb) => { onTokenExpired = cb; };

const sheetsRequest = async (method, url, body) => {
  if (!accessToken) return null;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) {
    accessToken = null;
    if (onTokenExpired) onTokenExpired();
  }
  const json = await res.json();
  if (!res.ok) throw json;
  return json;
};

const getSheetsList = async (sheetId) => {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}?fields=sheets.properties.title`;
  return sheetsRequest('GET', url, null);
};

const addSheet = async (sheetId, title) => {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}:batchUpdate`;
  return sheetsRequest('POST', url, {
    requests: [{ addSheet: { properties: { title } } }],
  });
};

const putValues = async (sheetId, range, values) => {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`;
  return sheetsRequest('PUT', url, { values });
};

export const appendToSheet = async (sheetId, range, values) => {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
  return sheetsRequest('POST', url, { values });
};

const readRange = async (sheetId, range) => {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(range)}`;
  return sheetsRequest('GET', url, null);
};

// Creates missing tabs with correct headers on first connect
export const setupSheets = async (sheetId) => {
  const data = await getSheetsList(sheetId);
  const existing = data.sheets.map(s => s.properties.title);

  const required = [
    {
      name: 'sales_log',
      headers: ['Date', 'Time', 'Item Name', 'Qty Sold', 'Unit Price', 'Total Amount', 'Payment Type', 'Timestamp', 'Transaction ID'],
    },
    {
      name: 'daily_stock',
      headers: ['Date', 'Item Name', 'Qty Added', 'Box Number', 'Running Total', 'Timestamp'],
    },
    {
      name: 'inventory',
      headers: ['Item ID', 'Item Name', 'Quantity', 'Last Updated'],
    },
  ];

  for (const sheet of required) {
    if (!existing.includes(sheet.name)) {
      await addSheet(sheetId, sheet.name);
      await putValues(sheetId, sheet.name + '!A1', [sheet.headers]);
    }
  }
};

// Read inventory from the inventory tab — returns { itemId: qty } map
export const readInventoryFromSheet = async (sheetId) => {
  try {
    const data = await readRange(sheetId, 'inventory!A2:D');
    if (!data || !data.values || data.values.length === 0) return null;
    const inventory = {};
    data.values.forEach(row => {
      const id = parseInt(row[0]);
      const qty = parseInt(row[2]) || 0;
      if (id) inventory[id] = qty;
    });
    return inventory;
  } catch {
    return null;
  }
};

// Write full inventory snapshot to inventory tab (overwrites)
export const writeInventoryToSheet = async (sheetId, inventory, masterItems) => {
  const rows = masterItems.map(item => [
    item.id,
    item.name,
    inventory[item.id] || 0,
    new Date().toLocaleString('en-IN'),
  ]);
  // Clear existing data then rewrite
  const clearUrl = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent('inventory!A2:D')}:clear`;
  await sheetsRequest('POST', clearUrl, {});
  await putValues(sheetId, 'inventory!A2', rows);
};

// Normalise whatever date format Sheets returns back to YYYY-MM-DD
const normaliseDate = (raw) => {
  if (!raw) return '';
  // Already ISO format
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  // DD/MM/YYYY (Sheets auto-format for Indian locale)
  const dmy = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  // MM/DD/YYYY (US locale fallback)
  const mdy = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (mdy) return `${mdy[3]}-${mdy[1].padStart(2, '0')}-${mdy[2].padStart(2, '0')}`;
  // Try native Date parse as last resort
  const d = new Date(raw);
  if (!isNaN(d)) return d.toISOString().slice(0, 10);
  return raw;
};

// Read all sales for a specific date from sales_log tab
export const readSalesByDate = async (sheetId, date) => {
  try {
    const data = await readRange(sheetId, 'sales_log!A2:I');
    if (!data || !data.values) return [];
    return data.values
      .filter(row => normaliseDate(row[0]) === date)
      .map(row => ({
        date: normaliseDate(row[0]),
        time: row[1] || '',
        itemName: row[2] || '',
        qty: parseInt(row[3]) || 0,
        price: parseFloat(row[4]) || 0,
        total: parseFloat(row[5]) || 0,
        paymentMethod: row[6] || '',
        txId: row[8] || '',   // column I — empty for old rows written before this change
      }));
  } catch {
    return [];
  }
};

// Read today's stock log entries from daily_stock tab
export const readStockByDate = async (sheetId, date) => {
  try {
    const data = await readRange(sheetId, 'daily_stock!A2:F');
    if (!data || !data.values) return [];
    return data.values
      .filter(row => row[0] === date)
      .map((row, i) => ({
        id: Date.now() + i,
        date: row[0] || '',
        time: '',
        itemName: row[1] || '',
        qty: parseInt(row[2]) || 0,
        boxNumber: row[3] || '',
        runningTotal: parseInt(row[4]) || 0,
        timestamp: row[5] || '',
      }));
  } catch {
    return [];
  }
};

export const syncSaleToSheets = async (sheetId, sale) => {
  // transaction_id groups all items from one sale — use existing id or generate one
  const txId = sale.id ? String(sale.id) : `${sale.date}_${sale.time}_${Math.random().toString(36).slice(2, 8)}`;
  const rows = sale.items.map(item => [
    sale.date,
    sale.time,
    item.name,
    item.qty,
    item.price,
    item.qty * item.price,
    sale.paymentMethod,
    new Date().toISOString(),
    txId,
  ]);
  return appendToSheet(sheetId, 'sales_log!A:I', rows);
};

export const syncStockToSheets = async (sheetId, stockEntry) => {
  const row = [[
    stockEntry.date,
    stockEntry.itemName,
    stockEntry.qty,
    stockEntry.boxNumber || '',
    stockEntry.runningTotal,
    new Date().toISOString(),
  ]];
  return appendToSheet(sheetId, 'daily_stock!A:F', row);
};

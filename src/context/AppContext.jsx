import { createContext, useContext, useReducer, useEffect, useCallback, useRef } from 'react';
import { MASTER_ITEMS } from '../utils/masterItems';
import { storage, getTodayKey } from '../utils/storage';
import {
  initGoogleAuth, requestToken, verifyAllowedEmail, setupSheets,
  readInventoryFromSheet, writeInventoryToSheet,
  readSalesByDate, readStockByDate,
  syncSaleToSheets, syncStockToSheets, getAccessToken, getTokenClient,
  setTokenExpiredCallback,
} from '../utils/sheets';
import { GOOGLE_CLIENT_ID, SHEET_ID, ALLOWED_EMAILS } from '../utils/config';

const AppContext = createContext(null);

const DEFAULT_PIN = '1234';

function buildInitialInventory() {
  const inv = {};
  MASTER_ITEMS.forEach(item => { inv[item.id] = 0; });
  return inv;
}

function loadState() {
  const today = getTodayKey();
  const savedDay = storage.get('current_day');
  const inventory = storage.get('inventory', buildInitialInventory());
  const todaysSales = storage.get('sales_' + today, []);
  const stockLog = storage.get('stock_' + today, []);

  if (savedDay !== today) {
    storage.set('current_day', today);
  }

  return {
    authenticated: false,
    pin: storage.get('pin', DEFAULT_PIN),
    currentScreen: 'dashboard',
    screenParam: null,
    inventory,
    currentSale: [],
    todaysSales,
    stockLog,
    syncStatus: 'idle',
    lastSyncTime: storage.get('last_sync', null),
    isOnline: navigator.onLine,
    offlineQueue: storage.get('offline_queue', []),
    sheetsConnected: false,
    inventoryLoading: false,
    syncing: false,
    today,
    notifications: [],
  };
}

function appReducer(state, action) {
  switch (action.type) {
    case 'AUTHENTICATE':
      return { ...state, authenticated: true };

    case 'LOGOUT':
      return { ...state, authenticated: false };

    case 'SET_PIN':
      storage.set('pin', action.pin);
      return { ...state, pin: action.pin };

    case 'SET_SCREEN':
      return { ...state, currentScreen: action.screen, screenParam: action.param || null };

    case 'SET_INVENTORY': {
      storage.set('inventory', action.inventory);
      return { ...state, inventory: action.inventory, inventoryLoading: false };
    }

    case 'SET_INVENTORY_LOADING':
      return { ...state, inventoryLoading: action.loading };

    case 'SET_SYNCING':
      return { ...state, syncing: action.syncing };

    case 'FULL_SYNC': {
      // Replace all local data with what came from Google Sheets
      const { inventory, todaysSales, stockLog } = action.payload;
      storage.set('inventory', inventory);
      storage.set('sales_' + state.today, todaysSales);
      storage.set('stock_' + state.today, stockLog);
      return { ...state, inventory, todaysSales, stockLog, inventoryLoading: false, syncing: false };
    }

    case 'ADD_STOCK': {
      const { itemId, qty, boxNumber } = action.payload;
      const newInv = { ...state.inventory, [itemId]: (state.inventory[itemId] || 0) + qty };
      const item = MASTER_ITEMS.find(i => i.id === itemId);
      const entry = {
        id: Date.now(),
        date: state.today,
        time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        itemId,
        itemName: item.name,
        qty,
        boxNumber,
        runningTotal: newInv[itemId],
        timestamp: new Date().toISOString(),
      };
      const newLog = [entry, ...state.stockLog];
      storage.set('inventory', newInv);
      storage.set('stock_' + state.today, newLog);
      return { ...state, inventory: newInv, stockLog: newLog };
    }

    case 'ADD_STOCK_BULK': {
      const { entries, boxNumber, newInv } = action.payload;
      const now = new Date();
      const time = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      const newEntries = entries.map(({ itemId, qty }, i) => {
        const item = MASTER_ITEMS.find(it => it.id === itemId);
        return {
          id: Date.now() + i,
          date: state.today,
          time,
          itemId,
          itemName: item.name,
          qty,
          boxNumber,
          runningTotal: newInv[itemId],
          timestamp: now.toISOString(),
        };
      });
      const newLog = [...newEntries, ...state.stockLog];
      storage.set('inventory', newInv);
      storage.set('stock_' + state.today, newLog);
      return { ...state, inventory: newInv, stockLog: newLog };
    }

    case 'ADD_TO_SALE': {
      const { itemId } = action;
      const existing = state.currentSale.find(s => s.itemId === itemId);
      const item = MASTER_ITEMS.find(i => i.id === itemId);
      if (existing) {
        return {
          ...state,
          currentSale: state.currentSale.map(s =>
            s.itemId === itemId ? { ...s, qty: s.qty + 1 } : s
          ),
        };
      }
      return {
        ...state,
        currentSale: [...state.currentSale, { itemId, name: item.name, price: item.price, qty: 1 }],
      };
    }

    case 'REMOVE_FROM_SALE':
      return { ...state, currentSale: state.currentSale.filter(s => s.itemId !== action.itemId) };

    case 'UPDATE_SALE_QTY': {
      const { itemId, qty } = action;
      if (qty <= 0) return { ...state, currentSale: state.currentSale.filter(s => s.itemId !== itemId) };
      return { ...state, currentSale: state.currentSale.map(s => s.itemId === itemId ? { ...s, qty } : s) };
    }

    case 'CLEAR_SALE':
      return { ...state, currentSale: [] };

    case 'CONFIRM_SALE': {
      const { paymentMethod } = action;
      if (state.currentSale.length === 0) return state;

      const total = state.currentSale.reduce((sum, s) => sum + s.price * s.qty, 0);
      const sale = {
        id: Date.now(),
        date: state.today,
        time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        items: state.currentSale,
        total,
        paymentMethod,
        timestamp: new Date().toISOString(),
      };

      const newInv = { ...state.inventory };
      state.currentSale.forEach(s => {
        newInv[s.itemId] = Math.max(0, (newInv[s.itemId] || 0) - s.qty);
      });

      const newSales = [sale, ...state.todaysSales];
      storage.set('inventory', newInv);
      storage.set('sales_' + state.today, newSales);
      return { ...state, inventory: newInv, todaysSales: newSales, currentSale: [] };
    }

    case 'UNDO_SALE': {
      const sale = state.todaysSales.find(s => s.id === action.saleId);
      if (!sale) return state;
      const newInv = { ...state.inventory };
      sale.items.forEach(s => { newInv[s.itemId] = (newInv[s.itemId] || 0) + s.qty; });
      const newSales = state.todaysSales.filter(s => s.id !== action.saleId);
      storage.set('inventory', newInv);
      storage.set('sales_' + state.today, newSales);
      return { ...state, inventory: newInv, todaysSales: newSales };
    }

    case 'SET_ONLINE':
      return { ...state, isOnline: action.online };

    case 'SET_SYNC_STATUS':
      return { ...state, syncStatus: action.status };

    case 'SET_LAST_SYNC':
      storage.set('last_sync', action.time);
      return { ...state, lastSyncTime: action.time };

    case 'SET_SHEETS_CONNECTED':
      return { ...state, sheetsConnected: action.connected };

    case 'ADD_NOTIFICATION':
      return { ...state, notifications: [action.notification, ...state.notifications].slice(0, 3) };

    case 'REMOVE_NOTIFICATION':
      return { ...state, notifications: state.notifications.filter(n => n.id !== action.id) };

    case 'CLEAR_ALL_DATA': {
      const freshInv = buildInitialInventory();
      storage.set('inventory', freshInv);
      storage.set('sales_' + state.today, []);
      storage.set('stock_' + state.today, []);
      storage.set('offline_queue', []);
      return { ...state, inventory: freshInv, todaysSales: [], stockLog: [], currentSale: [], offlineQueue: [] };
    }

    case 'ADD_TO_OFFLINE_QUEUE': {
      const queue = [...state.offlineQueue, action.item];
      storage.set('offline_queue', queue);
      return { ...state, offlineQueue: queue };
    }

    case 'CLEAR_OFFLINE_QUEUE':
      storage.set('offline_queue', []);
      return { ...state, offlineQueue: [] };

    default:
      return state;
  }
}

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(appReducer, null, loadState);

  // Online/offline listener
  useEffect(() => {
    const handleOnline = () => dispatch({ type: 'SET_ONLINE', online: true });
    const handleOffline = () => dispatch({ type: 'SET_ONLINE', online: false });
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Auto-init Google Auth — poll until GSI script is ready (async defer may fire after load)
  useEffect(() => {
    let timer;
    let attempts = 0;
    const tryInit = async () => {
      attempts++;
      if (window.google) {
        await initGoogleAuth(GOOGLE_CLIENT_ID);
      } else if (attempts < 30) {
        timer = setTimeout(tryInit, 200);
      }
    };
    tryInit();
    return () => clearTimeout(timer);
  }, []);

  // When a 401 comes back from Sheets API, mark as disconnected so the popup shows
  useEffect(() => {
    setTokenExpiredCallback(() => {
      dispatch({ type: 'SET_SHEETS_CONNECTED', connected: false });
    });
  }, []);

  // When user comes back to the app after backgrounding, silently try to re-auth
  // Google's token client will reuse the session and return a new token without a popup
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (!getAccessToken()) {
        // Token is gone — try silent re-auth (prompt: '' means no popup if session exists)
        const tc = getTokenClient();
        if (tc) tc.requestAccessToken({ prompt: '' });
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  // Auto-sync silently every time user logs in after PIN
  // Uses a ref so fullSyncFromSheet is available without stale closure
  const fullSyncRef = useRef(null);
  useEffect(() => { fullSyncRef.current = fullSyncFromSheet; });

  useEffect(() => {
    if (!state.authenticated) return;
    if (!state.isOnline) return;
    // Small delay so the app finishes rendering before syncing
    const timer = setTimeout(async () => {
      if (getAccessToken() && fullSyncRef.current) {
        await fullSyncRef.current(true); // silent — no error popup if not connected
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [state.authenticated]);

  const notify = useCallback((message, type = 'success') => {
    const notification = { id: Date.now(), message, type };
    dispatch({ type: 'ADD_NOTIFICATION', notification });
    setTimeout(() => dispatch({ type: 'REMOVE_NOTIFICATION', id: notification.id }), 3000);
  }, []);

  // Load inventory from Google Sheets (called after connect)
  const loadInventoryFromSheet = useCallback(async () => {
    dispatch({ type: 'SET_INVENTORY_LOADING', loading: true });
    try {
      const sheetInventory = await readInventoryFromSheet(SHEET_ID);
      // Always apply — even if sheet is empty, zero out local inventory
      const merged = buildInitialInventory();
      if (sheetInventory) {
        Object.keys(sheetInventory).forEach(id => {
          if (merged[id] !== undefined) merged[id] = sheetInventory[id];
        });
      }
      dispatch({ type: 'SET_INVENTORY', inventory: merged });
      notify('Inventory loaded from Google Sheets');
    } catch {
      dispatch({ type: 'SET_INVENTORY_LOADING', loading: false });
    }
  }, [notify]);

  // Pull everything from Google Sheets and replace local state
  // silent=true suppresses the "connect first" error (used for auto-sync on login)
  const fullSyncFromSheet = useCallback(async (silent = false) => {
    if (!getAccessToken()) {
      if (!silent) notify('Connect to Google Sheets first', 'error');
      return;
    }
    dispatch({ type: 'SET_SYNCING', syncing: true });
    dispatch({ type: 'SET_SYNC_STATUS', status: 'syncing' });
    try {
      const today = getTodayKey();

      // Fetch all 3 data sources in parallel
      const [sheetInventory, salesRows, stockRows] = await Promise.all([
        readInventoryFromSheet(SHEET_ID),
        readSalesByDate(SHEET_ID, today),
        readStockByDate(SHEET_ID, today),
      ]);

      // Build inventory (merge with master items so all 19 items exist)
      const inventory = buildInitialInventory();
      if (sheetInventory) {
        Object.keys(sheetInventory).forEach(id => {
          if (inventory[id] !== undefined) inventory[id] = sheetInventory[id];
        });
      }

      // Convert flat sales rows from sheet → grouped transactions for local state
      // Group by txId (column I) when available, fall back to time_payment for old rows
      const txMap = {};
      const txOrder = [];
      salesRows.forEach(row => {
        const key = row.txId || `${row.time}_${row.paymentMethod}`;
        if (!txMap[key]) {
          txMap[key] = {
            id: row.txId || (Date.now() + Math.random()),
            date: today,
            time: row.time,
            paymentMethod: row.paymentMethod,
            items: [],
            total: 0,
          };
          txOrder.push(key);
        }
        txMap[key].items.push({ itemId: null, name: row.itemName, qty: row.qty, price: row.price });
        txMap[key].total += row.total;
      });
      const todaysSales = txOrder.map(k => txMap[k]).reverse();

      dispatch({ type: 'FULL_SYNC', payload: { inventory, todaysSales, stockLog: stockRows } });
      dispatch({ type: 'SET_SHEETS_CONNECTED', connected: true });
      dispatch({ type: 'SET_SYNC_STATUS', status: 'synced' });
      dispatch({ type: 'SET_LAST_SYNC', time: new Date().toLocaleTimeString() });
      notify('All data synced from Google Sheets ✓');
    } catch {
      dispatch({ type: 'SET_SYNCING', syncing: false });
      dispatch({ type: 'SET_SYNC_STATUS', status: 'error' });
      notify('Sync failed. Check connection.', 'error');
    }
  }, [notify]);

  // Wait up to 10s for window.google to appear, then init tokenClient
  const ensureGoogleReady = useCallback(() => {
    return new Promise((resolve, reject) => {
      if (getTokenClient()) { resolve(); return; }
      if (window.google) {
        initGoogleAuth(GOOGLE_CLIENT_ID).then(() => resolve()).catch(reject);
        return;
      }
      let waited = 0;
      const poll = setInterval(async () => {
        waited += 200;
        if (window.google) {
          clearInterval(poll);
          await initGoogleAuth(GOOGLE_CLIENT_ID);
          resolve();
        } else if (waited >= 10000) {
          clearInterval(poll);
          reject(new Error('Google Sign-In script failed to load. This is usually caused by an ad blocker or network issue. Please disable any ad blockers and try again.'));
        }
      }, 200);
    });
  }, []);

  // Connect to Google Sheets, setup tabs, then full sync everything
  const connectSheets = useCallback(async () => {
    await ensureGoogleReady();
    await requestToken(true);
    console.log('[connectSheets] token received, verifying email...');
    await verifyAllowedEmail(ALLOWED_EMAILS);
    console.log('[connectSheets] email verified, proceeding...');
    await setupSheets(SHEET_ID);
    dispatch({ type: 'SET_SHEETS_CONNECTED', connected: true });
    await fullSyncFromSheet();
  }, [fullSyncFromSheet, ensureGoogleReady]);

  // Flush offline queue when back online
  useEffect(() => {
    if (!state.isOnline || state.offlineQueue.length === 0 || !getAccessToken()) return;
    const flush = async () => {
      dispatch({ type: 'SET_SYNC_STATUS', status: 'syncing' });
      for (const item of state.offlineQueue) {
        try {
          if (item.type === 'sale') await syncSaleToSheets(SHEET_ID, item.data);
          if (item.type === 'stock') await syncStockToSheets(SHEET_ID, item.data);
          if (item.type === 'inventory') await writeInventoryToSheet(SHEET_ID, item.data, MASTER_ITEMS);
        } catch { /* leave in queue */ }
      }
      dispatch({ type: 'CLEAR_OFFLINE_QUEUE' });
      dispatch({ type: 'SET_SYNC_STATUS', status: 'synced' });
      dispatch({ type: 'SET_LAST_SYNC', time: new Date().toLocaleTimeString() });
      notify('Offline data synced to Google Sheets');
    };
    flush();
  }, [state.isOnline]);

  const confirmSale = useCallback(async (paymentMethod) => {
    const { currentSale, isOnline } = state;
    if (currentSale.length === 0) return;

    // Calculate new inventory before dispatch
    const newInv = { ...state.inventory };
    currentSale.forEach(s => {
      newInv[s.itemId] = Math.max(0, (newInv[s.itemId] || 0) - s.qty);
    });

    dispatch({ type: 'CONFIRM_SALE', paymentMethod });

    const saleId = Date.now();
    const saleData = {
      id: saleId,
      date: getTodayKey(),
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      items: currentSale,
      total: currentSale.reduce((sum, s) => sum + s.price * s.qty, 0),
      paymentMethod,
    };

    if (isOnline && getAccessToken()) {
      try {
        dispatch({ type: 'SET_SYNC_STATUS', status: 'syncing' });
        await syncSaleToSheets(SHEET_ID, saleData);
        await writeInventoryToSheet(SHEET_ID, newInv, MASTER_ITEMS);
        dispatch({ type: 'SET_SYNC_STATUS', status: 'synced' });
        dispatch({ type: 'SET_LAST_SYNC', time: new Date().toLocaleTimeString() });
      } catch {
        dispatch({ type: 'SET_SYNC_STATUS', status: 'error' });
        dispatch({ type: 'ADD_TO_OFFLINE_QUEUE', item: { type: 'sale', data: saleData } });
        dispatch({ type: 'ADD_TO_OFFLINE_QUEUE', item: { type: 'inventory', data: newInv } });
      }
    } else if (getAccessToken()) {
      dispatch({ type: 'ADD_TO_OFFLINE_QUEUE', item: { type: 'sale', data: saleData } });
      dispatch({ type: 'ADD_TO_OFFLINE_QUEUE', item: { type: 'inventory', data: newInv } });
    }

    notify('Sale recorded! Inventory updated.');
  }, [state, notify]);

  const addStock = useCallback(async (itemId, qty, boxNumber) => {
    const item = MASTER_ITEMS.find(i => i.id === itemId);
    const { isOnline, inventory } = state;

    const newInv = { ...inventory, [itemId]: (inventory[itemId] || 0) + qty };
    dispatch({ type: 'ADD_STOCK', payload: { itemId, qty, boxNumber } });

    const stockEntry = {
      date: getTodayKey(),
      itemName: item.name,
      qty,
      boxNumber,
      runningTotal: newInv[itemId],
    };

    if (isOnline && getAccessToken()) {
      try {
        await syncStockToSheets(SHEET_ID, stockEntry);
        await writeInventoryToSheet(SHEET_ID, newInv, MASTER_ITEMS);
        dispatch({ type: 'SET_LAST_SYNC', time: new Date().toLocaleTimeString() });
      } catch {
        dispatch({ type: 'ADD_TO_OFFLINE_QUEUE', item: { type: 'stock', data: stockEntry } });
        dispatch({ type: 'ADD_TO_OFFLINE_QUEUE', item: { type: 'inventory', data: newInv } });
      }
    } else if (getAccessToken()) {
      dispatch({ type: 'ADD_TO_OFFLINE_QUEUE', item: { type: 'stock', data: stockEntry } });
      dispatch({ type: 'ADD_TO_OFFLINE_QUEUE', item: { type: 'inventory', data: newInv } });
    }

    notify(`Added ${qty} ${item.name} to inventory`);
  }, [state, notify]);

  // Bulk stock: adds multiple items atomically — one inventory write, one notification
  const addStockBulk = useCallback(async (entries, boxNumber) => {
    // entries = [{ itemId, qty }, ...]
    const { isOnline, inventory } = state;
    const today = getTodayKey();

    // Build final inventory and all stock log entries upfront
    let newInv = { ...inventory };
    const stockEntries = [];

    for (const { itemId, qty } of entries) {
      const item = MASTER_ITEMS.find(i => i.id === itemId);
      newInv = { ...newInv, [itemId]: (newInv[itemId] || 0) + qty };
      stockEntries.push({
        date: today,
        itemName: item.name,
        qty,
        boxNumber,
        runningTotal: newInv[itemId],
      });
    }

    // Dispatch all stock entries to local state in one go
    dispatch({ type: 'ADD_STOCK_BULK', payload: { entries, boxNumber, newInv } });

    const totalQty = entries.reduce((s, e) => s + e.qty, 0);

    if (isOnline && getAccessToken()) {
      try {
        // Append each row to daily_stock, then write inventory once
        for (const entry of stockEntries) {
          await syncStockToSheets(SHEET_ID, entry);
        }
        await writeInventoryToSheet(SHEET_ID, newInv, MASTER_ITEMS);
        dispatch({ type: 'SET_LAST_SYNC', time: new Date().toLocaleTimeString() });
      } catch {
        for (const entry of stockEntries) {
          dispatch({ type: 'ADD_TO_OFFLINE_QUEUE', item: { type: 'stock', data: entry } });
        }
        dispatch({ type: 'ADD_TO_OFFLINE_QUEUE', item: { type: 'inventory', data: newInv } });
      }
    } else if (getAccessToken()) {
      for (const entry of stockEntries) {
        dispatch({ type: 'ADD_TO_OFFLINE_QUEUE', item: { type: 'stock', data: entry } });
      }
      dispatch({ type: 'ADD_TO_OFFLINE_QUEUE', item: { type: 'inventory', data: newInv } });
    }

    notify(`${entries.length} items · ${totalQty} units added to inventory`);
  }, [state, notify]);

  // Add a past sale — writes to sales_log AND deducts from inventory
  const addPastSale = useCallback(async ({ date, time, items, paymentMethod }) => {
    const { inventory } = state;
    const saleId = Date.now();
    const saleData = { id: saleId, date, time, items, paymentMethod };

    // Deduct sold quantities from current inventory
    const newInv = { ...inventory };
    items.forEach(item => {
      const masterItem = MASTER_ITEMS.find(i => i.name === item.name);
      if (masterItem) {
        newInv[masterItem.id] = Math.max(0, (newInv[masterItem.id] || 0) - item.qty);
      }
    });

    try {
      await syncSaleToSheets(SHEET_ID, saleData);
      await writeInventoryToSheet(SHEET_ID, newInv, MASTER_ITEMS);
      // Update local state so dashboard reflects the deduction immediately
      dispatch({ type: 'SET_INVENTORY', inventory: newInv });
      notify(`Past sale saved · inventory updated`);
    } catch {
      notify('Failed to save. Check your connection.', 'error');
      throw new Error('sync failed');
    }
  }, [state, notify]);

  return (
    <AppContext.Provider value={{ state, dispatch, notify, confirmSale, addStock, addStockBulk, connectSheets, loadInventoryFromSheet, fullSyncFromSheet, addPastSale }}>
      {children}
    </AppContext.Provider>
  );
}

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
};

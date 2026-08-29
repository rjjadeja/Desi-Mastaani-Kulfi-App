import { useState, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { getAccessToken } from '../utils/sheets';
import { GOOGLE_CLIENT_ID, SHEET_ID } from '../utils/config';

export default function Settings() {
  const { state, dispatch, notify, connectSheets, loadInventoryFromSheet, fullSyncFromSheet } = useApp();
  const { lastSyncTime, syncStatus, isOnline, offlineQueue, sheetsConnected, inventoryLoading, syncing } = state;

  // Use refs for PIN inputs — no state = no re-render = no scroll jump
  const newPinRef = useRef(null);
  const confirmPinRef = useRef(null);
  const [connecting, setConnecting] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const handleChangePin = () => {
    const newPin = newPinRef.current?.value?.replace(/\D/g, '') || '';
    const confirmPin = confirmPinRef.current?.value?.replace(/\D/g, '') || '';
    if (newPin.length !== 4) {
      notify('PIN must be exactly 4 digits', 'error');
      return;
    }
    if (newPin !== confirmPin) {
      notify('PINs do not match', 'error');
      return;
    }
    dispatch({ type: 'SET_PIN', pin: newPin });
    if (newPinRef.current) newPinRef.current.value = '';
    if (confirmPinRef.current) confirmPinRef.current.value = '';
    notify('PIN changed successfully!');
  };

  const handleConnectSheets = async () => {
    setConnecting(true);
    try {
      await connectSheets();
      notify('Connected! Inventory loaded from sheet.');
    } catch {
      notify('Connection failed. Please try again.', 'error');
    }
    setConnecting(false);
  };

  const handleRefreshInventory = async () => {
    if (!getAccessToken()) {
      notify('Connect to Google Sheets first', 'error');
      return;
    }
    await loadInventoryFromSheet();
  };

  const handleClearData = () => {
    dispatch({ type: 'CLEAR_ALL_DATA' });
    setShowClearConfirm(false);
    notify('All data cleared');
  };

  const Section = ({ title, children }) => (
    <div className="bg-white rounded-2xl shadow-sm overflow-hidden mb-4">
      <div className="bg-gray-50 px-4 py-2 border-b border-gray-100">
        <h3 className="font-semibold text-gray-700 text-sm">{title}</h3>
      </div>
      <div className="p-4">{children}</div>
    </div>
  );

  return (
    <div className="pb-24 overflow-anchor-none">
      <div className="bg-gradient-to-br from-teal-500 to-cyan-600 px-4 pt-10 pb-6">
        <h2 className="text-white font-bold text-lg">Settings</h2>
        <p className="text-teal-100 text-xs mt-1">Configure your app</p>
      </div>

      <div className="px-4 py-4">
        <Section title="📊 Google Sheets Sync">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className={`w-2.5 h-2.5 rounded-full ${sheetsConnected ? 'bg-green-500' : 'bg-gray-300'}`} />
                <span className="text-sm font-medium text-gray-700">
                  {sheetsConnected ? 'Connected' : 'Not connected'}
                </span>
              </div>
              {offlineQueue.length > 0 && (
                <span className="text-xs bg-orange-100 text-orange-600 px-2 py-0.5 rounded-full">
                  {offlineQueue.length} pending sync
                </span>
              )}
            </div>

            <div className="bg-gray-50 rounded-xl p-3 space-y-1">
              <p className="text-xs text-gray-400">Sheet ID</p>
              <p className="text-xs text-gray-600 font-mono break-all">{SHEET_ID}</p>
            </div>

            <div className="bg-gray-50 rounded-xl p-3 space-y-1">
              <p className="text-xs text-gray-400">OAuth Client</p>
              <p className="text-xs text-gray-600 font-mono break-all">{GOOGLE_CLIENT_ID.slice(0, 30)}…</p>
            </div>

            {!sheetsConnected ? (
              <button
                onClick={handleConnectSheets}
                disabled={connecting}
                className="w-full py-3 bg-teal-500 text-white rounded-xl font-bold disabled:opacity-40 active:scale-95"
              >
                {connecting ? '⏳ Connecting...' : '🔗 Connect to Google Sheets'}
              </button>
            ) : (
              <div className="bg-green-50 rounded-xl p-3 text-center">
                <p className="text-green-700 font-semibold text-sm">✅ Sheets connected</p>
                {lastSyncTime && <p className="text-xs text-green-500 mt-0.5">Last sync: {lastSyncTime}</p>}
              </div>
            )}

            <button
              onClick={fullSyncFromSheet}
              disabled={syncing || inventoryLoading || !sheetsConnected}
              className="w-full py-3 bg-teal-500 text-white rounded-xl text-sm font-bold active:scale-95 disabled:opacity-40"
            >
              {syncing ? '⏳ Syncing everything...' : '☁️ Full Sync from Google Sheets'}
            </button>
            <p className="text-xs text-gray-400 text-center">Pulls inventory + today's sales + stock log from sheet</p>
          </div>
        </Section>

        <Section title="📡 Connection Status">
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500">Network</span>
              <span className={`font-medium ${isOnline ? 'text-green-600' : 'text-red-500'}`}>
                {isOnline ? '🟢 Online' : '🔴 Offline'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Sheets auth</span>
              <span className={`font-medium ${sheetsConnected ? 'text-green-600' : 'text-gray-400'}`}>
                {sheetsConnected ? '✅ Authorized' : '⏳ Not authorized'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Sync status</span>
              <span className="font-medium text-gray-700">
                {syncStatus === 'syncing' ? '⏳ Syncing' : syncStatus === 'synced' ? '✅ Synced' : '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Offline queue</span>
              <span className="font-medium text-gray-700">{offlineQueue.length} items</span>
            </div>
          </div>
        </Section>

        <Section title="🔒 Change PIN">
          <div className="space-y-3">
            <input
              ref={newPinRef}
              type="number"
              inputMode="numeric"
              placeholder="New 4-digit PIN"
              className="w-full border border-gray-200 rounded-xl px-3 py-3 text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-400 bg-gray-50 text-center text-xl font-bold [appearance:textfield]"
            />
            <input
              ref={confirmPinRef}
              type="number"
              inputMode="numeric"
              placeholder="Confirm PIN"
              className="w-full border border-gray-200 rounded-xl px-3 py-3 text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-400 bg-gray-50 text-center text-xl font-bold [appearance:textfield]"
            />
            <button
              onClick={handleChangePin}
              className="w-full py-3 bg-teal-500 text-white rounded-xl font-semibold active:scale-95"
            >
              Update PIN
            </button>
          </div>
        </Section>

        <div className="mt-2">
          <button
            onClick={() => setShowClearConfirm(true)}
            className="w-full py-3 bg-gray-100 text-gray-500 rounded-xl font-semibold text-sm border border-gray-200 active:scale-95"
          >
            🗑️ Clear Local Cache
          </button>
          <p className="text-xs text-gray-400 text-center mt-2">Does not affect Google Sheets data</p>
          <p className="text-xs text-gray-400 text-center mt-3">v1.0.0 — Desi Mastaani Kulfi</p>
        </div>
      </div>

      {showClearConfirm && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-6">
          <div className="bg-white rounded-2xl p-6 w-full max-w-xs">
            <h3 className="font-bold text-gray-800 text-lg mb-2">Clear Local Cache?</h3>
            <p className="text-sm text-gray-600 mb-3">This clears data stored on <span className="font-semibold">this device only.</span></p>
            <div className="bg-green-50 border border-green-200 rounded-xl p-3 mb-5">
              <p className="text-green-700 text-xs font-semibold">✅ Your Google Sheet is safe</p>
              <p className="text-green-600 text-xs mt-0.5">All sales and inventory are still in your sheet. Next time you log in, everything will be restored automatically.</p>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setShowClearConfirm(false)} className="flex-1 py-3 bg-gray-100 text-gray-600 rounded-xl font-semibold">
                Cancel
              </button>
              <button onClick={handleClearData} className="flex-1 py-3 bg-gray-500 text-white rounded-xl font-bold active:scale-95">
                Clear Cache
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

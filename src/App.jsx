import { useState, useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import PinLogin from './screens/PinLogin';
import Dashboard from './screens/Dashboard';
import Sell from './screens/Sell';
import Stock from './screens/Stock';
import Reports from './screens/Reports';
import Settings from './screens/Settings';
import BottomNav from './components/BottomNav';
import Notifications from './components/Notifications';

const SCREENS = {
  dashboard: Dashboard,
  sell: Sell,
  stock: Stock,
  reports: Reports,
  settings: Settings,
};

// Full-screen mandatory popup — no skip, no dismiss
// Shows on every app open if sheets not connected
function SheetsConnectGate() {
  const { state, connectSheets, notify } = useApp();
  const { sheetsConnected, isOnline } = state;
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState('');

  if (sheetsConnected) return null;

  // Offline — show a softer message, can't do anything without internet
  if (!isOnline) {
    return (
      <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center px-6">
        <div className="bg-white rounded-2xl p-6 w-full max-w-xs shadow-2xl text-center">
          <div className="w-14 h-14 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3">
            <span className="text-2xl">📵</span>
          </div>
          <h3 className="font-bold text-gray-800 text-lg">You're Offline</h3>
          <p className="text-gray-500 text-sm mt-2">Connect to the internet to sync with Google Sheets before making any changes.</p>
        </div>
      </div>
    );
  }

  const handleConnect = async () => {
    setConnecting(true);
    setError('');
    try {
      await connectSheets();
    } catch (err) {
      const msg = err?.message || '';
      if (msg.includes('ad blocker') || msg.includes('failed to load')) {
        setError('Google Sign-In script blocked. Disable your ad blocker and reload.');
      } else if (msg.includes('Access denied')) {
        setError(msg);
      } else {
        setError('Connection failed. Please try again.');
      }
    }
    setConnecting(false);
  };

  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center px-6">
      <div className="bg-white rounded-2xl p-6 w-full max-w-xs shadow-2xl">
        <div className="text-center mb-4">
          <div className="w-14 h-14 bg-orange-100 rounded-full flex items-center justify-center mx-auto mb-3">
            <span className="text-2xl">📡</span>
          </div>
          <h3 className="font-bold text-gray-800 text-lg">Connect Google Sheets</h3>
          <p className="text-gray-500 text-sm mt-1">
            You must connect and sync before making any sales or stock entries.
          </p>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 mb-3">
            {error.split('\n').map((line, i) => (
              <p key={i} className="text-red-600 text-xs text-center">{line}</p>
            ))}
          </div>
        )}

        <button
          onClick={handleConnect}
          disabled={connecting}
          className="w-full py-3.5 bg-teal-500 text-white rounded-xl font-bold text-sm active:scale-95 disabled:opacity-50"
        >
          {connecting ? '⏳ Connecting & Syncing...' : '🔗 Connect & Sync Sheet'}
        </button>

        <p className="text-xs text-gray-400 text-center mt-3">
          This syncs all inventory and today's sales from your Google Sheet.
        </p>
      </div>
    </div>
  );
}

// Inline blocker shown inside Sell/Stock screens if somehow sheets gets
// disconnected mid-session (token expired while app was open)
export function SheetRequiredOverlay() {
  const { state, connectSheets, notify } = useApp();
  const { sheetsConnected } = state;
  const [connecting, setConnecting] = useState(false);

  if (sheetsConnected) return null;

  const handleConnect = async () => {
    setConnecting(true);
    try {
      await connectSheets();
    } catch {
      notify('Connection failed. Please try again.', 'error');
    }
    setConnecting(false);
  };

  return (
    <div className="absolute inset-0 bg-white/95 z-40 flex flex-col items-center justify-center px-8 text-center">
      <div className="w-16 h-16 bg-orange-100 rounded-full flex items-center justify-center mb-4">
        <span className="text-3xl">🔒</span>
      </div>
      <h3 className="font-bold text-gray-800 text-lg mb-2">Sheet Disconnected</h3>
      <p className="text-gray-500 text-sm mb-6">
        Your session expired. Reconnect to continue adding sales or stock.
      </p>
      <button
        onClick={handleConnect}
        disabled={connecting}
        className="w-full py-3.5 bg-teal-500 text-white rounded-xl font-bold text-sm active:scale-95 disabled:opacity-50"
      >
        {connecting ? '⏳ Reconnecting...' : '🔗 Reconnect & Sync'}
      </button>
    </div>
  );
}

function AppContent() {
  const { state } = useApp();
  const { authenticated, currentScreen } = state;

  if (!authenticated) return <PinLogin />;

  const Screen = SCREENS[currentScreen] || Dashboard;

  return (
    <>
      <Notifications />
      <SheetsConnectGate />
      <Screen />
      <BottomNav />
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}

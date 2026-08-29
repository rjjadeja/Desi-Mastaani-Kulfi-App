import { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { MASTER_ITEMS } from '../utils/masterItems';

function StockBadge({ qty }) {
  if (qty < 5) return <span className="text-xs font-bold text-red-500 bg-red-50 px-2 py-0.5 rounded-full">Low</span>;
  if (qty <= 15) return <span className="text-xs font-bold text-orange-500 bg-orange-50 px-2 py-0.5 rounded-full">Medium</span>;
  return <span className="text-xs font-bold text-green-600 bg-green-50 px-2 py-0.5 rounded-full">Good</span>;
}

function StatCard({ label, value, sub, color, onClick }) {
  return (
    <div
      onClick={onClick}
      className={`${color} rounded-2xl p-4 text-white flex-1 ${onClick ? 'active:scale-95 cursor-pointer' : ''}`}
    >
      <p className="text-xs font-medium opacity-80">{label}</p>
      <p className="text-2xl font-bold mt-1">{value}</p>
      {sub && <p className="text-xs opacity-70 mt-0.5">{sub}</p>}
    </div>
  );
}

export default function Dashboard() {
  const { state, dispatch, fullSyncFromSheet } = useApp();
  const { inventory, todaysSales, lastSyncTime, syncStatus, isOnline, inventoryLoading, syncing, sheetsConnected } = state;

  const stats = useMemo(() => {
    const totalItems = Object.values(inventory).reduce((a, b) => a + b, 0);
    const todayRevenue = todaysSales.reduce((s, t) => s + t.total, 0);
    const todayCount = todaysSales.length;
    const lowStock = MASTER_ITEMS.filter(i => inventory[i.id] < 5).length;
    return { totalItems, todayRevenue, todayCount, lowStock };
  }, [inventory, todaysSales]);

  const sortedItems = useMemo(() =>
    [...MASTER_ITEMS].sort((a, b) => inventory[a.id] - inventory[b.id]),
    [inventory]
  );

  const isBusy = syncing || inventoryLoading;

  return (
    <div className="pb-24">
      <div className="bg-gradient-to-br from-teal-500 to-cyan-600 px-4 pt-10 pb-6">
        <div className="flex items-center justify-between mb-1">
          <h1 className="text-white text-xl font-bold">🍦 Desi Mastaani</h1>
          <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${isOnline ? 'bg-green-300' : 'bg-red-300'}`} />
            <span className="text-teal-100 text-xs">{isOnline ? 'Online' : 'Offline'}</span>
          </div>
        </div>
        <p className="text-teal-100 text-xs">
          {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
      </div>

      <div className="px-4 -mt-3">
        <div className="flex gap-3 mb-4">
          <StatCard
            label="Total Stock" value={stats.totalItems} sub="items" color="bg-teal-500"
            onClick={() => dispatch({ type: 'SET_SCREEN', screen: 'stock' })}
          />
          <StatCard
            label="Sales Today" value={stats.todayCount} sub="transactions" color="bg-blue-500"
            onClick={() => dispatch({ type: 'SET_SCREEN', screen: 'reports', param: 'transactions' })}
          />
          <StatCard
            label="Revenue" value={`₹${stats.todayRevenue}`} sub="today" color="bg-purple-500"
            onClick={() => dispatch({ type: 'SET_SCREEN', screen: 'reports', param: 'summary' })}
          />
        </div>

        {/* Sync from Sheet button */}
        <button
          onClick={fullSyncFromSheet}
          disabled={isBusy || !isOnline || !sheetsConnected}
          className="w-full mb-4 py-3 rounded-xl bg-white border border-teal-200 text-teal-600 font-semibold text-sm flex items-center justify-center gap-2 active:scale-95 disabled:opacity-40 shadow-sm"
        >
          {isBusy
            ? <><span className="animate-spin">⏳</span> Syncing from Sheet...</>
            : <><span>☁️</span> Sync from Google Sheets</>
          }
        </button>

        {stats.lowStock > 0 && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 mb-4 flex items-center gap-2">
            <span className="text-lg">⚠️</span>
            <p className="text-red-700 text-sm font-medium">{stats.lowStock} item{stats.lowStock > 1 ? 's' : ''} running low on stock</p>
          </div>
        )}

        {lastSyncTime && !isBusy && (
          <div className="flex items-center gap-1.5 mb-3">
            <span className="text-xs text-gray-400">
              {syncStatus === 'syncing' ? '⏳ Syncing...' : `☁️ Last synced ${lastSyncTime}`}
            </span>
          </div>
        )}

        <h2 className="text-gray-700 font-semibold text-sm mb-3 uppercase tracking-wide">Inventory Status</h2>

        <div className="space-y-2">
          {sortedItems.map(item => {
            const qty = inventory[item.id] || 0;
            return (
              <div
                key={item.id}
                className="bg-white rounded-xl p-3 flex items-center justify-between shadow-sm"
              >
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-800 text-sm truncate">{item.name}</p>
                  <p className="text-xs text-gray-400">{item.size} · ₹{item.price}</p>
                </div>
                <div className="flex items-center gap-3 ml-2">
                  <span className={`text-lg font-bold ${qty < 5 ? 'text-red-500' : qty <= 15 ? 'text-orange-500' : 'text-green-600'}`}>
                    {qty}
                  </span>
                  <StockBadge qty={qty} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

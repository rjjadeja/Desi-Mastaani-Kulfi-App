import { useState, useMemo, useRef, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { SheetRequiredOverlay } from '../App';
import { MASTER_ITEMS } from '../utils/masterItems';

function ItemCard({ item, qty, inSale, onAdd }) {
  const stockQty = qty;
  const isOut = stockQty === 0;

  return (
    <div className={`bg-white rounded-2xl p-3 shadow-sm flex flex-col ${isOut ? 'opacity-50' : ''}`}>
      <div className="flex-1">
        <p className="font-semibold text-gray-800 text-sm leading-tight">{item.name}</p>
        <p className="text-xs text-gray-400 mt-0.5">{item.size}</p>
      </div>
      <div className="flex items-center justify-between mt-2">
        <span className="text-teal-600 font-bold text-sm">₹{item.price}</span>
        <div className="flex items-center gap-1">
          <span className={`text-xs ${stockQty < 5 ? 'text-red-400' : 'text-gray-400'}`}>{stockQty} left</span>
          <button
            disabled={isOut}
            onClick={() => onAdd(item.id)}
            className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-lg transition-all active:scale-90 ${
              inSale > 0 ? 'bg-teal-500' : 'bg-teal-400'
            } ${isOut ? 'cursor-not-allowed' : 'hover:bg-teal-600'}`}
          >
            {inSale > 0 ? inSale : '+'}
          </button>
        </div>
      </div>
    </div>
  );
}

function SalePanel({ currentSale, onUpdateQty, onRemove, onClear, onConfirm, panelRef, onHeightChange }) {
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const total = currentSale.reduce((s, i) => s + i.price * i.qty, 0);

  // Measure panel height whenever content changes so parent can adjust scroll padding
  useEffect(() => {
    if (panelRef?.current) {
      onHeightChange?.(panelRef.current.offsetHeight);
    }
  });

  if (currentSale.length === 0) return null;

  return (
    <div ref={panelRef} className="fixed bottom-20 left-1/2 -translate-x-1/2 w-full max-w-[480px] px-4 z-30">
      <div className="bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden">
        <div className="bg-teal-500 px-4 py-2 flex items-center justify-between">
          <span className="text-white font-semibold text-sm">Order ({currentSale.length} items)</span>
          <button onClick={onClear} className="text-teal-100 text-xs hover:text-white">Clear all</button>
        </div>

        <div className="max-h-40 overflow-y-auto divide-y divide-gray-50">
          {currentSale.map(item => (
            <div key={item.itemId} className="px-4 py-2 flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-800 truncate">{item.name}</p>
                <p className="text-xs text-gray-400">₹{item.price} each</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onUpdateQty(item.itemId, item.qty - 1)}
                  className="w-7 h-7 rounded-full bg-gray-100 text-gray-600 font-bold flex items-center justify-center active:scale-90"
                >−</button>
                <span className="w-6 text-center font-bold text-sm">{item.qty}</span>
                <button
                  onClick={() => onUpdateQty(item.itemId, item.qty + 1)}
                  className="w-7 h-7 rounded-full bg-teal-100 text-teal-600 font-bold flex items-center justify-center active:scale-90"
                >+</button>
                <span className="w-14 text-right text-sm font-semibold text-gray-700">₹{item.price * item.qty}</span>
                <button onClick={() => onRemove(item.itemId)} className="text-red-400 text-lg ml-1">×</button>
              </div>
            </div>
          ))}
        </div>

        <div className="px-4 py-3 border-t border-gray-100">
          <div className="flex gap-2 mb-3">
            {['Cash', 'Online'].map(m => (
              <button
                key={m}
                onClick={() => setPaymentMethod(m)}
                className={`flex-1 py-2 rounded-xl text-sm font-semibold transition-colors ${
                  paymentMethod === m
                    ? 'bg-teal-500 text-white'
                    : 'bg-gray-100 text-gray-600'
                }`}
              >
                {m === 'Cash' ? '💵 Cash' : '📱 Online'}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-gray-400">Total</p>
              <p className="text-xl font-bold text-gray-800">₹{total}</p>
            </div>
            <button
              onClick={() => onConfirm(paymentMethod)}
              className="bg-teal-500 text-white px-6 py-3 rounded-xl font-bold text-sm active:scale-95 hover:bg-teal-600 transition-all"
            >
              Confirm Sale ✓
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Sell() {
  const { state, dispatch, confirmSale } = useApp();
  const { inventory, currentSale, todaysSales } = state;
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');
  const [showRecent, setShowRecent] = useState(false);
  const [panelHeight, setPanelHeight] = useState(0);
  const panelRef = useRef(null);

  const saleMap = useMemo(() => {
    const m = {};
    currentSale.forEach(s => { m[s.itemId] = s.qty; });
    return m;
  }, [currentSale]);

  const filtered = useMemo(() => {
    let items = MASTER_ITEMS;
    if (filter !== 'All') items = items.filter(i => i.category === filter);
    if (search) items = items.filter(i => i.name.toLowerCase().includes(search.toLowerCase()));
    return items;
  }, [search, filter]);

  const recentSales = todaysSales.slice(0, 10);

  const handleConfirm = async (method) => {
    await confirmSale(method);
  };

  const handleUndo = (saleId) => {
    dispatch({ type: 'UNDO_SALE', saleId });
  };

  // bottom padding = panel height + bottom nav (80px) + small gap (8px)
  const bottomPad = currentSale.length > 0 ? panelHeight + 80 + 8 : 96;

  return (
    <div className="relative" style={{ paddingBottom: bottomPad }}>
      <SheetRequiredOverlay />
      <div className="bg-gradient-to-br from-teal-500 to-cyan-600 px-4 pt-10 pb-4 sticky top-0 z-20">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-white font-bold text-lg">Quick Sale</h2>
          <button
            onClick={() => setShowRecent(!showRecent)}
            className="text-teal-100 text-xs bg-white/20 px-3 py-1 rounded-full"
          >
            {showRecent ? 'Show Items' : `Recent (${recentSales.length})`}
          </button>
        </div>
        <div className="bg-white/20 rounded-xl flex items-center gap-2 px-3 py-2">
          <span className="text-white">🔍</span>
          <input
            className="bg-transparent text-white placeholder-teal-100 text-sm flex-1 outline-none"
            placeholder="Search kulfi..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <div className="flex gap-2 mt-2">
          {['All', 'Stick', 'Matka'].map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                filter === f ? 'bg-white text-teal-600' : 'bg-white/20 text-white'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 py-3">
        {!showRecent ? (
          <div className="grid grid-cols-2 gap-3">
            {filtered.map(item => (
              <ItemCard
                key={item.id}
                item={item}
                qty={inventory[item.id] || 0}
                inSale={saleMap[item.id] || 0}
                onAdd={(id) => dispatch({ type: 'ADD_TO_SALE', itemId: id })}
              />
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            <h3 className="font-semibold text-gray-700 text-sm">Recent Transactions</h3>
            {recentSales.length === 0 ? (
              <p className="text-gray-400 text-sm text-center py-8">No sales today</p>
            ) : (
              recentSales.map(sale => (
                <div key={sale.id} className="bg-white rounded-2xl p-4 shadow-sm">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <p className="font-semibold text-gray-800">{sale.time}</p>
                      <p className="text-xs text-gray-400">{sale.paymentMethod}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-teal-600">₹{sale.total}</p>
                      <button
                        onClick={() => handleUndo(sale.id)}
                        className="text-xs text-red-400 mt-1 hover:text-red-600"
                      >
                        ↩ Undo
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {sale.items.map((item, idx) => (
                      <span key={item.itemId ?? `${item.name}-${idx}`} className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                        {item.name} ×{item.qty}
                      </span>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <SalePanel
        currentSale={currentSale}
        onUpdateQty={(id, qty) => dispatch({ type: 'UPDATE_SALE_QTY', itemId: id, qty })}
        onRemove={(id) => dispatch({ type: 'REMOVE_FROM_SALE', itemId: id })}
        onClear={() => dispatch({ type: 'CLEAR_SALE' })}
        onConfirm={handleConfirm}
        panelRef={panelRef}
        onHeightChange={setPanelHeight}
      />
    </div>
  );
}

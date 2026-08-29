import { useState, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { SheetRequiredOverlay } from '../App';
import { MASTER_ITEMS } from '../utils/masterItems';

// ── Quick Fill (bulk) mode ──────────────────────────────────────────────────

function QuickFillRow({ item, qty, onInc, onDec, onType, currentStock }) {
  return (
    <div className="flex items-center gap-2 bg-white rounded-xl px-3 py-2.5 shadow-sm">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-800 truncate">{item.name}</p>
        <p className="text-xs text-gray-400">₹{item.price} · stock: {currentStock}</p>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onDec}
          className="w-8 h-8 rounded-lg bg-gray-100 text-gray-600 font-bold text-lg flex items-center justify-center active:scale-90"
        >
          −
        </button>
        <input
          type="number"
          min="0"
          value={qty === 0 ? '' : qty}
          placeholder="0"
          onChange={e => onType(Math.max(0, parseInt(e.target.value) || 0))}
          className="w-12 text-center border border-gray-200 rounded-lg py-1 text-sm font-bold text-gray-800 bg-gray-50 focus:outline-none focus:ring-2 focus:ring-teal-400 [appearance:textfield]"
        />
        <button
          type="button"
          onClick={onInc}
          className="w-8 h-8 rounded-lg bg-teal-500 text-white font-bold text-lg flex items-center justify-center active:scale-90"
        >
          +
        </button>
      </div>
    </div>
  );
}

function QuickFillMode({ inventory, onDone, onCancel }) {
  const { addStockBulk, notify } = useApp();
  const [qtys, setQtys] = useState(() => {
    const init = {};
    MASTER_ITEMS.forEach(i => { init[i.id] = 0; });
    return init;
  });
  const [boxNumber, setBoxNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const setQty = useCallback((id, val) => {
    setQtys(prev => ({ ...prev, [id]: val }));
  }, []);

  const filledItems = MASTER_ITEMS.filter(i => qtys[i.id] > 0);
  const totalQty = filledItems.reduce((s, i) => s + qtys[i.id], 0);

  const handleSubmit = () => {
    if (filledItems.length === 0) {
      notify('Enter qty for at least one item', 'error');
      return;
    }
    setShowConfirm(true);
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    const entries = filledItems.map(item => ({ itemId: item.id, qty: qtys[item.id] }));
    await addStockBulk(entries, boxNumber);
    setSubmitting(false);
    setShowConfirm(false);
    onDone();
  };

  const stickItems = MASTER_ITEMS.filter(i => i.category === 'Stick');
  const matkaItems = MASTER_ITEMS.filter(i => i.category === 'Matka');

  return (
    <div>
      {/* Box number for the whole batch */}
      <div className="bg-white rounded-2xl p-4 shadow-sm mb-4">
        <label className="text-sm font-medium text-gray-700 block mb-2">
          Box Number <span className="text-gray-400 font-normal">(optional — applies to all items)</span>
        </label>
        <input
          type="text"
          value={boxNumber}
          onChange={e => setBoxNumber(e.target.value)}
          placeholder="e.g. B-001"
          className="w-full border border-gray-200 rounded-xl px-3 py-3 text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-400 bg-gray-50"
        />
      </div>

      {/* Stick items */}
      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2 px-1">65ml Stick Kulfis</p>
      <div className="space-y-2 mb-4">
        {stickItems.map(item => (
          <QuickFillRow
            key={item.id}
            item={item}
            qty={qtys[item.id]}
            currentStock={inventory[item.id] || 0}
            onInc={() => setQty(item.id, qtys[item.id] + 1)}
            onDec={() => setQty(item.id, Math.max(0, qtys[item.id] - 1))}
            onType={val => setQty(item.id, val)}
          />
        ))}
      </div>

      {/* Matka items */}
      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2 px-1">Matka Kulfis</p>
      <div className="space-y-2 mb-6">
        {matkaItems.map(item => (
          <QuickFillRow
            key={item.id}
            item={item}
            qty={qtys[item.id]}
            currentStock={inventory[item.id] || 0}
            onInc={() => setQty(item.id, qtys[item.id] + 1)}
            onDec={() => setQty(item.id, Math.max(0, qtys[item.id] - 1))}
            onType={val => setQty(item.id, val)}
          />
        ))}
      </div>

      {/* Summary + submit */}
      {filledItems.length > 0 && (
        <div className="bg-teal-50 border border-teal-200 rounded-xl p-3 mb-4">
          <p className="text-teal-700 text-sm font-semibold mb-1">
            {filledItems.length} item{filledItems.length > 1 ? 's' : ''} · {totalQty} total units
          </p>
          <div className="space-y-0.5">
            {filledItems.map(i => (
              <p key={i.id} className="text-xs text-teal-600">
                {i.name}: +{qtys[i.id]}
              </p>
            ))}
          </div>
        </div>
      )}

      <button
        onClick={handleSubmit}
        disabled={filledItems.length === 0}
        className="w-full py-4 bg-teal-500 text-white rounded-xl font-bold text-base disabled:opacity-40 active:scale-95"
      >
        + Add {totalQty > 0 ? `${totalQty} Units` : 'Stock'}
      </button>

      <button
        onClick={onCancel}
        className="w-full mt-3 py-3 bg-gray-100 text-gray-600 rounded-xl font-semibold text-sm active:scale-95"
      >
        Cancel
      </button>

      {/* Confirm modal */}
      {showConfirm && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end justify-center px-4 pb-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-6 max-h-[80vh] overflow-y-auto">
            <h3 className="font-bold text-gray-800 text-lg mb-1">Confirm Bulk Stock</h3>
            {boxNumber && (
              <p className="text-xs text-gray-400 mb-3">Box: {boxNumber}</p>
            )}
            <div className="space-y-1.5 mb-6">
              {filledItems.map(item => (
                <div key={item.id} className="flex justify-between text-sm">
                  <span className="text-gray-600">{item.name}</span>
                  <span className="font-semibold text-green-600">+{qtys[item.id]}</span>
                </div>
              ))}
              <div className="border-t border-gray-100 pt-1.5 flex justify-between text-sm font-bold">
                <span className="text-gray-700">Total</span>
                <span className="text-teal-600">{totalQty} units</span>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowConfirm(false)}
                className="flex-1 py-3 rounded-xl bg-gray-100 text-gray-600 font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirm}
                disabled={submitting}
                className="flex-1 py-3 rounded-xl bg-teal-500 text-white font-bold active:scale-95 disabled:opacity-50"
              >
                {submitting ? 'Adding...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Single item (box-by-box) mode ───────────────────────────────────────────

function SingleItemMode({ inventory }) {
  const { addStock } = useApp();
  const [selectedId, setSelectedId] = useState('');
  const [qty, setQty] = useState('');
  const [boxNumber, setBoxNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  // Frozen snapshot shown in the modal — immune to inventory updates during confirm
  const [snapshot, setSnapshot] = useState(null);

  const selectedItem = selectedId ? MASTER_ITEMS.find(i => i.id === parseInt(selectedId)) : null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const qtyInt = parseInt(qty);
    if (!selectedId || !qtyInt || qtyInt <= 0) return;
    const stockBefore = selectedItem ? (inventory[selectedItem.id] || 0) : 0;
    setSnapshot({ stockBefore, stockAfter: stockBefore + qtyInt });
    setShowConfirm(true);
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    await addStock(parseInt(selectedId), parseInt(qty), boxNumber);
    setSubmitting(false);
    setShowConfirm(false);
    setSelectedId('');
    setQty('');
    setBoxNumber('');
  };

  return (
    <div className="bg-white rounded-2xl p-4 shadow-sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="text-sm font-medium text-gray-700 block mb-1">Kulfi Variant</label>
          <select
            value={selectedId}
            onChange={e => {
              setSelectedId(e.target.value);
              const item = MASTER_ITEMS.find(i => i.id === parseInt(e.target.value));
              if (item) setQty(String(item.defaultQtyPerBox));
            }}
            className="w-full border border-gray-200 rounded-xl px-3 py-3 text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-400 bg-gray-50"
          >
            <option value="">Select kulfi...</option>
            <optgroup label="65ml Stick Kulfis">
              {MASTER_ITEMS.filter(i => i.category === 'Stick').map(i => (
                <option key={i.id} value={i.id}>{i.name} — ₹{i.price}</option>
              ))}
            </optgroup>
            <optgroup label="Matka Kulfis">
              {MASTER_ITEMS.filter(i => i.category === 'Matka').map(i => (
                <option key={i.id} value={i.id}>{i.name} — ₹{i.price}</option>
              ))}
            </optgroup>
          </select>
        </div>

        {selectedItem && (
          <div className="bg-teal-50 rounded-xl p-3 flex items-center justify-between text-sm">
            <span className="text-teal-700">Current stock</span>
            <span className="font-bold text-teal-800">{inventory[selectedItem.id] || 0} units</span>
          </div>
        )}

        <div>
          <label className="text-sm font-medium text-gray-700 block mb-1">Quantity</label>
          <input
            type="number"
            min="1"
            max="500"
            value={qty}
            onChange={e => setQty(e.target.value)}
            placeholder="Enter quantity"
            className="w-full border border-gray-200 rounded-xl px-3 py-3 text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-400 bg-gray-50 text-lg font-semibold"
          />
          {selectedItem && (
            <p className="text-xs text-gray-400 mt-1">Default per box: {selectedItem.defaultQtyPerBox}</p>
          )}
        </div>

        <div>
          <label className="text-sm font-medium text-gray-700 block mb-1">
            Box Number <span className="text-gray-400 font-normal">(optional)</span>
          </label>
          <input
            type="text"
            value={boxNumber}
            onChange={e => setBoxNumber(e.target.value)}
            placeholder="e.g. B-001"
            className="w-full border border-gray-200 rounded-xl px-3 py-3 text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-400 bg-gray-50"
          />
        </div>

        <div className="bg-gray-50 rounded-xl p-3 text-sm text-gray-500">
          Date: {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
        </div>

        <button
          type="submit"
          disabled={!selectedId || !qty || parseInt(qty) <= 0}
          className="w-full bg-teal-500 text-white py-4 rounded-xl font-bold text-base disabled:opacity-40 active:scale-95"
        >
          + Add to Inventory
        </button>
      </form>

      {showConfirm && selectedItem && snapshot && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end justify-center px-4 pb-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-6">
            <h3 className="font-bold text-gray-800 text-lg mb-4">Confirm Stock Addition</h3>
            <div className="space-y-2 mb-6">
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Item</span>
                <span className="font-semibold text-gray-800">{selectedItem.name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Quantity</span>
                <span className="font-semibold text-green-600">+{qty}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Stock After</span>
                <span className="font-semibold text-gray-800">{snapshot.stockAfter}</span>
              </div>
              {boxNumber && (
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Box No.</span>
                  <span className="font-semibold text-gray-800">{boxNumber}</span>
                </div>
              )}
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowConfirm(false)}
                className="flex-1 py-3 rounded-xl bg-gray-100 text-gray-600 font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirm}
                disabled={submitting}
                className="flex-1 py-3 rounded-xl bg-teal-500 text-white font-bold active:scale-95"
              >
                {submitting ? 'Adding...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main Stock screen ───────────────────────────────────────────────────────

export default function Stock() {
  const { state } = useApp();
  const { inventory, stockLog } = state;

  const [mode, setMode] = useState('single'); // 'single' | 'bulk'

  return (
    <div className="pb-24 relative">
      <SheetRequiredOverlay />
      <div className="bg-gradient-to-br from-teal-500 to-cyan-600 px-4 pt-10 pb-6">
        <h2 className="text-white font-bold text-lg">Add Stock</h2>
        <p className="text-teal-100 text-xs mt-1">Record new boxes received</p>
      </div>

      <div className="px-4 py-4">
        {/* Mode toggle */}
        <div className="flex bg-gray-100 rounded-xl p-1 mb-4">
          <button
            onClick={() => setMode('single')}
            className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all ${
              mode === 'single'
                ? 'bg-white text-teal-600 shadow-sm'
                : 'text-gray-500'
            }`}
          >
            Box by Box
          </button>
          <button
            onClick={() => setMode('bulk')}
            className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all ${
              mode === 'bulk'
                ? 'bg-white text-teal-600 shadow-sm'
                : 'text-gray-500'
            }`}
          >
            Bulk Entry
          </button>
        </div>

        {mode === 'single' ? (
          <SingleItemMode inventory={inventory} />
        ) : (
          <QuickFillMode
            inventory={inventory}
            onDone={() => setMode('single')}
            onCancel={() => setMode('single')}
          />
        )}

        {/* Today's stock log — shown in both modes */}
        {mode === 'single' && (
          <>
            <h3 className="font-semibold text-gray-700 text-sm mb-3 mt-4">Today's Stock Log</h3>
            {stockLog.length === 0 ? (
              <p className="text-gray-400 text-sm text-center py-6">No stock added today</p>
            ) : (
              <div className="space-y-2">
                {stockLog.map(entry => (
                  <div key={entry.id} className="bg-white rounded-xl p-3 shadow-sm flex justify-between items-center">
                    <div>
                      <p className="font-medium text-gray-800 text-sm">{entry.itemName}</p>
                      <p className="text-xs text-gray-400">
                        {entry.time}{entry.boxNumber ? ` · Box ${entry.boxNumber}` : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-green-600 text-sm">+{entry.qty}</p>
                      <p className="text-xs text-gray-400">Now: {entry.runningTotal}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

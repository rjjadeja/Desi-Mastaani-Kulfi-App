import { useMemo, useState, useCallback, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { readSalesByDate, getAccessToken } from '../utils/sheets';
import { SHEET_ID } from '../utils/config';
import { getTodayKey, storage } from '../utils/storage';
import { MASTER_ITEMS } from '../utils/masterItems';

function buildReport(salesRows) {
  const itemTotals = {};
  let cashTotal = 0, onlineTotal = 0, cashCount = 0, onlineCount = 0;
  const transactionIds = new Set();

  salesRows.forEach(row => {
    const txKey = `${row.time}_${row.paymentMethod}`;
    if (!transactionIds.has(txKey)) {
      transactionIds.add(txKey);
      if (row.paymentMethod === 'Cash') cashCount++;
      else onlineCount++;
    }
    if (row.paymentMethod === 'Cash') cashTotal += row.total;
    else onlineTotal += row.total;

    if (!itemTotals[row.itemName]) {
      itemTotals[row.itemName] = { name: row.itemName, price: row.price, qty: 0, total: 0 };
    }
    itemTotals[row.itemName].qty += row.qty;
    itemTotals[row.itemName].total += row.total;
  });

  const itemList = Object.values(itemTotals).sort((a, b) => b.qty - a.qty);
  const totalRevenue = cashTotal + onlineTotal;
  const totalItemsSold = itemList.reduce((s, i) => s + i.qty, 0);
  const bestSeller = itemList[0] || null;

  return { itemList, totalRevenue, cashTotal, onlineTotal, cashCount, onlineCount, totalItemsSold, bestSeller, transactionCount: transactionIds.size };
}

// Convert local todaysSales format into flat rows (same shape as sheet rows)
function localSalesToRows(todaysSales) {
  const rows = [];
  todaysSales.forEach(sale => {
    sale.items.forEach(item => {
      rows.push({
        time: sale.time,
        itemName: item.name,
        qty: item.qty,
        price: item.price,
        total: item.qty * item.price,
        paymentMethod: sale.paymentMethod,
      });
    });
  });
  return rows;
}

// ── Past Sale Entry Modal ───────────────────────────────────────────────────

function PastSaleModal({ onClose, onSaved }) {
  const { addPastSale, state } = useApp();
  const { inventory } = state;
  const today = getTodayKey();

  const [date, setDate] = useState(today);
  const [time, setTime] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [items, setItems] = useState({}); // { itemId: qty }
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const filledItems = MASTER_ITEMS.filter(i => (items[i.id] || 0) > 0);
  const total = filledItems.reduce((s, i) => s + i.price * (items[i.id] || 0), 0);

  const setQty = (id, val) => {
    setItems(prev => ({ ...prev, [id]: Math.max(0, val) }));
    setError(''); // clear error when user adjusts qty
  };

  const handleSubmit = async () => {
    if (filledItems.length === 0) { setError('Add at least one item'); return; }
    if (!date) { setError('Select a date'); return; }

    // Check each item against current inventory
    const overStock = filledItems.filter(i => (items[i.id] || 0) > (inventory[i.id] || 0));
    if (overStock.length > 0) {
      const lines = overStock.map(i => `${i.name}: you entered ${items[i.id]}, only ${inventory[i.id] || 0} in stock`);
      setError(`Not enough stock:\n${lines.join('\n')}`);
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await addPastSale({
        date,
        time: time || new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        items: filledItems.map(i => ({ name: i.name, qty: items[i.id], price: i.price })),
        paymentMethod,
      });
      onSaved(date);
    } catch {
      setError('Failed to save. Check your connection.');
    }
    setSubmitting(false);
  };

  const stickItems = MASTER_ITEMS.filter(i => i.category === 'Stick');
  const matkaItems = MASTER_ITEMS.filter(i => i.category === 'Matka');

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex flex-col justify-end">
      <div className="bg-white rounded-t-3xl w-full max-w-[480px] mx-auto max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-4 border-b border-gray-100">
          <h3 className="font-bold text-gray-800 text-lg">Add Past Sale</h3>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 text-gray-500 text-lg">×</button>
        </div>

        <div className="overflow-y-auto flex-1 px-4 py-4 space-y-4">
          {/* Date + Time */}
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">Date</label>
              <input
                type="date"
                value={date}
                max={today}
                onChange={e => setDate(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-400 bg-gray-50"
              />
            </div>
            <div className="flex-1">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">Time <span className="font-normal text-gray-400">(optional)</span></label>
              <input
                type="time"
                value={time}
                onChange={e => setTime(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-400 bg-gray-50"
              />
            </div>
          </div>

          {/* Payment */}
          <div>
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-2">Payment</label>
            <div className="flex gap-2">
              {['Cash', 'Online'].map(m => (
                <button key={m} onClick={() => setPaymentMethod(m)}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition-colors ${paymentMethod === m ? 'bg-teal-500 text-white' : 'bg-gray-100 text-gray-600'}`}>
                  {m === 'Cash' ? '💵 Cash' : '📱 Online'}
                </button>
              ))}
            </div>
          </div>

          {/* Items */}
          <div>
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-2">Items Sold</label>
            <p className="text-xs font-medium text-gray-400 mb-1.5">65ml Stick</p>
            <div className="space-y-2 mb-3">
              {stickItems.map(item => (
                <div key={item.id} className={`flex items-center gap-2 rounded-xl px-3 py-2 ${(items[item.id] || 0) > (inventory[item.id] || 0) ? 'bg-red-50 border border-red-200' : 'bg-gray-50'}`}>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate">{item.name}</p>
                    <p className="text-xs text-gray-400">₹{item.price} · <span className={inventory[item.id] < 5 ? 'text-red-400' : 'text-gray-400'}>{inventory[item.id] || 0} in stock</span></p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => setQty(item.id, (items[item.id] || 0) - 1)}
                      className="w-7 h-7 rounded-lg bg-white border border-gray-200 text-gray-600 font-bold flex items-center justify-center active:scale-90">−</button>
                    <input type="number" min="0"
                      value={items[item.id] || ''}
                      placeholder="0"
                      onChange={e => setQty(item.id, parseInt(e.target.value) || 0)}
                      className="w-10 text-center border border-gray-200 rounded-lg py-1 text-sm font-bold bg-white focus:outline-none focus:ring-2 focus:ring-teal-400 [appearance:textfield]" />
                    <button onClick={() => setQty(item.id, (items[item.id] || 0) + 1)}
                      className="w-7 h-7 rounded-lg bg-teal-500 text-white font-bold flex items-center justify-center active:scale-90">+</button>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-xs font-medium text-gray-400 mb-1.5">Matka</p>
            <div className="space-y-2">
              {matkaItems.map(item => (
                <div key={item.id} className={`flex items-center gap-2 rounded-xl px-3 py-2 ${(items[item.id] || 0) > (inventory[item.id] || 0) ? 'bg-red-50 border border-red-200' : 'bg-gray-50'}`}>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate">{item.name}</p>
                    <p className="text-xs text-gray-400">₹{item.price} · <span className={inventory[item.id] < 5 ? 'text-red-400' : 'text-gray-400'}>{inventory[item.id] || 0} in stock</span></p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => setQty(item.id, (items[item.id] || 0) - 1)}
                      className="w-7 h-7 rounded-lg bg-white border border-gray-200 text-gray-600 font-bold flex items-center justify-center active:scale-90">−</button>
                    <input type="number" min="0"
                      value={items[item.id] || ''}
                      placeholder="0"
                      onChange={e => setQty(item.id, parseInt(e.target.value) || 0)}
                      className="w-10 text-center border border-gray-200 rounded-lg py-1 text-sm font-bold bg-white focus:outline-none focus:ring-2 focus:ring-teal-400 [appearance:textfield]" />
                    <button onClick={() => setQty(item.id, (items[item.id] || 0) + 1)}
                      className="w-7 h-7 rounded-lg bg-teal-500 text-white font-bold flex items-center justify-center active:scale-90">+</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-4 border-t border-gray-100">
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 mb-3">
              {error.split('\n').map((line, i) => (
                <p key={i} className={`text-red-600 text-xs ${i === 0 ? 'font-semibold' : 'mt-0.5'}`}>{line}</p>
              ))}
            </div>
          )}
          {filledItems.length > 0 && (
            <div className="bg-teal-50 rounded-xl px-3 py-2 mb-3 flex justify-between items-center">
              <span className="text-sm text-teal-700 font-medium">{filledItems.length} items</span>
              <span className="font-bold text-teal-700">Total ₹{total}</span>
            </div>
          )}
          <button
            onClick={handleSubmit}
            disabled={submitting || filledItems.length === 0}
            className="w-full py-3.5 bg-teal-500 text-white rounded-xl font-bold text-sm active:scale-95 disabled:opacity-40"
          >
            {submitting ? '⏳ Saving...' : '✓ Save Past Sale to Sheet'}
          </button>
          <p className="text-xs text-gray-400 text-center mt-2">This adds to Google Sheets only. It does not change current inventory.</p>
        </div>
      </div>
    </div>
  );
}

// Group flat sheet rows into transactions
// Uses txId (column I) when available — falls back to time_payment for old rows
function buildTransactions(salesRows) {
  const txMap = {};
  const txOrder = [];
  salesRows.forEach(row => {
    const key = row.txId || `${row.time}_${row.paymentMethod}`;
    if (!txMap[key]) {
      txMap[key] = { time: row.time, paymentMethod: row.paymentMethod, items: [], total: 0 };
      txOrder.push(key);
    }
    txMap[key].items.push({ name: row.itemName, qty: row.qty, price: row.price, total: row.total });
    txMap[key].total += row.total;
  });
  return txOrder.map((k, i) => ({ ...txMap[k], txNum: i + 1 })).reverse();
}

export default function Reports() {
  const { state, dispatch } = useApp();
  const { todaysSales, today, isOnline, screenParam } = state;

  const [selectedDate, setSelectedDate] = useState(today);
  const [sheetRows, setSheetRows] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dataSource, setDataSource] = useState('');
  const [activeTab, setActiveTab] = useState(screenParam === 'transactions' ? 'transactions' : 'summary');
  const [showPastSale, setShowPastSale] = useState(false);

  // Clear the param after reading so navigating away and back resets to summary
  useEffect(() => {
    if (screenParam) dispatch({ type: 'SET_SCREEN', screen: 'reports', param: null });
  }, []);

  const fetchFromSheet = useCallback(async (date) => {
    if (!getAccessToken()) return false;
    setLoading(true);
    setError('');
    try {
      const rows = await readSalesByDate(SHEET_ID, date);
      setSheetRows(rows);
      setDataSource('sheet');
      setLoading(false);
      return true;
    } catch {
      setLoading(false);
      return false;
    }
  }, []);

  // Re-fetch whenever: date changes, go online, or a new sale lands (todaysSales.length)
  const todaysSalesCount = todaysSales.length;
  useEffect(() => {
    const load = async () => {
      setSheetRows(null);
      setError('');
      setDataSource('');

      if (!isOnline) {
        if (selectedDate === today) {
          setDataSource('local');
        } else {
          setError('You are offline. Connect to internet to view past reports.');
        }
        return;
      }

      if (!getAccessToken()) {
        if (selectedDate === today) {
          setDataSource('local');
          setError('Showing local data. Connect to Google Sheets in Settings for accurate data.');
        } else {
          setError('Connect to Google Sheets in Settings to view past reports.');
        }
        return;
      }

      const ok = await fetchFromSheet(selectedDate);
      if (!ok) {
        if (selectedDate === today) {
          setDataSource('local');
          setError('Could not reach Google Sheets. Showing local data.');
        } else {
          setError('Failed to load report. Check your connection.');
        }
      }
    };

    load();
  // todaysSalesCount triggers a re-fetch whenever a new sale is added today
  }, [selectedDate, today, isOnline, fetchFromSheet, todaysSalesCount]);

  const rows = useMemo(() => {
    if (dataSource === 'sheet' && sheetRows !== null) return sheetRows;
    if (dataSource === 'local') return localSalesToRows(todaysSales);
    return null;
  }, [dataSource, sheetRows, todaysSales]);

  const report = useMemo(() => rows ? buildReport(rows) : null, [rows]);
  const transactions = useMemo(() => rows ? buildTransactions(rows) : [], [rows]);

  const handleDateChange = (date) => {
    setSelectedDate(date);
  };

  const handleExportCSV = () => {
    if (!report) return;
    const headers = ['Item Name', 'Qty Sold', 'Unit Price (Rs)', 'Total (Rs)'];
    const rows = report.itemList.map(i => [i.name, i.qty, i.price, i.total]);
    const csv = [
      `Desi Mastaani Daily Report - ${selectedDate}`,
      '',
      headers.join(','),
      ...rows.map(r => r.join(',')),
      '',
      `Total Revenue,,,${report.totalRevenue}`,
      `Cash,,,${report.cashTotal}`,
      `Online,,,${report.onlineTotal}`,
    ].join('\n');

    const BOM = '﻿';
    const blob = new Blob([BOM + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `desi-mastaani-${selectedDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const dateLabel = new Date(selectedDate + 'T00:00:00').toLocaleDateString('en-IN', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });

  return (
    <div className="pb-24">
      {showPastSale && (
        <PastSaleModal
          onClose={() => setShowPastSale(false)}
          onSaved={(date) => {
            setShowPastSale(false);
            setSelectedDate(date);
            // Re-fetch that date from sheet to show the new entry
            fetchFromSheet(date).then(() => setDataSource('sheet'));
          }}
        />
      )}

      <div className="bg-gradient-to-br from-teal-500 to-cyan-600 px-4 pt-10 pb-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-white font-bold text-lg">Sales Report</h2>
            <p className="text-teal-100 text-xs mt-1">{dateLabel}</p>
          </div>
          <button
            onClick={() => setShowPastSale(true)}
            className="bg-white/20 text-white text-xs font-semibold px-3 py-2 rounded-xl active:scale-95"
          >
            + Past Sale
          </button>
        </div>
      </div>

      <div className="px-4 py-4 space-y-4">

        {/* Date Picker */}
        <div className="bg-white rounded-2xl shadow-sm p-4">
          <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-2">Select Date</label>
          <div className="flex gap-2 items-center">
            <input
              type="date"
              value={selectedDate}
              max={today}
              onChange={e => handleDateChange(e.target.value)}
              className="flex-1 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-400 bg-gray-50 text-sm"
            />
            <button
              onClick={() => handleDateChange(today)}
              className={`px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                selectedDate === today ? 'bg-teal-500 text-white' : 'bg-gray-100 text-gray-600'
              }`}
            >
              Today
            </button>
          </div>

          <div className="flex gap-2 mt-2">
            {[
              { label: 'Yesterday', days: 1 },
              { label: '2 days ago', days: 2 },
              { label: '7 days ago', days: 7 },
            ].map(({ label, days }) => {
              const d = new Date();
              d.setDate(d.getDate() - days);
              const dateStr = d.toISOString().slice(0, 10);
              return (
                <button
                  key={days}
                  onClick={() => handleDateChange(dateStr)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    selectedDate === dateStr ? 'bg-teal-100 text-teal-700' : 'bg-gray-100 text-gray-500'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Data source badge */}
        {dataSource && !loading && (
          <div className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium ${
            dataSource === 'sheet' ? 'bg-green-50 text-green-700' : 'bg-orange-50 text-orange-700'
          }`}>
            <span>{dataSource === 'sheet' ? '☁️ Live data from Google Sheets' : '📱 Local data (offline)'}</span>
          </div>
        )}

        {/* Warning/error */}
        {error && !loading && (
          <div className="bg-orange-50 border border-orange-200 rounded-2xl p-4">
            <p className="text-orange-700 text-sm">{error}</p>
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="bg-white rounded-2xl p-8 text-center shadow-sm">
            <p className="text-gray-400 text-sm">⏳ Loading from Google Sheets...</p>
          </div>
        )}

        {/* Tab toggle */}
        {!loading && report && (
          <div className="flex bg-gray-100 rounded-xl p-1">
            <button
              onClick={() => setActiveTab('summary')}
              className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all ${activeTab === 'summary' ? 'bg-white text-teal-600 shadow-sm' : 'text-gray-500'}`}
            >
              Summary
            </button>
            <button
              onClick={() => setActiveTab('transactions')}
              className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all ${activeTab === 'transactions' ? 'bg-white text-teal-600 shadow-sm' : 'text-gray-500'}`}
            >
              Transactions {transactions.length > 0 && `(${transactions.length})`}
            </button>
          </div>
        )}

        {/* Report */}
        {!loading && report && activeTab === 'summary' && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-teal-500 text-white rounded-2xl p-4 col-span-2">
                <p className="text-xs opacity-80">Total Revenue</p>
                <p className="text-3xl font-bold mt-1">₹{report.totalRevenue}</p>
                <p className="text-xs opacity-70 mt-1">{report.transactionCount} transactions · {report.totalItemsSold} items sold</p>
              </div>
              <div className="bg-green-500 text-white rounded-2xl p-4">
                <p className="text-xs opacity-80">💵 Cash</p>
                <p className="text-xl font-bold mt-1">₹{report.cashTotal}</p>
                <p className="text-xs opacity-70">{report.cashCount} sales</p>
              </div>
              <div className="bg-blue-500 text-white rounded-2xl p-4">
                <p className="text-xs opacity-80">📱 Online</p>
                <p className="text-xl font-bold mt-1">₹{report.onlineTotal}</p>
                <p className="text-xs opacity-70">{report.onlineCount} sales</p>
              </div>
            </div>

            {report.bestSeller && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-2xl p-4 flex items-center gap-3">
                <span className="text-2xl">🏆</span>
                <div>
                  <p className="text-xs text-yellow-700 font-medium">Best Seller</p>
                  <p className="font-bold text-yellow-800">{report.bestSeller.name}</p>
                  <p className="text-xs text-yellow-600">{report.bestSeller.qty} sold · ₹{report.bestSeller.total}</p>
                </div>
              </div>
            )}

            <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
              <div className="bg-gray-50 px-4 py-2 border-b border-gray-100">
                <h3 className="font-semibold text-gray-700 text-sm">Item Breakdown</h3>
              </div>
              {report.itemList.length === 0 ? (
                <p className="text-gray-400 text-sm text-center py-8">No sales recorded for this date</p>
              ) : (
                <div className="divide-y divide-gray-50">
                  <div className="px-4 py-2 grid grid-cols-4 text-xs text-gray-400 font-medium">
                    <span className="col-span-2">Item</span>
                    <span className="text-center">Qty</span>
                    <span className="text-right">Amount</span>
                  </div>
                  {report.itemList.map((item, i) => (
                    <div key={i} className="px-4 py-3 grid grid-cols-4 items-center">
                      <div className="col-span-2">
                        <p className="text-sm font-medium text-gray-800 leading-tight">{item.name}</p>
                        <p className="text-xs text-gray-400">₹{item.price} each</p>
                      </div>
                      <span className="text-center font-bold text-teal-600">{item.qty}</span>
                      <span className="text-right font-semibold text-gray-700">₹{item.total}</span>
                    </div>
                  ))}
                  <div className="px-4 py-3 grid grid-cols-4 bg-gray-50">
                    <span className="col-span-2 font-bold text-gray-700 text-sm">Total</span>
                    <span className="text-center font-bold text-teal-600">{report.totalItemsSold}</span>
                    <span className="text-right font-bold text-gray-800">₹{report.totalRevenue}</span>
                  </div>
                </div>
              )}
            </div>

            {report.itemList.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => window.print()}
                  className="py-3 rounded-xl bg-gray-100 text-gray-700 font-semibold text-sm active:scale-95"
                >
                  🖨️ Print
                </button>
                <button
                  onClick={handleExportCSV}
                  className="py-3 rounded-xl bg-teal-100 text-teal-700 font-semibold text-sm active:scale-95"
                >
                  📥 Export CSV
                </button>
              </div>
            )}
          </>
        )}

        {/* Transactions tab */}
        {!loading && report && activeTab === 'transactions' && (
          <>
            {transactions.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 text-center shadow-sm">
                <p className="text-gray-400 text-sm">No transactions for this date</p>
              </div>
            ) : (
              <div className="space-y-3">
                {transactions.map((tx, i) => (
                  <div key={i} className="bg-white rounded-2xl shadow-sm overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-3 bg-gray-50 border-b border-gray-100">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-gray-400">#{transactions.length - i}</span>
                        <span className="text-sm font-semibold text-gray-700">{tx.time}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${tx.paymentMethod === 'Cash' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'}`}>
                          {tx.paymentMethod === 'Cash' ? '💵 Cash' : '📱 Online'}
                        </span>
                      </div>
                      <span className="font-bold text-teal-600">₹{tx.total}</span>
                    </div>
                    <div className="divide-y divide-gray-50">
                      {tx.items.map((item, j) => (
                        <div key={j} className="px-4 py-2.5 flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium text-gray-800">{item.name}</p>
                            <p className="text-xs text-gray-400">₹{item.price} × {item.qty}</p>
                          </div>
                          <span className="text-sm font-semibold text-gray-700">₹{item.total}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        <div className="bg-blue-50 border border-blue-100 rounded-2xl p-4">
          <p className="text-blue-700 text-sm font-semibold mb-1">ℹ️ Stock carries forward automatically</p>
          <p className="text-blue-500 text-xs">Each day's report shows only that day's sales. Your inventory never resets — it continues from where you left off.</p>
        </div>

      </div>
    </div>
  );
}

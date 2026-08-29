import { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';

export default function PinLogin() {
  const { state, dispatch } = useApp();
  const [entered, setEntered] = useState('');
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);

  const handleKey = (digit) => {
    if (entered.length >= 4) return;
    const next = entered + digit;
    setEntered(next);
    if (next.length === 4) {
      setTimeout(() => verifyPin(next), 100);
    }
  };

  const verifyPin = (pin) => {
    if (pin === state.pin) {
      dispatch({ type: 'AUTHENTICATE' });
    } else {
      setShake(true);
      setError('Incorrect PIN. Try again.');
      setTimeout(() => {
        setEntered('');
        setShake(false);
        setError('');
      }, 1500);
    }
  };

  const handleClear = () => {
    setEntered(entered.slice(0, -1));
    setError('');
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key >= '0' && e.key <= '9') handleKey(e.key);
      if (e.key === 'Backspace') handleClear();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [entered]);

  const PadBtn = ({ label, onClick, className = '' }) => (
    <button
      onClick={onClick}
      className={`h-16 rounded-2xl text-xl font-semibold active:scale-95 transition-transform select-none ${className}`}
    >
      {label}
    </button>
  );

  return (
    <div className="min-h-dvh bg-gradient-to-br from-teal-500 to-cyan-600 flex flex-col items-center justify-center px-8">
      <div className="text-center mb-10">
        <div className="text-5xl mb-3">🍦</div>
        <h1 className="text-white text-2xl font-bold">Desi Mastaani</h1>
        <p className="text-teal-100 text-sm mt-1">Kulfi Inventory</p>
      </div>

      <div className={`bg-white rounded-3xl p-8 w-full max-w-xs shadow-2xl ${shake ? 'animate-bounce' : ''}`}>
        <p className="text-center text-gray-500 text-sm mb-6 font-medium">Enter PIN</p>

        <div className="flex justify-center gap-4 mb-8">
          {[0, 1, 2, 3].map(i => (
            <div
              key={i}
              className={`w-4 h-4 rounded-full transition-all duration-150 ${
                i < entered.length ? 'bg-teal-500 scale-110' : 'bg-gray-200'
              }`}
            />
          ))}
        </div>

        {error && (
          <p className="text-center text-red-500 text-sm mb-4 font-medium">{error}</p>
        )}

        <div className="grid grid-cols-3 gap-3">
          {['1','2','3','4','5','6','7','8','9'].map(d => (
            <PadBtn
              key={d}
              label={d}
              onClick={() => handleKey(d)}
              className="bg-gray-50 text-gray-800 hover:bg-gray-100"
            />
          ))}
          <PadBtn
            label="⌫"
            onClick={handleClear}
            className="bg-gray-50 text-gray-500 hover:bg-gray-100"
          />
          <PadBtn
            label="0"
            onClick={() => handleKey('0')}
            className="bg-gray-50 text-gray-800 hover:bg-gray-100"
          />
          <PadBtn
            label="✓"
            onClick={() => entered.length === 4 && verifyPin(entered)}
            className="bg-teal-500 text-white hover:bg-teal-600"
          />
        </div>
      </div>
    </div>
  );
}

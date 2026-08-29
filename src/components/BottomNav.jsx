import { useApp } from '../context/AppContext';

const tabs = [
  { id: 'dashboard', label: 'Home', icon: '🏠' },
  { id: 'sell', label: 'Sell', icon: '🛒' },
  { id: 'stock', label: 'Stock', icon: '📦' },
  { id: 'reports', label: 'Report', icon: '📊' },
  { id: 'settings', label: 'Settings', icon: '⚙️' },
];

export default function BottomNav() {
  const { state, dispatch } = useApp();
  const { currentScreen } = state;

  return (
    <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] bg-white border-t border-gray-100 z-40 shadow-lg">
      <div className="flex">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => dispatch({ type: 'SET_SCREEN', screen: tab.id })}
            className={`flex-1 flex flex-col items-center justify-center py-3 gap-0.5 transition-colors ${
              currentScreen === tab.id ? 'text-teal-500' : 'text-gray-400'
            }`}
          >
            <span className="text-xl leading-none">{tab.icon}</span>
            <span className="text-[10px] font-medium">{tab.label}</span>
            {currentScreen === tab.id && (
              <div className="w-1 h-1 rounded-full bg-teal-500 mt-0.5" />
            )}
          </button>
        ))}
      </div>
    </nav>
  );
}

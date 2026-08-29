import { useApp } from '../context/AppContext';

export default function Notifications() {
  const { state } = useApp();
  const { notifications } = state;

  if (notifications.length === 0) return null;

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 w-full max-w-[360px] px-4 pointer-events-none">
      {notifications.map(n => (
        <div
          key={n.id}
          className={`px-4 py-3 rounded-2xl text-white text-sm font-medium shadow-lg flex items-center gap-2 ${
            n.type === 'error' ? 'bg-red-500' : 'bg-gray-800'
          }`}
        >
          <span>{n.type === 'error' ? '❌' : '✅'}</span>
          {n.message}
        </div>
      ))}
    </div>
  );
}

import React, { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { Home, Calendar, Smile, Clock, Plus } from 'lucide-react';
import { QuickActionSheet } from './QuickActionSheet';

const NAV_ITEMS = [
  { to: '/', label: 'Início', icon: Home },
  { to: '/agenda', label: 'Agenda', icon: Calendar },
  { to: '/humor', label: 'Humor', icon: Smile },
  { to: '/historico', label: 'Histórico', icon: Clock },
];

export const AppShell: React.FC = () => {
  const [quickOpen, setQuickOpen] = useState(false);

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col bg-slate-50 pb-24 dark:bg-slate-950">
      <main className="flex-1 px-4 pt-5">
        <Outlet />
      </main>

      <button
        onClick={() => setQuickOpen(true)}
        aria-label="Novo registro rápido"
        className="fixed bottom-20 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-petrol-700 text-white shadow-lg shadow-petrol-700/30 transition hover:bg-petrol-800 active:scale-95"
      >
        <Plus className="h-7 w-7" />
      </button>

      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-md items-center justify-around py-2">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 rounded-xl px-4 py-1.5 text-xs font-medium transition ${
                  isActive
                    ? 'text-petrol-700 dark:text-petrol-100'
                    : 'text-slate-400 hover:text-slate-600 dark:text-slate-500'
                }`
              }
            >
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      <QuickActionSheet isOpen={quickOpen} onClose={() => setQuickOpen(false)} />
    </div>
  );
};
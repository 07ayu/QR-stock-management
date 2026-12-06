import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Boxes,
  ShoppingCart,
  Receipt,
  Users,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { isOwner } from '../../types';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const { user, role } = useAuth();
  const owner = isOwner(role);

  const navItems = owner
    ? [
        { to: '/', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/sales', label: 'Sell', icon: ShoppingCart },
        { to: '/inventory', label: 'Stock', icon: Boxes },
        { to: '/invoices', label: 'Bills', icon: Receipt },
        { to: '/users', label: 'Staff', icon: Users },
      ]
    : [
        { to: '/sales', label: 'Sell', icon: ShoppingCart },
        { to: '/inventory', label: 'Stock', icon: Boxes },
        { to: '/invoices', label: 'Bills', icon: Receipt },
      ];

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-60 bg-[#0B0F19] text-white flex flex-col transition-transform duration-200 ease-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } border-r border-slate-800/80`}
      >
        <div className="h-14 flex items-center px-5 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-white text-xs">
              SM
            </div>
            <span className="font-semibold text-sm text-white tracking-tight">
              Stock Manager
            </span>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800/80">
          <div className="px-2 py-1.5">
            <div className="text-xs text-slate-200 font-medium truncate">
              {user?.name || 'User'}
            </div>
            <div className="text-[11px] text-slate-400">
              {owner ? 'Owner' : 'Sales Staff'}
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};

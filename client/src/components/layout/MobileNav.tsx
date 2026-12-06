import React from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Boxes, QrCode, ShoppingCart, Receipt } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { isOwner } from '../../types';

interface MobileNavProps {
  onOpenQrScanner: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({ onOpenQrScanner }) => {
  const { role } = useAuth();
  const owner = isOwner(role);

  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-md border-t border-slate-200/90 z-30 px-1.5 sm:px-2 py-1 shadow-lg pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <div className="flex items-center justify-around gap-0.5">
        {owner ? (
          <>
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `min-w-0 flex flex-col items-center py-1 px-1.5 sm:px-2.5 rounded-lg text-[10px] font-medium transition-all ${
                  isActive ? 'text-blue-600 font-semibold' : 'text-slate-500 hover:text-slate-800'
                }`
              }
            >
              <LayoutDashboard className="w-5 h-5 mb-0.5 shrink-0" />
              <span className="truncate">Dashboard</span>
            </NavLink>

            <NavLink
              to="/inventory"
              className={({ isActive }) =>
                `min-w-0 flex flex-col items-center py-1 px-1.5 sm:px-2.5 rounded-lg text-[10px] font-medium transition-all ${
                  isActive ? 'text-blue-600 font-semibold' : 'text-slate-500 hover:text-slate-800'
                }`
              }
            >
              <Boxes className="w-5 h-5 mb-0.5 shrink-0" />
              <span className="truncate">Stock</span>
            </NavLink>

            <button
              type="button"
              onClick={onOpenQrScanner}
              className="-mt-5 w-12 h-12 shrink-0 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-lg ring-4 ring-white active:scale-95 transition-transform"
              aria-label="Scan QR"
            >
              <QrCode className="w-6 h-6" />
            </button>

            <NavLink
              to="/sales"
              className={({ isActive }) =>
                `min-w-0 flex flex-col items-center py-1 px-1.5 sm:px-2.5 rounded-lg text-[10px] font-medium transition-all ${
                  isActive ? 'text-blue-600 font-semibold' : 'text-slate-500 hover:text-slate-800'
                }`
              }
            >
              <ShoppingCart className="w-5 h-5 mb-0.5 shrink-0" />
              <span className="truncate">Sell</span>
            </NavLink>

            <NavLink
              to="/invoices"
              className={({ isActive }) =>
                `min-w-0 flex flex-col items-center py-1 px-1.5 sm:px-2.5 rounded-lg text-[10px] font-medium transition-all ${
                  isActive ? 'text-blue-600 font-semibold' : 'text-slate-500 hover:text-slate-800'
                }`
              }
            >
              <Receipt className="w-5 h-5 mb-0.5 shrink-0" />
              <span className="truncate">Bills</span>
            </NavLink>
          </>
        ) : (
          <>
            <NavLink
              to="/sales"
              className={({ isActive }) =>
                `flex flex-col items-center py-1 px-3 rounded-lg text-[11px] font-medium transition-all ${
                  isActive ? 'text-blue-600 font-semibold' : 'text-slate-500 hover:text-slate-800'
                }`
              }
            >
              <ShoppingCart className="w-5 h-5 mb-0.5" />
              <span>Sell</span>
            </NavLink>

            <button
              type="button"
              onClick={onOpenQrScanner}
              className="-mt-5 w-12 h-12 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-lg ring-4 ring-white active:scale-95 transition-transform"
              aria-label="Scan QR"
            >
              <QrCode className="w-6 h-6" />
            </button>

            <NavLink
              to="/inventory"
              className={({ isActive }) =>
                `flex flex-col items-center py-1 px-3 rounded-lg text-[11px] font-medium transition-all ${
                  isActive ? 'text-blue-600 font-semibold' : 'text-slate-500 hover:text-slate-800'
                }`
              }
            >
              <Boxes className="w-5 h-5 mb-0.5" />
              <span>Stock</span>
            </NavLink>

            <NavLink
              to="/invoices"
              className={({ isActive }) =>
                `flex flex-col items-center py-1 px-3 rounded-lg text-[11px] font-medium transition-all ${
                  isActive ? 'text-blue-600 font-semibold' : 'text-slate-500 hover:text-slate-800'
                }`
              }
            >
              <Receipt className="w-5 h-5 mb-0.5" />
              <span>Bills</span>
            </NavLink>
          </>
        )}
      </div>
    </nav>
  );
};

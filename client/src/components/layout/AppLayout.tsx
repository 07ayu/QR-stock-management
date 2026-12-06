import React, { useState } from 'react';
import { Outlet, Link, useNavigate } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { MobileNav } from './MobileNav';
import { DemoBanner } from '../ui/FeedbackStates';
import { QrScannerModal } from '../qr/QrScannerModal';
import { Modal } from '../ui/Modal';
import { Badge } from '../ui/Badge';
import { inventoryService } from '../../services/inventoryService';
import type { InventoryItem } from '../../types';
import { AlertCircle, ArrowRight, ShoppingCart } from 'lucide-react';

interface ScannedLookupItem extends InventoryItem {
  canBeSold?: boolean;
  cannotBeSoldReason?: string | null;
}

export const AppLayout: React.FC = () => {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [scannedResult, setScannedResult] = useState<{
    qr: string;
    item: ScannedLookupItem | null;
  } | null>(null);

  const handleGlobalScanSuccess = async (qr: string) => {
    const item = await inventoryService.lookupItemByQr(qr);
    setScannedResult({ qr, item });
  };

  return (
    <div className="min-h-dvh bg-slate-50/70 flex flex-col antialiased text-slate-800 selection:bg-blue-100 selection:text-blue-900">
      {/* Top Demo Notice & Network Status Banner */}
      <DemoBanner />

      <div className="flex flex-1 min-w-0">
        {/* Sidebar */}
        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col lg:pl-60 min-w-0 pb-24 lg:pb-8">
          <Header onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} />

          <main className="flex-1 min-w-0 p-3 sm:p-4 lg:p-8 max-w-7xl w-full mx-auto">
            <Outlet />
          </main>
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <MobileNav onOpenQrScanner={() => setQrModalOpen(true)} />

      {/* Global QR Scanner Modal */}
      <QrScannerModal
        isOpen={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        onScanSuccess={handleGlobalScanSuccess}
        title="Scan Item QR"
        description="Point your camera at the item's QR sticker"
      />

      {/* Scanned Item Inspection Result Modal */}
      {scannedResult && (
        <Modal
          isOpen={true}
          onClose={() => setScannedResult(null)}
          title={scannedResult.item ? 'Item Details' : 'Tag Not Found'}
          subtitle={scannedResult.qr}
        >
          {scannedResult.item ? (
            <div className="space-y-4">
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200/90 space-y-2 text-xs">
                <div className="flex justify-between gap-3 py-1 border-b border-slate-200/70">
                  <span className="text-slate-500 shrink-0">Product</span>
                  <span className="font-semibold text-slate-900 text-right min-w-0 break-words">
                    {scannedResult.item.productName}
                  </span>
                </div>
                {(scannedResult.item.size || scannedResult.item.color) && (
                  <div className="flex justify-between gap-3 py-1 border-b border-slate-200/70">
                    <span className="text-slate-500 shrink-0">Size & Colour</span>
                    <span className="font-medium text-slate-900 text-right min-w-0 break-words">
                      {[scannedResult.item.size, scannedResult.item.color].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                )}
                {scannedResult.item.sellingPriceAtReceipt !== undefined && (
                  <div className="flex justify-between gap-3 py-1 border-b border-slate-200/70">
                    <span className="text-slate-500 shrink-0">Price</span>
                    <span className="font-bold font-mono text-slate-900 shrink-0">
                      ₹{Number(scannedResult.item.sellingPriceAtReceipt).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-3 py-1 border-b border-slate-200/70">
                  <span className="text-slate-500 shrink-0">Location</span>
                  <Badge variant={scannedResult.item.location === 'store' ? 'info' : 'warning'}>
                    {scannedResult.item.location === 'store' ? 'Store' : 'Godown'}
                  </Badge>
                </div>
                <div className="flex justify-between items-center gap-3 py-1">
                  <span className="text-slate-500 shrink-0">Status</span>
                  <Badge
                    variant={
                      scannedResult.item.canBeSold
                        ? 'success'
                        : scannedResult.item.status === 'sold'
                        ? 'danger'
                        : 'warning'
                    }
                  >
                    {scannedResult.item.canBeSold
                      ? 'Ready to Sell'
                      : scannedResult.item.status === 'sold'
                      ? 'Already Sold'
                      : scannedResult.item.location === 'godown'
                      ? 'In Godown — Ask Owner'
                      : (scannedResult.item.status || 'Unavailable').toUpperCase()}
                  </Badge>
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setScannedResult(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Close
                </button>
                <Link
                  to="/inventory"
                  onClick={() => setScannedResult(null)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-medium transition-colors"
                >
                  <span>View Stock</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                {scannedResult.item.canBeSold && (
                  <button
                    type="button"
                    onClick={() => {
                      const code = scannedResult.item?.qrCode || scannedResult.qr;
                      setScannedResult(null);
                      navigate('/sales', { state: { addItemCode: code } });
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition-colors"
                  >
                    <ShoppingCart className="w-4 h-4" />
                    <span>Add to Sale</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-semibold text-rose-950">Tag not found</h4>
                  <p className="text-xs text-rose-700 mt-0.5">
                    Code <strong className="font-mono">{scannedResult.qr}</strong> was not found in stock.
                  </p>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setScannedResult(null)}
                  className="px-4 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
};

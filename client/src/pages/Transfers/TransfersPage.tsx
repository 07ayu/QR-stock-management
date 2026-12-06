import React, { useState, useMemo, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRightLeft,
  Search,
  Store,
  Warehouse,
  CheckCircle2,
  AlertCircle,
  History,
  ArrowRight,
  Camera,
} from 'lucide-react';
import { inventoryService } from '../../services/inventoryService';
import { productService } from '../../services/productService';
import { locationService } from '../../services/locationService';
import { isOwner } from '../../types';
import { Card, CardHeader, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { LoadingState, EmptyState } from '../../components/ui/FeedbackStates';
import { QrScannerModal, type ScanFeedback } from '../../components/qr/QrScannerModal';
import { useAuth } from '../../hooks/useAuth';

export interface TransfersPageProps {
  embedded?: boolean;
}

export const TransfersPage: React.FC<TransfersPageProps> = ({ embedded = false }) => {
  const { role } = useAuth();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [direction, setDirection] = useState<'to_store' | 'to_godown'>('to_store');
  const [moveQtyMap, setMoveQtyMap] = useState<Record<string, number>>({});
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scanMovedCount, setScanMovedCount] = useState(0);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canTransfer = isOwner(role);

  const { data: locations = [] } = useQuery({
    queryKey: ['locations'],
    queryFn: () => locationService.getLocations(),
  });

  const { data: stockSummaries = [], isLoading: isSummariesLoading } = useQuery({
    queryKey: ['stockSummaries'],
    queryFn: () => inventoryService.getStockSummaries(),
  });

  const { data: products = [] } = useQuery({
    queryKey: ['products'],
    queryFn: () => productService.getProducts(),
  });

  const { data: historyData, isLoading: isHistoryLoading } = useQuery({
    queryKey: ['transferHistory'],
    queryFn: () => inventoryService.getTransferHistory(),
    enabled: canTransfer,
  });

  const storeLocation = locations.find(l => l.type === 'STORE');
  const godownLocation = locations.find(l => l.type === 'GODOWN');

  const productsById = useMemo(() => {
    const map = new Map<string, { size?: string | null; color?: string | null }>();
    for (const p of products) {
      map.set(p.id, { size: p.size, color: p.color });
    }
    return map;
  }, [products]);

  const bulkTransferMutation = useMutation({
    mutationFn: async ({
      productId,
      productName,
      quantity,
      dir,
    }: {
      productId: string;
      productName: string;
      quantity: number;
      dir: 'to_store' | 'to_godown';
    }) => {
      const source = dir === 'to_store' ? godownLocation : storeLocation;
      const dest = dir === 'to_store' ? storeLocation : godownLocation;
      if (!source || !dest) {
        throw new Error('Store or Godown location is missing.');
      }
      const res = await inventoryService.bulkTransferByProduct({
        productId,
        sourceLocationId: source.id,
        destinationLocationId: dest.id,
        quantity,
      });
      return { res, productName, dir };
    },
    onSuccess: ({ res, productName, dir }) => {
      queryClient.invalidateQueries({ queryKey: ['inventoryItems'] });
      queryClient.invalidateQueries({ queryKey: ['stockSummaries'] });
      queryClient.invalidateQueries({ queryKey: ['transferHistory'] });
      const targetName = dir === 'to_store' ? 'Store' : 'Godown';
      setSuccessMsg(`Moved ${res.movedCount} × ${productName} to ${targetName}.`);
      setErrorMsg(null);
      setTimeout(() => setSuccessMsg(null), 4500);
    },
    onError: (err: unknown) => {
      setErrorMsg(err instanceof Error ? err.message : 'Transfer failed');
      setTimeout(() => setErrorMsg(null), 5000);
    },
  });

  const handleScanToMove = useCallback(
    async (decodedText: string): Promise<ScanFeedback> => {
      const clean = decodedText.trim().toUpperCase();
      if (!clean) return { ok: false, message: 'Scan a valid tag' };

      const targetDir = direction;
      const targetLoc = targetDir === 'to_store' ? storeLocation : godownLocation;
      const targetLabel = targetDir === 'to_store' ? 'Store' : 'Godown';

      if (!targetLoc) {
        return { ok: false, message: `${targetLabel} location not configured` };
      }

      try {
        const item = await inventoryService.lookupItemByQr(clean);
        if (!item) return { ok: false, message: 'Tag not found' };

        const status = (item.status || '').toLowerCase();
        if (status !== 'available') {
          return {
            ok: false,
            message: status === 'sold' ? 'Already sold' : 'Item is unavailable',
          };
        }

        const currentLoc = (item.location || '').toLowerCase();
        if (
          (targetDir === 'to_store' && currentLoc === 'store') ||
          (targetDir === 'to_godown' && currentLoc === 'godown')
        ) {
          return { ok: false, message: `Already in ${targetLabel}` };
        }

        await inventoryService.transferItem(item.id, targetLoc.id);
        setScanMovedCount(c => c + 1);
        queryClient.invalidateQueries({ queryKey: ['inventoryItems'] });
        queryClient.invalidateQueries({ queryKey: ['stockSummaries'] });
        queryClient.invalidateQueries({ queryKey: ['transferHistory'] });
        return {
          ok: true,
          message: `Moved ${item.productName || clean} to ${targetLabel}`,
        };
      } catch (err: unknown) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Could not move item',
        };
      }
    },
    [direction, storeLocation, godownLocation, queryClient],
  );

  const totalStoreStock = stockSummaries.reduce((sum, s) => sum + Number(s.storeQty || 0), 0);
  const totalGodownStock = stockSummaries.reduce((sum, s) => sum + Number(s.godownQty || 0), 0);

  const transferableProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return stockSummaries
      .filter(s => {
        const sourceQty = direction === 'to_store' ? s.godownQty : s.storeQty;
        if (sourceQty <= 0) return false;
        if (!q) return true;
        const meta = productsById.get(s.productId);
        return (
          s.productName.toLowerCase().includes(q) ||
          s.sku.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          (meta?.size && meta.size.toLowerCase().includes(q)) ||
          (meta?.color && meta.color.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        // Put Store-empty items first when refilling from Godown
        if (direction === 'to_store') {
          const aEmpty = a.storeQty === 0 ? 0 : 1;
          const bEmpty = b.storeQty === 0 ? 0 : 1;
          if (aEmpty !== bEmpty) return aEmpty - bEmpty;
        }
        return a.productName.localeCompare(b.productName);
      });
  }, [stockSummaries, direction, searchTerm, productsById]);

  const getSelectedQty = (productId: string, maxQty: number) => {
    const stored = moveQtyMap[productId];
    if (!stored || stored < 1) return Math.min(5, maxQty);
    return Math.min(stored, maxQty);
  };

  if (!canTransfer) {
    return (
      <div className="p-6">
        <EmptyState
          title="Owner Only"
          description="Only owners can move stock between Store and Godown."
        />
      </div>
    );
  }

  return (
    <div className={embedded ? 'space-y-4' : 'space-y-6'}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {!embedded ? (
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Move Stock
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Move batches by quantity or scan QR tags to move between Godown and Store.
            </p>
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Move batches by quantity or scan QR tags to move between Godown and Store.
          </p>
        )}

        <Button
          size="sm"
          onClick={() => {
            setScanMovedCount(0);
            setIsScannerOpen(true);
          }}
          icon={<Camera className="w-4 h-4" />}
          className="min-h-[42px] sm:min-h-[36px] shrink-0"
        >
          Scan to {direction === 'to_store' ? 'Move to Store' : 'Move to Godown'}
        </Button>
      </div>

      {successMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Summary Chips */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600 shrink-0">
            <Warehouse className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500 font-medium">In Godown</div>
            <div className="text-base sm:text-lg font-bold font-mono text-slate-900">
              {totalGodownStock} pcs
            </div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600 shrink-0">
            <Store className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500 font-medium">In Store</div>
            <div className="text-base sm:text-lg font-bold font-mono text-slate-900">
              {totalStoreStock} pcs
            </div>
          </div>
        </div>
      </div>

      {/* Direction Switcher & Search */}
      <div className="flex flex-col sm:flex-row gap-3 bg-white p-3.5 rounded-xl border border-slate-200 items-stretch sm:items-center justify-between">
        <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg text-xs font-semibold w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setDirection('to_store')}
            className={`min-w-0 flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-md transition ${
              direction === 'to_store'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Warehouse className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span className="truncate">Godown → Store</span>
          </button>
          <button
            type="button"
            onClick={() => setDirection('to_godown')}
            className={`min-w-0 flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-md transition ${
              direction === 'to_godown'
                ? 'bg-white text-amber-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Store className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span className="truncate">Store → Godown</span>
          </button>
        </div>

        <div className="relative w-full sm:w-auto sm:min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search product, size, or SKU..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
          />
        </div>
      </div>

      {/* Bulk Move by Product */}
      <Card>
        <CardHeader
          title={
            direction === 'to_store'
              ? `Ready in Godown (${transferableProducts.length})`
              : `In Store (${transferableProducts.length})`
          }
          subtitle="Choose quantity to move in one tap"
        />
        <CardContent className="p-0">
          {isSummariesLoading ? (
            <LoadingState message="Loading stock..." />
          ) : transferableProducts.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title={
                  direction === 'to_store' ? 'Nothing waiting in Godown' : 'Nothing to move back'
                }
                description={
                  direction === 'to_store'
                    ? 'All available stock is already in Store or not added yet.'
                    : 'No available Store items found for that search.'
                }
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {transferableProducts.map(s => {
                const meta = productsById.get(s.productId);
                const sourceQty = direction === 'to_store' ? s.godownQty : s.storeQty;
                const qty = getSelectedQty(s.productId, sourceQty);
                const needsRefill = direction === 'to_store' && s.storeQty === 0 && s.godownQty > 0;
                const isMovingThis =
                  bulkTransferMutation.isPending &&
                  bulkTransferMutation.variables?.productId === s.productId;

                return (
                  <div
                    key={s.productId}
                    className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-semibold text-slate-900 break-words">
                          {s.productName}
                        </h4>
                        {needsRefill && (
                          <Badge variant="warning">Needs Refill</Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono break-all">{s.sku}</span>
                        {(meta?.size || meta?.color) && (
                          <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-medium">
                            {[meta.size, meta.color].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                          <Warehouse className="w-3 h-3" />
                          {s.godownQty} Godown
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 font-semibold">
                          <Store className="w-3 h-3" />
                          {s.storeQty} Store
                        </span>
                      </div>
                    </div>

                    {/* Quantity Controls + Move Button */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-[11px] font-semibold">
                        {[1, 5, 10].map(preset =>
                          sourceQty >= preset ? (
                            <button
                              key={preset}
                              type="button"
                              onClick={() =>
                                setMoveQtyMap(prev => ({ ...prev, [s.productId]: preset }))
                              }
                              className={`px-2 py-1 rounded transition ${
                                qty === preset
                                  ? 'bg-white text-blue-700 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {preset}
                            </button>
                          ) : null,
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setMoveQtyMap(prev => ({ ...prev, [s.productId]: sourceQty }))
                          }
                          className={`px-2 py-1 rounded transition ${
                            qty === sourceQty
                              ? 'bg-white text-blue-700 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          All ({sourceQty})
                        </button>
                      </div>

                      <input
                        type="number"
                        min={1}
                        max={sourceQty}
                        value={qty}
                        onChange={(e) => {
                          const parsed = parseInt(e.target.value, 10) || 1;
                          setMoveQtyMap(prev => ({
                            ...prev,
                            [s.productId]: Math.max(1, Math.min(sourceQty, parsed)),
                          }));
                        }}
                        aria-label={`Quantity to move for ${s.productName}`}
                        className="w-16 px-2 py-1.5 text-xs text-center font-mono font-bold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />

                      <Button
                        size="sm"
                        variant="primary"
                        loading={isMovingThis}
                        disabled={bulkTransferMutation.isPending}
                        onClick={() =>
                          bulkTransferMutation.mutate({
                            productId: s.productId,
                            productName: s.productName,
                            quantity: qty,
                            dir: direction,
                          })
                        }
                        icon={<ArrowRightLeft className="w-3.5 h-3.5" />}
                        className="min-h-[38px]"
                      >
                        Move {qty} to {direction === 'to_store' ? 'Store' : 'Godown'}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Persistent Transfer History (OWNER only) */}
      <Card>
        <CardHeader
          title="Transfer History"
          action={
            <div className="flex items-center gap-1 text-xs text-slate-500 font-medium">
              <History className="w-3.5 h-3.5 text-slate-400" />
              <span>{historyData?.total || 0}</span>
            </div>
          }
        />
        <CardContent className="p-0">
          {isHistoryLoading ? (
            <LoadingState message="Loading history..." />
          ) : !historyData || historyData.transfers.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No transfers yet"
                description="Past movements between Store and Godown will appear here."
              />
            </div>
          ) : (
            <>
              {/* Mobile History Cards (< md) */}
              <div className="md:hidden divide-y divide-slate-100">
                {historyData.transfers.map(t => (
                  <div key={t.id} className="p-4 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-blue-700 break-all">
                        {t.inventoryItem?.itemCode || '—'}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {new Date(t.transferredAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 break-words">
                        {t.inventoryItem?.product?.name || 'Product'}
                      </div>
                      {(t.inventoryItem?.product?.size || t.inventoryItem?.product?.color) && (
                        <div className="text-[11px] text-slate-500">
                          {[t.inventoryItem?.product?.size, t.inventoryItem?.product?.color]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-1.5">
                        <Badge variant={t.sourceLocation?.type === 'STORE' ? 'info' : 'warning'}>
                          {t.sourceLocation?.type === 'STORE' ? 'Store' : 'Godown'}
                        </Badge>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <Badge
                          variant={t.destinationLocation?.type === 'STORE' ? 'info' : 'warning'}
                        >
                          {t.destinationLocation?.type === 'STORE' ? 'Store' : 'Godown'}
                        </Badge>
                      </div>
                      <span className="text-[11px] text-slate-500">
                        By {t.transferredByUser?.fullName || t.transferredByUser?.email || 'Owner'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop History Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Item Code</th>
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-4">From</th>
                      <th className="py-3 px-4 text-center"></th>
                      <th className="py-3 px-4">To</th>
                      <th className="py-3 px-4">By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {historyData.transfers.map(t => (
                      <tr key={t.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                          {new Date(t.transferredAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold text-blue-700">
                          {t.inventoryItem?.itemCode || '—'}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">
                            {t.inventoryItem?.product?.name || 'Product'}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {t.inventoryItem?.product?.sku || ''}
                            {(t.inventoryItem?.product?.size || t.inventoryItem?.product?.color) && (
                              <span className="font-sans text-slate-600 ml-1">
                                (
                                {[t.inventoryItem.product.size, t.inventoryItem.product.color]
                                  .filter(Boolean)
                                  .join(' · ')}
                                )
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant={t.sourceLocation?.type === 'STORE' ? 'info' : 'warning'}>
                            {t.sourceLocation?.type === 'STORE' ? 'Store' : 'Godown'}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-center text-slate-400">
                          <ArrowRight className="w-4 h-4 mx-auto text-slate-400" />
                        </td>
                        <td className="py-3 px-4">
                          <Badge
                            variant={t.destinationLocation?.type === 'STORE' ? 'info' : 'warning'}
                          >
                            {t.destinationLocation?.type === 'STORE' ? 'Store' : 'Godown'}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-800">
                          {t.transferredByUser?.fullName || t.transferredByUser?.email || 'Owner'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Continuous Scan-to-Move QR Scanner */}
      <QrScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScanSuccess={handleScanToMove}
        continuous={true}
        doneLabel={`Done (${scanMovedCount} moved)`}
        title={direction === 'to_store' ? 'Scan to Move → Store' : 'Scan to Move → Godown'}
        description={`Scan item tags to move them directly to ${
          direction === 'to_store' ? 'Store' : 'Godown'
        }`}
      />
    </div>
  );
};

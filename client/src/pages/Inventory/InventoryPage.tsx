import React, { useState, useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  QrCode, 
  Store, 
  Warehouse, 
  Search, 
  Plus, 
  CheckCircle2, 
  AlertCircle,
  Eye,
  Printer,
  ArrowRightLeft,
  Boxes,
  ShoppingCart,
  Package
} from 'lucide-react';
import { inventoryService, type ReceiveBatchResponse } from '../../services/inventoryService';
import { productService } from '../../services/productService';
import { locationService } from '../../services/locationService';
import type { LocationType } from '../../types';
import { isOwner } from '../../types';
import { Card, CardHeader, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { LoadingState, EmptyState } from '../../components/ui/FeedbackStates';
import { QrScannerModal } from '../../components/qr/QrScannerModal';
import { PrintableStickerModal, type StickerItem } from '../../components/qr/PrintableStickerModal';
import { ProductsPage } from '../Products/ProductsPage';
import { TransfersPage } from '../Transfers/TransfersPage';
import { useAuth } from '../../hooks/useAuth';

type StockTab = 'summary' | 'products' | 'transfers' | 'items';

export const InventoryPage: React.FC = () => {
  const { role } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [selectedLocation, setSelectedLocation] = useState<'all' | LocationType>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [staffScanError, setStaffScanError] = useState<string | null>(null);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [printingProductId, setPrintingProductId] = useState<string | null>(null);
  const [stickerNotice, setStickerNotice] = useState<string | null>(null);

  const rawTab = searchParams.get('tab');
  const activeTab: StockTab =
    rawTab === 'products' || rawTab === 'transfers' || rawTab === 'items' ? rawTab : 'summary';
  const autoOpenProductAdd = activeTab === 'products' && searchParams.get('action') === 'add-product';

  const setActiveTab = useCallback(
    (tab: StockTab) => {
      setSearchParams(tab === 'summary' ? {} : { tab }, { replace: true });
    },
    [setSearchParams],
  );
  
  // Modals
  const [isReceiveModalOpen, setIsReceiveModalOpen] = useState(false);
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);
  const [selectedItemDetail, setSelectedItemDetail] = useState<any | null>(null);
  const [stickerPrintItems, setStickerPrintItems] = useState<StickerItem[] | null>(null);
  const [lastBatchStickers, setLastBatchStickers] = useState<StickerItem[] | null>(null);

  const canManage = isOwner(role);

  // Form State for Receiving Physical Units
  const [receiveForm, setReceiveForm] = useState(() => ({
    productId: '',
    locationId: '',
    quantity: 5,
    unitPurchaseCost: '' as string | number,
  }));
  const [receiveError, setReceiveError] = useState<string | null>(null);
  const [receiveSuccess, setReceiveSuccess] = useState<string | null>(null);

  // Queries
  const { data: stockSummaries = [], isLoading: isLoadingSummaries } = useQuery({
    queryKey: ['stockSummaries'],
    queryFn: () => inventoryService.getStockSummaries()
  });

  const { data: inventoryItems = [], isLoading: isLoadingItems } = useQuery({
    queryKey: ['inventoryItems'],
    queryFn: () => inventoryService.getInventoryItems()
  });

  const { data: products = [] } = useQuery({
    queryKey: ['products'],
    queryFn: () => productService.getProducts()
  });

  const { data: locations = [] } = useQuery({
    queryKey: ['locations'],
    queryFn: () => locationService.getLocations()
  });

  // Receive stock mutation
  const receiveMutation = useMutation({
    mutationFn: async (formData: typeof receiveForm) => {
      if (!formData.productId) throw new Error('Please select a product.');
      if (!formData.locationId) throw new Error('Please select a location.');
      if (formData.quantity < 1) throw new Error('Quantity must be at least 1.');
      const cost = Number(formData.unitPurchaseCost);
      if (formData.unitPurchaseCost === '' || isNaN(cost) || cost < 0) {
        throw new Error('Please enter a valid cost price.');
      }
      const product = products.find(p => p.id === formData.productId);
      const sellingPrice = Number(product?.unitPrice || 0);
      if (sellingPrice <= 0) {
        throw new Error('Selected product has no valid selling price.');
      }

      return inventoryService.receiveBatch({
        productId: formData.productId,
        locationId: formData.locationId,
        quantity: formData.quantity,
        unitPurchaseCost: cost,
        unitSellingPrice: sellingPrice,
      });
    },
    onSuccess: (data: ReceiveBatchResponse) => {
      queryClient.invalidateQueries({ queryKey: ['inventoryItems'] });
      queryClient.invalidateQueries({ queryKey: ['stockSummaries'] });
      setIsReceiveModalOpen(false);

      const stickers: StickerItem[] = data.items.map(i => ({
        id: i.id,
        itemCode: i.itemCode,
        productName: data.product.name,
        sku: data.product.sku,
        size: data.product.size,
        color: data.product.color,
        sellingPrice: data.receivingRecord.unitSellingPrice,
      }));
      setLastBatchStickers(stickers);
      setReceiveSuccess(`Added ${data.items.length} items to stock.`);
      setReceiveError(null);
    },
    onError: (err: any) => {
      setReceiveError(err.message || 'Failed to add stock');
    }
  });

  // Quick transfer mutation
  const transferMutation = useMutation({
    mutationFn: async ({ itemId, destLocationId }: { itemId: string; destLocationId: string }) => {
      return inventoryService.transferItem(itemId, destLocationId);
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['inventoryItems'] });
      queryClient.invalidateQueries({ queryKey: ['stockSummaries'] });
      setReceiveSuccess(`Item ${res.itemCode} transferred to ${res.currentLocation?.name || 'new location'}.`);
      setTimeout(() => setReceiveSuccess(null), 4000);
      setSelectedItemDetail(null);
    },
    onError: (err: any) => {
      alert(`Transfer failed: ${err.message || 'Error occurred'}`);
    }
  });

  // Filtering
  const filteredItems = inventoryItems.filter(item => {
    const matchesLoc = selectedLocation === 'all' || item.location === selectedLocation;
    const matchesQuery = 
      item.qrCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.productName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.size && item.size.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (item.color && item.color.toLowerCase().includes(searchTerm.toLowerCase()));
    return matchesLoc && matchesQuery;
  });

  const productsById = useMemo(() => {
    const map = new Map<string, { size?: string | null; color?: string | null }>();
    for (const p of products) {
      map.set(p.id, { size: p.size, color: p.color });
    }
    return map;
  }, [products]);

  const filteredSummaries = stockSummaries.filter(summary => {
    const q = searchTerm.toLowerCase();
    if (!q) return true;
    const meta = productsById.get(summary.productId);
    return (
      summary.productName.toLowerCase().includes(q) ||
      (canManage && summary.sku.toLowerCase().includes(q)) ||
      (meta?.size && meta.size.toLowerCase().includes(q)) ||
      (meta?.color && meta.color.toLowerCase().includes(q)) ||
      (summary.category && summary.category.toLowerCase().includes(q))
    );
  });

  // Handle scanned QR
  const handleQrDetected = async (scannedQr: string) => {
    setStaffScanError(null);
    const lookup = await inventoryService.lookupItemByQr(scannedQr);
    if (lookup) {
      setSelectedItemDetail(lookup);
    } else if (canManage) {
      setSearchTerm(scannedQr);
      setActiveTab('items');
    } else {
      setStaffScanError('Tag not found');
    }
  };

  // When opening the receive modal, set default product & location
  const handleOpenReceive = useCallback(
    (presetProductId?: string) => {
      const defaultProduct = products[0];
      const godownLocation = locations.find(l => l.type === 'GODOWN') || locations[0];
      setReceiveForm({
        productId: presetProductId || (defaultProduct ? defaultProduct.id : ''),
        locationId: godownLocation ? godownLocation.id : '',
        quantity: 5,
        unitPurchaseCost: '',
      });
      setReceiveError(null);
      setIsReceiveModalOpen(true);
    },
    [products, locations],
  );

  const handleToggleItemSelect = (id: string) => {
    setSelectedItemIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const handlePrintProductStickers = async (productId: string) => {
    setStickerNotice(null);
    setPrintingProductId(productId);
    try {
      const availableItems = await inventoryService.getInventoryItems({
        productId,
        status: 'AVAILABLE',
      });
      if (availableItems.length === 0) {
        setStickerNotice('No available items left to print stickers for.');
        return;
      }
      setStickerPrintItems(
        availableItems.map(i => ({
          id: i.id,
          itemCode: i.qrCode,
          productName: i.productName,
          sku: i.sku,
          size: i.size,
          color: i.color,
          sellingPrice: i.sellingPriceAtReceipt || 0,
        })),
      );
    } finally {
      setPrintingProductId(null);
    }
  };

  const getStaffPlainStatus = (item: any): { label: string; variant: 'success' | 'warning' | 'danger' } => {
    if (item.canBeSold) {
      return { label: 'Ready to Sell', variant: 'success' };
    }
    const status = (item.status || '').toLowerCase();
    const isGodown = item.location === 'godown' || item.location?.type === 'GODOWN';
    if (status === 'sold') {
      return { label: 'Already Sold', variant: 'danger' };
    }
    if (isGodown) {
      return { label: 'In Godown — Ask Owner', variant: 'warning' };
    }
    return { label: 'Unavailable', variant: 'danger' };
  };

  const renderItemDetailModal = () => {
    if (!selectedItemDetail) return null;
    const itemCode = selectedItemDetail.qrCode || selectedItemDetail.itemCode;
    const isStore = selectedItemDetail.location === 'store' || selectedItemDetail.location?.type === 'STORE';
    const staffStatus = getStaffPlainStatus(selectedItemDetail);

    return (
      <Modal
        isOpen={true}
        onClose={() => setSelectedItemDetail(null)}
        title="Item Details"
        subtitle={itemCode}
      >
        <div className="space-y-4 text-xs sm:text-sm">
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2.5">
            <div className="flex justify-between gap-3 py-1 border-b border-slate-200">
              <span className="text-slate-500 shrink-0">Product</span>
              <span className="font-semibold text-slate-900 text-right min-w-0 break-words">
                {selectedItemDetail.productName || selectedItemDetail.product?.name}
              </span>
            </div>
            {canManage && (
              <div className="flex justify-between gap-3 py-1 border-b border-slate-200">
                <span className="text-slate-500 shrink-0">SKU</span>
                <span className="font-mono font-medium text-slate-800 text-right min-w-0 break-all">
                  {selectedItemDetail.sku || selectedItemDetail.product?.sku}
                </span>
              </div>
            )}
            {(selectedItemDetail.size || selectedItemDetail.product?.size) && (
              <div className="flex justify-between gap-3 py-1 border-b border-slate-200">
                <span className="text-slate-500 shrink-0">Size</span>
                <span className="font-bold text-slate-900 text-right">
                  {selectedItemDetail.size || selectedItemDetail.product?.size}
                </span>
              </div>
            )}
            {(selectedItemDetail.color || selectedItemDetail.product?.color) && (
              <div className="flex justify-between gap-3 py-1 border-b border-slate-200">
                <span className="text-slate-500 shrink-0">Colour</span>
                <span className="font-medium text-slate-800 text-right min-w-0 break-words">
                  {selectedItemDetail.color || selectedItemDetail.product?.color}
                </span>
              </div>
            )}
            <div className="flex justify-between items-center gap-3 py-1 border-b border-slate-200">
              <span className="text-slate-500 shrink-0">Item Code</span>
              <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 break-all text-right">
                {itemCode}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200">
              <span className="text-slate-500">Location</span>
              <Badge variant={isStore ? 'info' : 'warning'}>
                {isStore ? 'Store' : 'Godown'}
              </Badge>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200">
              <span className="text-slate-500">Price</span>
              <span className="font-bold text-slate-900">
                ₹{Number(selectedItemDetail.sellingPriceAtReceipt || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>
            {canManage && selectedItemDetail.purchaseCost && (
              <div className="flex justify-between py-1 border-b border-slate-200">
                <span className="text-slate-500">Cost</span>
                <span className="font-mono font-medium text-slate-700">
                  ₹{Number(selectedItemDetail.purchaseCost).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
            )}
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Status</span>
              {canManage ? (
                <Badge variant="success">{(selectedItemDetail.status || 'AVAILABLE').toUpperCase()}</Badge>
              ) : (
                <Badge variant={staffStatus.variant}>{staffStatus.label}</Badge>
              )}
            </div>
            {canManage && selectedItemDetail.cannotBeSoldReason && (
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-[11px]">
                ⚠️ {selectedItemDetail.cannotBeSoldReason}
              </div>
            )}
          </div>

          {/* Quick Actions in Detail Modal */}
          {canManage ? (
            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 pt-2">
              <div className="flex items-center gap-2 flex-wrap">
                {selectedItemDetail.status?.toLowerCase() === 'available' && (
                  (() => {
                    const targetLoc = locations.find(l => isStore ? l.type === 'GODOWN' : l.type === 'STORE');
                    if (!targetLoc) return null;
                    return (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          transferMutation.mutate({
                            itemId: selectedItemDetail.id,
                            destLocationId: targetLoc.id,
                          });
                        }}
                        loading={transferMutation.isPending}
                        icon={<ArrowRightLeft className="w-3.5 h-3.5" />}
                      >
                        Move to {targetLoc.type === 'STORE' ? 'Store' : 'Godown'}
                      </Button>
                    );
                  })()
                )}

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setStickerPrintItems([{
                      id: selectedItemDetail.id,
                      itemCode,
                      productName: selectedItemDetail.productName || selectedItemDetail.product?.name,
                      sku: selectedItemDetail.sku || selectedItemDetail.product?.sku,
                      size: selectedItemDetail.size || selectedItemDetail.product?.size,
                      color: selectedItemDetail.color || selectedItemDetail.product?.color,
                      sellingPrice: selectedItemDetail.sellingPriceAtReceipt || 0,
                    }]);
                    setSelectedItemDetail(null);
                  }}
                  icon={<Printer className="w-3.5 h-3.5" />}
                >
                  Print Sticker
                </Button>
              </div>

              <Button size="sm" onClick={() => setSelectedItemDetail(null)} className="w-full sm:w-auto">
                Close
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-2 pt-1">
              {selectedItemDetail.canBeSold && itemCode && (
                <Button
                  size="lg"
                  variant="primary"
                  onClick={() => {
                    setSelectedItemDetail(null);
                    navigate('/sales', { state: { addItemCode: itemCode } });
                  }}
                  icon={<ShoppingCart className="w-4 h-4" />}
                  className="w-full min-h-[48px] font-bold !bg-emerald-600 hover:!bg-emerald-700"
                >
                  Add to Sale
                </Button>
              )}
              <Button
                size="lg"
                variant="outline"
                onClick={() => setSelectedItemDetail(null)}
                className="w-full min-h-[44px]"
              >
                Close
              </Button>
            </div>
          )}
        </div>
      </Modal>
    );
  };

  const renderQrScannerModal = () => (
    <QrScannerModal
      isOpen={isQrScannerOpen}
      onClose={() => setIsQrScannerOpen(false)}
      onScanSuccess={handleQrDetected}
      title="Scan Item QR"
      description="Point your camera at the tag QR code"
    />
  );

  if (!canManage) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Stock
          </h1>
          <Button
            size="lg"
            variant="primary"
            onClick={() => setIsQrScannerOpen(true)}
            icon={<QrCode className="w-5 h-5" />}
            className="min-h-[48px] px-4 font-bold"
          >
            Scan QR
          </Button>
        </div>

        {staffScanError && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs sm:text-sm font-medium flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{staffScanError}</span>
            </div>
            <button
              type="button"
              onClick={() => setStaffScanError(null)}
              className="text-rose-700 font-semibold text-xs px-2 py-1"
            >
              OK
            </button>
          </div>
        )}

        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search product, size, or colour..."
            className="w-full min-h-[46px] pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl shadow-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {isLoadingSummaries ? (
          <LoadingState message="Loading stock..." />
        ) : filteredSummaries.length === 0 ? (
          <EmptyState
            title="No matching stock"
            description="Try searching another product name, size, or colour."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredSummaries.map((s) => {
              const meta = productsById.get(s.productId);
              const sizeColor = [meta?.size, meta?.color].filter(Boolean).join(' · ');

              return (
                <div
                  key={s.productId}
                  className="min-w-0 bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 flex-1 basis-[170px]">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 break-words">
                      {s.productName}
                    </h3>
                    {sizeColor && (
                      <p className="text-xs text-slate-500 mt-0.5 break-words">{sizeColor}</p>
                    )}
                    <div className="text-base font-extrabold font-mono text-slate-900 mt-1.5">
                      ₹{Number(s.unitPrice).toLocaleString('en-IN')}
                    </div>
                  </div>

                  <div className="flex flex-wrap sm:flex-col items-start sm:items-end gap-1.5 shrink-0 max-w-full">
                    {s.storeQty > 0 ? (
                      <>
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                          {s.storeQty} in Store
                        </span>
                        {s.godownQty > 0 && (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                            {s.godownQty} in Godown
                          </span>
                        )}
                      </>
                    ) : s.godownQty > 0 ? (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 text-center">
                        {s.godownQty} in Godown — Ask Owner
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800">
                        Out of Stock
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {renderItemDetailModal()}
        {renderQrScannerModal()}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
          Stock
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsQrScannerOpen(true)}
            icon={<QrCode className="w-3.5 h-3.5" />}
          >
            Scan QR
          </Button>

          {canManage && activeTab !== 'products' && activeTab !== 'transfers' && (
            <Button
              size="sm"
              onClick={() => handleOpenReceive()}
              icon={<Plus className="w-3.5 h-3.5" />}
            >
              Add Stock
            </Button>
          )}
        </div>
      </div>

      {receiveSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{receiveSuccess}</span>
          </div>
          {lastBatchStickers && lastBatchStickers.length > 0 && (
            <button
              type="button"
              onClick={() => setStickerPrintItems(lastBatchStickers)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 bg-white px-2.5 py-1 rounded-md border border-emerald-300 hover:bg-emerald-100 shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Stickers</span>
            </button>
          )}
        </div>
      )}

      {stickerNotice && (
        <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-lg text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{stickerNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setStickerNotice(null)}
            className="text-amber-800 font-semibold px-2 py-0.5"
          >
            OK
          </button>
        </div>
      )}

      {/* Unified 4-Tab Owner Navigation */}
      <div className="space-y-3 bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('summary')}
            className={`min-w-0 py-2 px-2 rounded-lg flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] ${
              activeTab === 'summary'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Boxes className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Summary ({stockSummaries.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('products')}
            className={`min-w-0 py-2 px-2 rounded-lg flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] ${
              activeTab === 'products'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Package className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Products ({products.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('transfers')}
            className={`min-w-0 py-2 px-2 rounded-lg flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] ${
              activeTab === 'transfers'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Move Stock</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('items')}
            className={`min-w-0 py-2 px-2 rounded-lg flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] ${
              activeTab === 'items'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <QrCode className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">QR Items ({inventoryItems.length})</span>
          </button>
        </div>

        {/* Filter Row (shown on Summary & QR Items tabs) */}
        {(activeTab === 'summary' || activeTab === 'items') && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            {activeTab === 'items' && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
                <button
                  type="button"
                  onClick={() => setSelectedLocation('all')}
                  className={`shrink-0 text-xs px-3 py-1.5 rounded-full font-medium transition active:scale-95 ${
                    selectedLocation === 'all'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedLocation('store')}
                  className={`shrink-0 inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full font-medium transition active:scale-95 ${
                    selectedLocation === 'store'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <Store className="w-3.5 h-3.5" />
                  <span>Store</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedLocation('godown')}
                  className={`shrink-0 inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full font-medium transition active:scale-95 ${
                    selectedLocation === 'godown'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <Warehouse className="w-3.5 h-3.5" />
                  <span>Godown</span>
                </button>
              </div>
            )}

            {/* Search Input */}
            <div className={`relative flex-1 ${activeTab === 'items' ? 'sm:max-w-xs' : 'sm:max-w-sm'}`}>
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={activeTab === 'summary' ? 'Search product, size, or SKU...' : 'Search code, SKU, or product...'}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
              />
            </div>
          </div>
        )}
      </div>

      {/* Main Content Area */}
      {activeTab === 'products' ? (
        <ProductsPage
          embedded
          autoOpenAdd={autoOpenProductAdd}
          onAutoOpenHandled={() => setActiveTab('products')}
        />
      ) : activeTab === 'transfers' ? (
        <TransfersPage embedded />
      ) : activeTab === 'items' ? (
        <Card>
          <CardHeader
            title={`All Items (${filteredItems.length})`}
            action={
              filteredItems.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedItemIds.length === filteredItems.length) {
                        setSelectedItemIds([]);
                      } else {
                        setSelectedItemIds(filteredItems.map(i => i.id));
                      }
                    }}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 transition"
                  >
                    {selectedItemIds.length === filteredItems.length ? 'Clear All' : 'Select All'}
                  </button>
                  {selectedItemIds.length > 0 && (
                    <Button
                      size="sm"
                      onClick={() => {
                        const chosen = filteredItems
                          .filter(i => selectedItemIds.includes(i.id))
                          .map(item => ({
                            id: item.id,
                            itemCode: item.qrCode,
                            productName: item.productName,
                            sku: item.sku,
                            size: item.size,
                            color: item.color,
                            sellingPrice: item.sellingPriceAtReceipt || 0,
                          }));
                        if (chosen.length > 0) setStickerPrintItems(chosen);
                      }}
                      icon={<Printer className="w-3.5 h-3.5" />}
                    >
                      Print {selectedItemIds.length} Stickers
                    </Button>
                  )}
                </div>
              )
            }
          />
          <CardContent className="p-0">
            {isLoadingItems ? (
              <LoadingState message="Loading items..." />
            ) : filteredItems.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No items found"
                  description="Try clearing the filter or add new stock."
                  action={
                    canManage ? (
                      <Button size="sm" onClick={() => handleOpenReceive()}>
                        Add Stock
                      </Button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <>
                {/* Mobile Card List (< md) */}
                <div className="md:hidden divide-y divide-slate-100">
                  {filteredItems.map((item) => {
                    const isStore = item.location === 'store';
                    return (
                      <div key={item.id} className="p-4 space-y-2.5 active:bg-slate-50/80 transition-colors">
                        {/* Top Bar: Select Checkbox + QR Code Pill + Status Badge */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={selectedItemIds.includes(item.id)}
                              onChange={() => handleToggleItemSelect(item.id)}
                              aria-label={`Select ${item.qrCode}`}
                              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0"
                            />
                            <QrCode className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span className="font-mono font-bold text-xs text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 break-all">
                              {item.qrCode}
                            </span>
                          </div>
                          <Badge variant={item.status === 'available' ? 'success' : 'neutral'} className="shrink-0">
                            {item.status.toUpperCase()}
                          </Badge>
                        </div>

                        {/* Product Name & SKU */}
                        <div className="min-w-0">
                          <h4 className="text-sm font-semibold text-slate-900 leading-snug break-words">{item.productName}</h4>
                          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                            <span className="font-mono text-xs text-slate-500 break-all">{item.sku}</span>
                            {(item.size || item.color) && (
                              <span className="text-[11px] text-slate-600 bg-slate-100 px-1.5 py-0.2 rounded font-medium">
                                {[item.size, item.color].filter(Boolean).join(' • ')}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Location & Price */}
                        <div className="flex items-center justify-between pt-1">
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded border ${
                              isStore
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}
                          >
                            {isStore ? <Store className="w-3 h-3" /> : <Warehouse className="w-3 h-3" />}
                            <span>{isStore ? 'Store' : 'Godown'}</span>
                          </span>

                          <div className="text-right">
                            <span className="text-sm font-bold text-slate-900 font-mono">
                              ₹{Number(item.sellingPriceAtReceipt || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                        </div>

                        {/* Mobile Actions Toolbar */}
                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => setSelectedItemDetail(item)}
                            className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition active:scale-95"
                          >
                            <Eye className="w-3.5 h-3.5 shrink-0" />
                            <span>View</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setStickerPrintItems([{
                                id: item.id,
                                itemCode: item.qrCode,
                                productName: item.productName,
                                sku: item.sku,
                                size: item.size,
                                color: item.color,
                                sellingPrice: item.sellingPriceAtReceipt || 0,
                              }]);
                            }}
                            className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition active:scale-95"
                          >
                            <Printer className="w-3.5 h-3.5 shrink-0" />
                            <span>Sticker</span>
                          </button>

                          {canManage && item.status?.toLowerCase() === 'available' && (
                            (() => {
                              const targetLoc = locations.find(l => isStore ? l.type === 'GODOWN' : l.type === 'STORE');
                              if (!targetLoc) return null;
                              return (
                                <button
                                  type="button"
                                  onClick={() => {
                                    transferMutation.mutate({
                                      itemId: item.id,
                                      destLocationId: targetLoc.id,
                                    });
                                  }}
                                  disabled={transferMutation.isPending}
                                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition active:scale-95 disabled:opacity-50"
                                  title={`Move to ${targetLoc.type === 'STORE' ? 'Store' : 'Godown'}`}
                                >
                                  <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                                  <span>{targetLoc.type === 'STORE' ? 'To Store' : 'To Godown'}</span>
                                </button>
                              );
                            })()
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <tr>
                        <th className="py-3 px-4 w-10">
                          <input
                            type="checkbox"
                            checked={
                              filteredItems.length > 0 &&
                              selectedItemIds.length === filteredItems.length
                            }
                            onChange={() =>
                              setSelectedItemIds(
                                selectedItemIds.length === filteredItems.length
                                  ? []
                                  : filteredItems.map(i => i.id),
                              )
                            }
                            aria-label="Select all items"
                            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                        </th>
                        <th className="py-3 px-4">Item Code</th>
                        <th className="py-3 px-4">Product</th>
                        <th className="py-3 px-4">Size & Colour</th>
                        <th className="py-3 px-4">SKU</th>
                        <th className="py-3 px-4">Location</th>
                        <th className="py-3 px-4">Price</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredItems.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/70 transition">
                          <td className="py-3 px-4">
                            <input
                              type="checkbox"
                              checked={selectedItemIds.includes(item.id)}
                              onChange={() => handleToggleItemSelect(item.id)}
                              aria-label={`Select ${item.qrCode}`}
                              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            />
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-mono font-semibold text-blue-700">
                              {item.qrCode}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-900">{item.productName}</td>
                          <td className="py-3 px-4">
                            {(item.size || item.color) ? (
                              <span className="font-medium text-slate-700">
                                {[item.size, item.color].filter(Boolean).join(' · ')}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-500">{item.sku}</td>
                          <td className="py-3 px-4">
                            <Badge variant={item.location === 'store' ? 'info' : 'warning'}>
                              {item.location === 'store' ? 'Store' : 'Godown'}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-900">
                            ₹{Number(item.sellingPriceAtReceipt || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-3 px-4">
                            <Badge variant={item.status === 'available' ? 'success' : 'neutral'}>
                              {item.status.toUpperCase()}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => setSelectedItemDetail(item)}
                                className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded transition"
                                title="View Details"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => {
                                  setStickerPrintItems([{
                                    id: item.id,
                                    itemCode: item.qrCode,
                                    productName: item.productName,
                                    sku: item.sku,
                                    size: item.size,
                                    color: item.color,
                                    sellingPrice: item.sellingPriceAtReceipt || 0,
                                  }]);
                                }}
                                className="p-1.5 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded transition"
                                title="Print Sticker"
                              >
                                <Printer className="w-4 h-4" />
                              </button>
                            </div>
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
      ) : (
        <Card>
          <CardHeader title="Stock Summary" />
          <CardContent className="p-0">
            {isLoadingSummaries ? (
              <LoadingState message="Loading stock..." />
            ) : filteredSummaries.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No stock yet"
                  description="Add products and receive stock to see counts here."
                />
              </div>
            ) : (
              <>
                {/* Mobile Card List (< md) */}
                <div className="md:hidden divide-y divide-slate-100">
                  {filteredSummaries.map((summary) => (
                    <div key={summary.productId} className="p-4 space-y-3 active:bg-slate-50/80 transition-colors">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <h4 className="text-sm font-semibold text-slate-900 leading-snug break-words">{summary.productName}</h4>
                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                            <span className="font-mono text-xs text-slate-500 break-all">{summary.sku}</span>
                            <span className="text-[11px] text-slate-600 bg-slate-100 px-2 py-0.5 rounded font-medium">
                              {summary.category}
                            </span>
                          </div>
                        </div>
                        <div className="shrink-0">
                          {summary.isLowStock ? (
                            <Badge variant="warning">Low Stock (&lt;{summary.minThreshold})</Badge>
                          ) : (
                            <Badge variant="success">Sufficient</Badge>
                          )}
                        </div>
                      </div>

                      {/* 3-Tile Inventory Balance Grid */}
                      <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                        <div className="min-w-0 bg-blue-50/80 border border-blue-100 rounded-lg p-2">
                          <span className="text-[10px] uppercase font-bold text-blue-600 flex items-center justify-center gap-1">
                            <Store className="w-3 h-3" /> Store
                          </span>
                          <span className="text-sm font-extrabold text-blue-900 font-mono mt-0.5 block">
                            {summary.storeQty}
                          </span>
                          <span className="text-[10px] text-blue-600/80">pcs</span>
                        </div>
                        <div className="bg-amber-50/80 border border-amber-100 rounded-lg p-2">
                          <span className="text-[10px] uppercase font-bold text-amber-600 flex items-center justify-center gap-1">
                            <Warehouse className="w-3 h-3" /> Godown
                          </span>
                          <span className="text-sm font-extrabold text-amber-900 font-mono mt-0.5 block">
                            {summary.godownQty}
                          </span>
                          <span className="text-[10px] text-amber-600/80">pcs</span>
                        </div>
                        <div className="bg-slate-100/80 border border-slate-200 rounded-lg p-2">
                          <span className="text-[10px] uppercase font-bold text-slate-600 block">
                            Total
                          </span>
                          <span className="text-sm font-extrabold text-slate-900 font-mono mt-0.5 block">
                            {summary.totalQty}
                          </span>
                          <span className="text-[10px] text-slate-500">pcs</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => handleOpenReceive(summary.productId)}
                          className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Stock</span>
                        </button>
                        {summary.totalQty > 0 && (
                          <button
                            type="button"
                            disabled={printingProductId === summary.productId}
                            onClick={() => void handlePrintProductStickers(summary.productId)}
                            className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition disabled:opacity-50"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>
                              {printingProductId === summary.productId ? 'Loading...' : 'Print Stickers'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase">
                      <tr>
                        <th className="py-3 px-4">Product / SKU</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4 text-right">Retail Store</th>
                        <th className="py-3 px-4 text-right">Central Godown</th>
                        <th className="py-3 px-4 text-right">Total Balance</th>
                        <th className="py-3 px-4 text-center">Alert Status</th>
                        <th className="py-3 px-4 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredSummaries.map((summary) => (
                        <tr key={summary.productId} className="hover:bg-slate-50/70 transition">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{summary.productName}</div>
                            <div className="font-mono text-slate-400 text-[11px]">{summary.sku}</div>
                          </td>
                          <td className="py-3 px-4 text-slate-600">{summary.category}</td>
                          <td className="py-3 px-4 text-right font-medium text-blue-700">
                            {summary.storeQty} pcs
                          </td>
                          <td className="py-3 px-4 text-right font-medium text-amber-700">
                            {summary.godownQty} pcs
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-slate-900">
                            {summary.totalQty} pcs
                          </td>
                          <td className="py-3 px-4 text-center">
                            {summary.isLowStock ? (
                              <Badge variant="warning">Low Stock (&lt;{summary.minThreshold})</Badge>
                            ) : (
                              <Badge variant="success">Sufficient</Badge>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenReceive(summary.productId)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded border border-blue-200 transition"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Stock</span>
                              </button>
                              {summary.totalQty > 0 && (
                                <button
                                  type="button"
                                  disabled={printingProductId === summary.productId}
                                  onClick={() => void handlePrintProductStickers(summary.productId)}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded border border-emerald-200 transition disabled:opacity-50"
                                  title="Print Available Stickers"
                                >
                                  <Printer className="w-3 h-3" />
                                  <span>Stickers</span>
                                </button>
                              )}
                            </div>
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
      )}

      {/* Receive Physical Items Modal */}
      <Modal
        isOpen={isReceiveModalOpen}
        onClose={() => setIsReceiveModalOpen(false)}
        title="Add Stock"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            receiveMutation.mutate(receiveForm);
          }}
          className="space-y-4"
        >
          {receiveError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2 text-xs text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
              <span>{receiveError}</span>
            </div>
          )}

          <Select
            label="Product"
            value={receiveForm.productId}
            onChange={(e) =>
              setReceiveForm({
                ...receiveForm,
                productId: e.target.value,
              })
            }
            options={products.map(p => ({
              label: `${p.name} · ${p.sku} ${p.size ? `(${p.size})` : ''} — ₹${p.unitPrice}`,
              value: p.id,
            }))}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Location"
              value={receiveForm.locationId}
              onChange={(e) => setReceiveForm({ ...receiveForm, locationId: e.target.value })}
              options={locations.map(l => ({
                label: `${l.name} (${l.type})`,
                value: l.id,
              }))}
              required
            />

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-slate-700">Quantity</label>
                <div className="flex items-center gap-1">
                  {[5, 10, 20].map(q => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setReceiveForm(prev => ({ ...prev, quantity: q }))}
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold border transition ${
                        receiveForm.quantity === q
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      +{q}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="number"
                min={1}
                max={500}
                value={receiveForm.quantity}
                onChange={(e) =>
                  setReceiveForm({ ...receiveForm, quantity: parseInt(e.target.value, 10) || 1 })
                }
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
          </div>

          <Input
            label="Cost Price (₹)"
            type="number"
            min={0}
            step="0.01"
            placeholder="Enter cost per piece"
            value={receiveForm.unitPurchaseCost}
            onChange={(e) => setReceiveForm({ ...receiveForm, unitPurchaseCost: e.target.value })}
            required
          />

          <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsReceiveModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              loading={receiveMutation.isPending}
            >
              Add Stock
            </Button>
          </div>
        </form>
      </Modal>

      {/* Item Details View Modal */}
      {renderItemDetailModal()}

      {/* On-Page QR Scanner */}
      {renderQrScannerModal()}

      {/* Printable Stickers Modal */}
      {stickerPrintItems && (
        <PrintableStickerModal
          isOpen={true}
          onClose={() => setStickerPrintItems(null)}
          items={stickerPrintItems}
        />
      )}
    </div>
  );
};

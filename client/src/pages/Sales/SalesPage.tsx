import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Trash2,
  CheckCircle2,
  AlertCircle,
  QrCode,
  Receipt,
  User,
  Phone,
  Camera,
  Tag,
  X,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { saleService, type SaleRecord } from '../../services/saleService';
import { inventoryService } from '../../services/inventoryService';
import { invoiceService } from '../../services/invoiceService';
import { Card, CardHeader, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/FeedbackStates';
import { QrScannerModal, type ScanFeedback } from '../../components/qr/QrScannerModal';
import { useAuth } from '../../hooks/useAuth';
import { isOwner } from '../../types';

interface CartItem {
  id: string;
  itemCode: string;
  productName: string;
  sku: string;
  size?: string | null;
  color?: string | null;
  sellingPrice: number;
}

export const SalesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const { role } = useAuth();
  const ownerAccess = isOwner(role);

  const [cart, setCart] = useState<CartItem[]>([]);
  const cartRef = useRef<CartItem[]>([]);
  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  const [showCustomerFields, setShowCustomerFields] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  const [discountType, setDiscountType] = useState<'PERCENTAGE' | 'FIXED_AMOUNT'>('PERCENTAGE');
  const [discountValueInput, setDiscountValueInput] = useState<string>('');

  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [saleError, setSaleError] = useState<string | null>(null);
  const [completedSale, setCompletedSale] = useState<SaleRecord | null>(null);

  const { data: completedSaleInvoice } = useQuery({
    queryKey: ['sale-invoice', completedSale?.id],
    queryFn: () => (completedSale ? invoiceService.getInvoiceBySaleId(completedSale.id) : null),
    enabled: !!completedSale?.id,
  });

  const cartSubtotal = cart.reduce((sum, item) => sum + item.sellingPrice, 0);

  const parsedDiscountVal = parseFloat(discountValueInput) || 0;
  let discountError: string | null = null;
  let calculatedDiscount = 0;

  if (ownerAccess && discountValueInput.trim() !== '') {
    if (parsedDiscountVal < 0) {
      discountError = 'Discount cannot be negative';
    } else if (discountType === 'PERCENTAGE') {
      if (parsedDiscountVal > 100) {
        discountError = 'Percentage discount cannot exceed 100%';
      } else {
        calculatedDiscount = Math.round(cartSubtotal * parsedDiscountVal) / 100;
      }
    } else if (discountType === 'FIXED_AMOUNT') {
      if (parsedDiscountVal > cartSubtotal) {
        discountError = 'Discount cannot exceed subtotal';
      } else {
        calculatedDiscount = Math.round(parsedDiscountVal * 100) / 100;
      }
    }
  }

  const finalPayable = Math.max(0, Number((cartSubtotal - calculatedDiscount).toFixed(2)));

  const getPlainScanError = (item: {
    status?: string;
    location?: string;
    cannotBeSoldReason?: string | null;
  }): string => {
    const status = (item.status || '').toLowerCase();
    const loc = (item.location || '').toLowerCase();
    if (status === 'sold') return 'Already sold';
    if (status === 'damaged' || status === 'lost' || status === 'missing' || status === 'unavailable') {
      return 'Item is damaged/unavailable';
    }
    if (loc === 'godown') return 'In Godown — ask Owner to move to Store';
    return item.cannotBeSoldReason || 'Item cannot be sold';
  };

  const handleLookupItem = useCallback(async (codeToLookup: string): Promise<ScanFeedback> => {
    const cleanCode = codeToLookup.trim().toUpperCase();
    if (!cleanCode) return { ok: false, message: 'Enter or scan a tag code' };

    setLookupError(null);
    setSaleError(null);
    setLookupLoading(true);

    try {
      if (cartRef.current.some((i) => i.itemCode.toUpperCase() === cleanCode)) {
        const msg = 'Already in cart';
        setLookupError(msg);
        return { ok: false, message: msg };
      }

      const item = await inventoryService.lookupItemByQr(cleanCode);
      if (!item) {
        const msg = 'Tag not found';
        setLookupError(msg);
        return { ok: false, message: msg };
      }

      if (!item.canBeSold) {
        const msg = getPlainScanError(item);
        setLookupError(msg);
        return { ok: false, message: msg };
      }

      const newItem: CartItem = {
        id: item.id,
        itemCode: item.qrCode,
        productName: item.productName || 'Product',
        sku: item.sku || 'SKU',
        size: item.size || null,
        color: item.color || null,
        sellingPrice: Number(item.sellingPriceAtReceipt || 0),
      };

      setCart((prev) => {
        if (prev.some((i) => i.itemCode.toUpperCase() === newItem.itemCode.toUpperCase())) {
          return prev;
        }
        const next = [...prev, newItem];
        cartRef.current = next;
        return next;
      });
      setManualCode('');
      return { ok: true, message: `Added ${newItem.productName}` };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not check tag';
      setLookupError(msg);
      return { ok: false, message: msg };
    } finally {
      setLookupLoading(false);
    }
  }, []);

  const handledIncomingCodeRef = useRef<string | null>(null);
  useEffect(() => {
    const state = location.state as { addItemCode?: string } | null;
    const incomingCode = state?.addItemCode?.trim();
    if (!incomingCode) {
      handledIncomingCodeRef.current = null;
      return;
    }
    if (handledIncomingCodeRef.current === incomingCode) return;
    handledIncomingCodeRef.current = incomingCode;
    navigate('.', { replace: true, state: null });
    void handleLookupItem(incomingCode);
  }, [location.state, navigate, handleLookupItem]);

  const handleRemoveFromCart = (index: number) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const saleMutation = useMutation({
    mutationFn: async () => {
      if (cart.length === 0) {
        throw new Error('Cart is empty. Scan at least one item.');
      }
      if (ownerAccess && discountError) {
        throw new Error(discountError);
      }

      return saleService.recordSale({
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        items: cart.map((i) => ({ itemId: i.itemCode })),
        discountType: ownerAccess && parsedDiscountVal > 0 ? discountType : undefined,
        discountValue: ownerAccess && parsedDiscountVal > 0 ? parsedDiscountVal : undefined,
      });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['sales'] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['inventoryItems'] });
      queryClient.invalidateQueries({ queryKey: ['stockSummaries'] });
      setCompletedSale(data);
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setShowCustomerFields(false);
      setDiscountValueInput('');
      setSaleError(null);
    },
    onError: (err: unknown) => {
      setSaleError(err instanceof Error ? err.message : 'Failed to complete sale.');
    },
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
          New Sale
        </h1>
      </div>

      {/* Checkout Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Add Item & Cart */}
        <div className="lg:col-span-8 space-y-4 min-w-0">
          <Card>
            <CardHeader title="Add Item" />
            <CardContent className="space-y-3">
              <Button
                variant="primary"
                size="lg"
                onClick={() => setIsScannerOpen(true)}
                icon={<Camera className="w-5 h-5" />}
                className="w-full min-h-[48px] text-base font-bold justify-center"
              >
                Scan Item Tags
              </Button>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <QrCode className="w-4 h-4 absolute left-3 top-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleLookupItem(manualCode);
                      }
                    }}
                    placeholder="Or type full tag code (e.g. ITM-2611-0000001)"
                    className="w-full min-h-[48px] pl-9 pr-8 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white uppercase font-mono"
                  />
                  {manualCode && (
                    <button
                      type="button"
                      onClick={() => setManualCode('')}
                      className="absolute right-2.5 top-3.5 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <Button
                  variant="secondary"
                  className="sm:w-auto min-h-[48px] px-6 justify-center font-semibold"
                  disabled={lookupLoading || !manualCode.trim()}
                  onClick={() => void handleLookupItem(manualCode)}
                >
                  {lookupLoading ? 'Checking...' : 'Add'}
                </Button>
              </div>

              {lookupError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs sm:text-sm font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{lookupError}</span>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title={`Cart (${cart.length})`}
              action={
                cart.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setCart([])}
                    className="text-rose-600 hover:bg-rose-50"
                  >
                    Clear
                  </Button>
                )
              }
            />
            <CardContent className="p-0">
              {cart.length === 0 ? (
                <div className="p-8">
                  <EmptyState
                    title="Cart is empty"
                    description="Scan a tag or type an item code above to add it."
                  />
                </div>
              ) : (
                <>
                  {/* Mobile Cart List */}
                  <div className="md:hidden divide-y divide-slate-100">
                    {cart.map((item, idx) => (
                      <div key={item.id} className="p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-xs text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                            {item.itemCode}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromCart(idx)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                            aria-label={`Remove ${item.productName}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-end justify-between gap-2 min-w-0">
                          <div className="min-w-0 flex-1">
                            <h4 className="text-sm font-semibold text-slate-900 break-words">{item.productName}</h4>
                            <div className="text-xs text-slate-500 mt-0.5 break-words">
                              {[ownerAccess ? item.sku : null, item.size, item.color]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          </div>
                          <span className="text-sm font-bold text-slate-900 font-mono shrink-0">
                            ₹{Number(item.sellingPrice).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Cart Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <tr>
                          <th className="py-3 px-4">Item Code</th>
                          <th className="py-3 px-4">Product</th>
                          <th className="py-3 px-4">Size & Colour</th>
                          {ownerAccess && <th className="py-3 px-4">SKU</th>}
                          <th className="py-3 px-4 text-right">Price</th>
                          <th className="py-3 px-4 text-center">Remove</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {cart.map((item, idx) => (
                          <tr key={item.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4 font-mono font-semibold text-blue-700">
                              {item.itemCode}
                            </td>
                            <td className="py-3 px-4 font-semibold text-slate-900">{item.productName}</td>
                            <td className="py-3 px-4 text-slate-700">
                              {[item.size, item.color].filter(Boolean).join(' · ') || '—'}
                            </td>
                            {ownerAccess && (
                              <td className="py-3 px-4 font-mono text-slate-500">{item.sku}</td>
                            )}
                            <td className="py-3 px-4 text-right font-semibold font-mono text-slate-900">
                              ₹{Number(item.sellingPrice).toFixed(2)}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveFromCart(idx)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition"
                                title="Remove"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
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
        </div>

        {/* Right Column: Customer (Optional) & Summary */}
        <div className="lg:col-span-4 space-y-4 min-w-0">
          <Card id="customer-details-card">
            <button
              type="button"
              onClick={() => setShowCustomerFields((prev) => !prev)}
              className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50/80 rounded-xl transition"
            >
              <div>
                <div className="text-sm font-semibold text-slate-900">Customer (Optional)</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {customerName.trim() || customerPhone.trim()
                    ? [customerName.trim(), customerPhone.trim()].filter(Boolean).join(' · ')
                    : 'Walk-in Customer (tap to add name/phone)'}
                </div>
              </div>
              {showCustomerFields ? (
                <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>

            {showCustomerFields && (
              <CardContent className="space-y-3 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Name (optional)
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      autoComplete="name"
                      placeholder="Walk-in Customer"
                      className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phone (optional)
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                    <input
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      autoComplete="tel"
                      placeholder="10-digit phone number"
                      className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
                    />
                  </div>
                </div>
              </CardContent>
            )}
          </Card>

          <Card>
            <CardHeader title="Summary" />
            <CardContent className="space-y-4">
              <div className="space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Items</span>
                  <span className="font-semibold text-slate-900">{cart.length}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-semibold font-mono text-slate-900">
                    ₹{cartSubtotal.toFixed(2)}
                  </span>
                </div>

                {ownerAccess && (
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-700 flex items-center gap-1">
                        <Tag className="w-3.5 h-3.5 text-blue-600" />
                        <span>Discount</span>
                      </span>
                      <div className="flex bg-slate-100 p-0.5 rounded-md text-[11px]">
                        <button
                          type="button"
                          onClick={() => setDiscountType('PERCENTAGE')}
                          className={`px-2 py-0.5 rounded transition ${
                            discountType === 'PERCENTAGE'
                              ? 'bg-white font-bold text-blue-600 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          %
                        </button>
                        <button
                          type="button"
                          onClick={() => setDiscountType('FIXED_AMOUNT')}
                          className={`px-2 py-0.5 rounded transition ${
                            discountType === 'FIXED_AMOUNT'
                              ? 'bg-white font-bold text-blue-600 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          ₹
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {[5, 10, 15].map(pct => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => {
                            setDiscountType('PERCENTAGE');
                            setDiscountValueInput(String(pct));
                          }}
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold border transition ${
                            discountType === 'PERCENTAGE' && discountValueInput === String(pct)
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          setDiscountType('FIXED_AMOUNT');
                          setDiscountValueInput('100');
                        }}
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold border transition ${
                          discountType === 'FIXED_AMOUNT' && discountValueInput === '100'
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        ₹100
                      </button>
                      {discountValueInput && (
                        <button
                          type="button"
                          onClick={() => setDiscountValueInput('')}
                          className="px-2 py-0.5 rounded text-[11px] font-medium text-rose-600 hover:bg-rose-50 transition"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    <input
                      type="number"
                      min="0"
                      max={discountType === 'PERCENTAGE' ? 100 : cartSubtotal}
                      step="0.01"
                      value={discountValueInput}
                      onChange={(e) => setDiscountValueInput(e.target.value)}
                      placeholder={discountType === 'PERCENTAGE' ? 'Discount % (0-100)' : 'Discount ₹'}
                      className="w-full px-3 py-2 sm:py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white font-mono"
                    />

                    {discountError && <p className="text-[11px] text-rose-600">{discountError}</p>}

                    {calculatedDiscount > 0 && !discountError && (
                      <div className="flex justify-between text-emerald-700 font-medium">
                        <span>Discount</span>
                        <span className="font-mono font-bold">
                          -₹{calculatedDiscount.toFixed(2)} (
                          {discountType === 'PERCENTAGE' ? `${parsedDiscountVal}%` : 'Fixed'})
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="border-t border-slate-100 pt-2 flex justify-between items-baseline">
                  <span className="text-sm font-bold text-slate-900">Total</span>
                  <span className="text-xl font-bold font-mono text-emerald-600">
                    ₹{finalPayable.toFixed(2)}
                  </span>
                </div>
              </div>

              {saleError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{saleError}</span>
                </div>
              )}

              <Button
                variant="primary"
                size="lg"
                className="w-full min-h-[48px] py-3 text-base font-bold !bg-emerald-600 hover:!bg-emerald-700 active:!bg-emerald-800"
                disabled={cart.length === 0 || saleMutation.isPending || !!discountError}
                loading={saleMutation.isPending}
                onClick={() => saleMutation.mutate()}
                icon={<Receipt className="w-5 h-5" />}
              >
                {saleMutation.isPending
                  ? 'Saving...'
                  : `Complete Sale (₹${finalPayable.toFixed(2)})`}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Floating Mobile Checkout Bar (< lg) */}
      {cart.length > 0 && (
        <div className="lg:hidden sticky bottom-16 z-20 p-3 bg-white/95 backdrop-blur-md border border-slate-200 shadow-xl rounded-2xl flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500 uppercase font-bold tracking-wider">
              {cart.length} {cart.length === 1 ? 'item' : 'items'}
            </div>
            <div className="text-lg font-black font-mono text-emerald-600">
              ₹{finalPayable.toFixed(2)}
            </div>
          </div>
          <Button
            variant="primary"
            size="lg"
            disabled={saleMutation.isPending || !!discountError}
            onClick={() => saleMutation.mutate()}
            icon={<Receipt className="w-5 h-5" />}
            loading={saleMutation.isPending}
            className="flex-1 sm:flex-none min-w-[160px] min-h-[48px] px-4 font-bold !bg-emerald-600 hover:!bg-emerald-700 active:!bg-emerald-800"
          >
            {saleMutation.isPending ? 'Saving...' : 'Complete Sale'}
          </Button>
        </div>
      )}

      {/* Sale Success Modal */}
      {completedSale && (
        <Modal
          isOpen={true}
          onClose={() => setCompletedSale(null)}
          title={ownerAccess ? 'Sale Complete' : 'Sale Done!'}
        >
          {ownerAccess ? (
            <div className="space-y-4 text-xs">
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0" />
                <div>
                  <div className="font-bold text-emerald-950 text-sm">
                    Bill #{completedSale.saleNumber}
                  </div>
                  {completedSaleInvoice && (
                    <div className="text-emerald-700 mt-0.5 font-mono">
                      Invoice: {completedSaleInvoice.invoiceNumber}
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Customer</span>
                  <span className="font-semibold text-slate-900">{completedSale.customerName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Phone</span>
                  <span className="font-mono text-slate-800">{completedSale.customerPhone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Items</span>
                  <span className="font-semibold text-slate-900">
                    {completedSale.items?.length || 0}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Subtotal</span>
                  <span className="font-mono text-slate-800">
                    ₹{Number(completedSale.subtotal || completedSale.totalAmount).toFixed(2)}
                  </span>
                </div>
                {Number(completedSale.discountAmount || 0) > 0 && (
                  <div className="flex justify-between text-emerald-700 font-medium">
                    <span>
                      Discount (
                      {completedSale.discountType === 'PERCENTAGE'
                        ? `${completedSale.discountValue}%`
                        : 'Fixed'}
                      )
                    </span>
                    <span className="font-mono font-semibold">
                      -₹{Number(completedSale.discountAmount).toFixed(2)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Paid</span>
                  <span className="font-bold font-mono text-emerald-600 text-sm">
                    ₹{Number(completedSale.totalAmount).toFixed(2)}
                  </span>
                </div>

                {completedSale.totalCost && (
                  <div className="pt-2 border-t border-slate-200 space-y-1">
                    <div className="flex justify-between text-slate-500">
                      <span>Cost</span>
                      <span className="font-mono text-slate-700">₹{completedSale.totalCost}</span>
                    </div>
                    <div className="flex justify-between text-slate-500 font-semibold">
                      <span>Profit</span>
                      <span className="font-mono text-emerald-700">₹{completedSale.grossProfit}</span>
                    </div>
                  </div>
                )}
              </div>

              <Button
                variant="primary"
                size="lg"
                onClick={() => setCompletedSale(null)}
                className="w-full min-h-[48px] font-bold"
              >
                Next Customer
              </Button>
            </div>
          ) : (
            <div className="space-y-5 text-center py-2">
              <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 flex items-center justify-center">
                <CheckCircle2 className="w-10 h-10 text-emerald-600" />
              </div>

              <div>
                <div className="text-3xl font-black font-mono text-emerald-600">
                  ₹{Number(completedSale.totalAmount).toFixed(2)}
                </div>
                <p className="text-sm font-medium text-slate-600 mt-1">
                  {completedSale.items?.length || 0}{' '}
                  {(completedSale.items?.length || 0) === 1 ? 'item sold' : 'items sold'}
                </p>
              </div>

              <Button
                variant="primary"
                size="lg"
                onClick={() => setCompletedSale(null)}
                className="w-full min-h-[48px] text-base font-bold !bg-emerald-600 hover:!bg-emerald-700"
              >
                Next Customer
              </Button>
            </div>
          )}
        </Modal>
      )}

      {/* Camera QR Scanner Modal */}
      <QrScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScanSuccess={handleLookupItem}
        continuous={true}
        doneLabel={`Done (${cart.length} ${cart.length === 1 ? 'item' : 'items'})`}
        title="Scan Item Tags"
        description="Point camera at each tag one by one"
      />
    </div>
  );
};

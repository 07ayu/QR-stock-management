import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, FileText } from 'lucide-react';
import { invoiceService, type InvoiceRecord } from '../../services/invoiceService';
import { Card, CardHeader, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { LoadingState, EmptyState } from '../../components/ui/FeedbackStates';

export const InvoicesPage: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceRecord | null>(null);

  const { data: invoiceResponse, isLoading } = useQuery({
    queryKey: ['invoices', searchTerm],
    queryFn: () => invoiceService.getInvoices({ invoiceNumber: searchTerm }),
  });

  const invoices = invoiceResponse?.invoices || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
          Invoices
        </h1>
      </div>

      {/* Search Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search invoice # (e.g. INV-2611-000001)"
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white uppercase font-mono"
          />
        </div>
      </div>

      {/* Invoices List */}
      <Card>
        <CardHeader title={`Invoices (${invoices.length})`} />
        <CardContent className="p-0">
          {isLoading ? (
            <LoadingState message="Loading invoices..." />
          ) : invoices.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No invoices yet"
                description="Invoices are created automatically after each sale."
              />
            </div>
          ) : (
            <>
              {/* Mobile Bills Card List (< md) */}
              <div className="md:hidden divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <div key={inv.id} className="p-4 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-xs text-blue-700 break-all">
                          {inv.invoiceNumber}
                        </div>
                        <div className="font-semibold text-sm text-slate-900 mt-0.5 break-words">
                          {inv.sale?.customerName || inv.invoicePayload?.customerName || 'Walk-in Customer'}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {new Date(inv.createdAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-base font-extrabold font-mono text-emerald-600">
                          ₹{Number(inv.invoicePayload?.finalPayableAmount || inv.sale?.totalAmount || 0).toFixed(2)}
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedInvoice(inv)}
                          icon={<FileText className="w-3.5 h-3.5" />}
                          className="mt-1.5"
                        >
                          View
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Bill #</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4 font-mono font-bold text-blue-700">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-500">
                        {inv.sale?.saleNumber || inv.invoicePayload?.saleNumber || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {inv.sale?.customerName || inv.invoicePayload?.customerName}
                        </div>
                        <div className="font-mono text-slate-500 text-[11px]">
                          {inv.sale?.customerPhone || inv.invoicePayload?.customerPhone}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-bold font-mono text-emerald-600">
                        ₹{Number(inv.invoicePayload?.finalPayableAmount || inv.sale?.totalAmount || 0).toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                        {new Date(inv.createdAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedInvoice(inv)}
                          icon={<FileText className="w-3 h-3" />}
                        >
                          View
                        </Button>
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

      {/* Invoice Detail Modal */}
      {selectedInvoice && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedInvoice(null)}
          title={`Invoice ${selectedInvoice.invoiceNumber}`}
        >
          <div className="space-y-4 text-xs">
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <div className="font-bold text-slate-900 text-sm">
                {selectedInvoice.invoicePayload?.businessName || 'Retail Store'}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200">
                <div className="min-w-0">
                  <span className="text-slate-500">Customer</span>
                  <div className="font-semibold text-slate-900 break-words">
                    {selectedInvoice.invoicePayload?.customerName}
                  </div>
                  <div className="font-mono text-slate-600 break-all">
                    {selectedInvoice.invoicePayload?.customerPhone}
                  </div>
                </div>
                <div className="min-w-0">
                  <span className="text-slate-500">Bill #</span>
                  <div className="font-mono font-bold text-blue-700 break-all">
                    {selectedInvoice.invoicePayload?.saleNumber}
                  </div>
                  <div className="text-slate-500 text-[11px]">
                    {new Date(selectedInvoice.createdAt).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h4 className="font-semibold text-slate-900 mb-1.5">Items</h4>
              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3">Code</th>
                      <th className="py-2 px-3">Product</th>
                      <th className="py-2 px-3">Size / Colour</th>
                      <th className="py-2 px-3 text-right">Price</th>
                      <th className="py-2 px-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(selectedInvoice.invoicePayload?.items || []).map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="py-2 px-3 font-mono font-bold text-blue-700">
                          {item.itemCode}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-900">
                          {item.productName}
                          <div className="text-[10px] font-mono text-slate-400">{item.sku}</div>
                        </td>
                        <td className="py-2 px-3 text-slate-600">
                          {[item.size, item.color].filter(Boolean).join(' · ') || '—'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono">
                          ₹{Number(item.unitPrice).toFixed(2)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900">
                          ₹{Number(item.lineTotal).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5">
              <div className="flex justify-between text-slate-600">
                <span>Items</span>
                <span>{selectedInvoice.invoicePayload?.itemCount || 0}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono">
                  ₹{Number(selectedInvoice.invoicePayload?.subtotal || selectedInvoice.invoicePayload?.finalPayableAmount || 0).toFixed(2)}
                </span>
              </div>
              {Number(selectedInvoice.invoicePayload?.discountAmount || 0) > 0 && (
                <div className="flex justify-between text-emerald-700 font-medium">
                  <span>
                    Discount (
                    {selectedInvoice.invoicePayload?.discountType === 'PERCENTAGE'
                      ? `${selectedInvoice.invoicePayload?.discountValue}%`
                      : 'Fixed'}
                    )
                  </span>
                  <span className="font-mono font-semibold">
                    -₹{Number(selectedInvoice.invoicePayload?.discountAmount).toFixed(2)}
                  </span>
                </div>
              )}
              <div className="border-t border-slate-200 pt-1.5 flex justify-between items-baseline font-bold text-slate-900">
                <span>Total Paid</span>
                <span className="text-base font-mono text-emerald-600">
                  ₹{Number(selectedInvoice.invoicePayload?.finalPayableAmount || 0).toFixed(2)}
                </span>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <Button size="sm" onClick={() => setSelectedInvoice(null)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

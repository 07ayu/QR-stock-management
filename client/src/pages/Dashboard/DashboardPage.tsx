import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  IndianRupee,
  ShoppingCart,
  TrendingUp,
  Package,
  RefreshCw,
  ChevronRight,
  Store,
  Warehouse,
  ArrowRightLeft,
  AlertTriangle,
  ArrowUpRight,
  Plus,
} from 'lucide-react';
import { Card, CardHeader, CardContent, MetricCard } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/FeedbackStates';
import { useAuth } from '../../hooks/useAuth';
import { isOwner } from '../../types';
import { analyticsService, type DateRangePreset } from '../../services/analyticsService';
import { inventoryService } from '../../services/inventoryService';
import { saleService } from '../../services/saleService';
import { Link, Navigate, useNavigate } from 'react-router-dom';

const PRESET_OPTIONS: { id: DateRangePreset; label: string }[] = [
  { id: 'TODAY', label: 'Today' },
  { id: 'LAST_7_DAYS', label: '7 Days' },
  { id: 'LAST_30_DAYS', label: '30 Days' },
];

export const DashboardPage: React.FC = () => {
  const { role } = useAuth();
  const owner = isOwner(role);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedPreset, setSelectedPreset] = useState<DateRangePreset>('LAST_30_DAYS');

  const {
    data: overviewData,
    isLoading,
    isRefetching: isRefreshing,
    error: overviewError,
  } = useQuery({
    queryKey: ['analytics', 'overview', selectedPreset],
    queryFn: () => analyticsService.getOverview({ range: selectedPreset }),
    enabled: owner,
  });

  const { data: stockSummaries = [] } = useQuery({
    queryKey: ['stockSummaries'],
    queryFn: () => inventoryService.getStockSummaries(),
    enabled: owner,
  });

  const { data: recentSalesData } = useQuery({
    queryKey: ['sales', 'recent-5'],
    queryFn: () => saleService.getSales({ limit: 5 }),
    enabled: owner,
  });

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ['analytics'] });
    queryClient.invalidateQueries({ queryKey: ['stockSummaries'] });
    queryClient.invalidateQueries({ queryKey: ['sales', 'recent-5'] });
  };

  const formatINR = (val?: string | number | null) => {
    const num = Number(val || 0);
    return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  // Staff land directly on Sell
  if (!owner) {
    return <Navigate to="/sales" replace />;
  }

  // Owner Dashboard
  const summary = overviewData?.summary;
  const dateRangeBoundary = overviewData?.dateRange;
  const recentSales = recentSalesData?.sales || [];

  const totalStoreStock = stockSummaries.reduce((sum, s) => sum + Number(s.storeQty || 0), 0);
  const totalGodownStock = stockSummaries.reduce((sum, s) => sum + Number(s.godownQty || 0), 0);
  const outOfStockItems = stockSummaries.filter((s) => Number(s.totalQty || 0) === 0);
  const storeDepletedItems = stockSummaries.filter(
    (s) => Number(s.storeQty || 0) === 0 && Number(s.godownQty || 0) > 0
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Dashboard
          </h1>
          {dateRangeBoundary && (
            <p className="text-xs text-slate-500 mt-0.5">
              {new Date(dateRangeBoundary.startDate).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}{' '}
              –{' '}
              {new Date(dateRangeBoundary.endDate).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            size="sm"
            variant="outline"
            onClick={handleRefresh}
            disabled={isLoading || isRefreshing}
            icon={<RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />}
          >
            {isRefreshing ? 'Refreshing...' : 'Refresh'}
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate('/inventory?tab=products&action=add-product')}
            icon={<Plus className="w-3.5 h-3.5" />}
          >
            Product & Stock
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate('/inventory?tab=transfers')}
            icon={<ArrowRightLeft className="w-3.5 h-3.5" />}
          >
            Move Stock
          </Button>

          <Link to="/sales">
            <Button size="sm" icon={<ShoppingCart className="w-3.5 h-3.5" />}>
              New Sale
            </Button>
          </Link>
        </div>
      </div>

      {/* Store Refill Callout */}
      {storeDepletedItems.length > 0 && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="text-xs font-medium text-amber-950">
              <strong>{storeDepletedItems.length}</strong>{' '}
              {storeDepletedItems.length === 1 ? 'product is' : 'products are'} out of Store stock
              but available in Godown.
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate('/inventory?tab=transfers')}
            icon={<ArrowRightLeft className="w-3.5 h-3.5" />}
            className="bg-white border-amber-300 text-amber-900 hover:bg-amber-100 shrink-0"
          >
            Refill Store
          </Button>
        </div>
      )}

      {/* Date Range Filter */}
      <div className="flex flex-wrap sm:inline-flex items-center gap-1 bg-white rounded-xl border border-slate-200/85 p-1.5">
        {PRESET_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            onClick={() => setSelectedPreset(opt.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              selectedPreset === opt.id
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {overviewError && (
        <ErrorState
          title="Could not load dashboard"
          message={(overviewError as Error).message || 'Unable to load sales data.'}
          onRetry={handleRefresh}
        />
      )}

      {isLoading && !isRefreshing && <LoadingState message="Loading dashboard..." />}

      {summary && (
        <>
          {/* 3 Core KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <MetricCard
              title="Sales"
              value={formatINR(summary.revenue)}
              icon={<IndianRupee className="w-5 h-5" />}
              accent="blue"
            />

            <MetricCard
              title="Profit"
              value={formatINR(summary.grossProfit)}
              icon={<TrendingUp className="w-5 h-5 text-emerald-600" />}
              accent="emerald"
            />

            <MetricCard
              title="Items Sold"
              value={`${summary.unitsSold} pcs`}
              subtitle={`${summary.salesCount} bills`}
              icon={<Package className="w-5 h-5 text-blue-600" />}
              accent="blue"
            />
          </div>

          {/* Stock Overview */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="min-w-0 bg-white rounded-xl border border-slate-200/85 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <Store className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-500">Store Stock</div>
                  <div className="text-xl font-bold font-mono text-slate-900">
                    {totalStoreStock} <span className="text-xs font-normal text-slate-500">pcs</span>
                  </div>
                </div>
              </div>
              <Link
                to="/inventory"
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-0.5 shrink-0"
              >
                <span>View</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="min-w-0 bg-white rounded-xl border border-slate-200/85 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <Warehouse className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-500">Godown Stock</div>
                  <div className="text-xl font-bold font-mono text-slate-900">
                    {totalGodownStock} <span className="text-xs font-normal text-slate-500">pcs</span>
                  </div>
                </div>
              </div>
              <Link
                to="/inventory?tab=transfers"
                className="text-xs font-semibold text-amber-700 hover:text-amber-800 inline-flex items-center gap-0.5 shrink-0"
              >
                <span>Move</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="min-w-0 bg-white rounded-xl border border-slate-200/85 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                    outOfStockItems.length > 0
                      ? 'bg-rose-50 text-rose-600'
                      : storeDepletedItems.length > 0
                      ? 'bg-amber-50 text-amber-600'
                      : 'bg-emerald-50 text-emerald-600'
                  }`}
                >
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-500">Out of Stock</div>
                  <div className="text-xl font-bold font-mono text-slate-900">
                    {outOfStockItems.length}{' '}
                    <span className="text-xs font-normal text-slate-500">products</span>
                  </div>
                </div>
              </div>
              <div className="text-right space-y-1 shrink-0">
                <div>
                  {outOfStockItems.length > 0 ? (
                    <Badge variant="danger">Empty</Badge>
                  ) : storeDepletedItems.length > 0 ? (
                    <Badge variant="warning">{storeDepletedItems.length} in Godown only</Badge>
                  ) : (
                    <Badge variant="success">All Stocked</Badge>
                  )}
                </div>
                <Link
                  to="/inventory"
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-0.5"
                >
                  <span>Check</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>

          {/* Recent Sales & Stock Levels */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader
                title="Recent Sales"
                action={
                  <Link
                    to="/invoices"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
                  >
                    <span>See All</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                }
              />
              <CardContent noPadding>
                {recentSales.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      title="No recent sales"
                      description="Completed bills will show up here."
                    />
                  </div>
                ) : (
                  <div
                    tabIndex={0}
                    role="region"
                    aria-label="Recent sales"
                    className="overflow-x-auto focus:outline-none"
                  >
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50/90 border-b border-slate-200/80 text-slate-600 font-semibold">
                        <tr>
                          <th className="py-2.5 px-4">Bill #</th>
                          <th className="py-2.5 px-4">Customer</th>
                          <th className="py-2.5 px-3 text-center">Items</th>
                          <th className="py-2.5 px-4 text-right">Amount</th>
                          <th className="py-2.5 px-4 text-right">Profit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {recentSales.map((sale) => (
                          <tr key={sale.id} className="hover:bg-slate-50/60">
                            <td className="py-3 px-4">
                              <span className="font-mono font-semibold text-blue-700">
                                {sale.saleNumber}
                              </span>
                              <div className="text-[11px] text-slate-400 font-mono">
                                {new Date(sale.soldAt || sale.createdAt).toLocaleTimeString('en-IN', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900 truncate max-w-[130px]">
                                {sale.customerName}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono">
                                {sale.customerPhone}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-center text-slate-700">
                              {sale.items?.length || 0}
                            </td>
                            <td className="py-3 px-4 text-right font-bold text-slate-900 font-mono">
                              ₹{Number(sale.totalAmount).toFixed(2)}
                            </td>
                            <td className="py-3 px-4 text-right font-medium text-emerald-600 font-mono">
                              {sale.grossProfit ? `₹${Number(sale.grossProfit).toFixed(2)}` : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader
                title="Stock Levels"
                action={
                  <Link
                    to="/inventory?tab=transfers"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:text-amber-800"
                  >
                    <span>Move Stock</span>
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                  </Link>
                }
              />
              <CardContent noPadding>
                {stockSummaries.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      title="No products yet"
                      description="Add products to see stock counts."
                    />
                  </div>
                ) : (
                  <div
                    tabIndex={0}
                    role="region"
                    aria-label="Stock levels"
                    className="overflow-x-auto focus:outline-none"
                  >
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50/90 border-b border-slate-200/80 text-slate-600 font-semibold">
                        <tr>
                          <th className="py-2.5 px-4">Product</th>
                          <th className="py-2.5 px-3 text-center">Store</th>
                          <th className="py-2.5 px-3 text-center">Godown</th>
                          <th className="py-2.5 px-3 text-center">Total</th>
                          <th className="py-2.5 px-4 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {[...stockSummaries]
                          .sort(
                            (a, b) =>
                              Number(a.storeQty || 0) - Number(b.storeQty || 0) ||
                              Number(a.totalQty || 0) - Number(b.totalQty || 0)
                          )
                          .slice(0, 5)
                          .map((item) => (
                            <tr key={item.productId} className="hover:bg-slate-50/60">
                              <td className="py-3 px-4">
                                <div className="font-semibold text-slate-900 truncate max-w-[150px]">
                                  {item.productName}
                                </div>
                                <div className="text-[11px] text-slate-400 font-mono">
                                  {item.sku} · {item.category}
                                </div>
                              </td>
                              <td className="py-3 px-3 text-center font-bold font-mono text-blue-700">
                                {item.storeQty}
                              </td>
                              <td className="py-3 px-3 text-center font-medium font-mono text-amber-700">
                                {item.godownQty}
                              </td>
                              <td className="py-3 px-3 text-center font-bold font-mono text-slate-900">
                                {item.totalQty}
                              </td>
                              <td className="py-3 px-4 text-right">
                                {Number(item.totalQty || 0) === 0 ? (
                                  <Badge variant="danger">Empty</Badge>
                                ) : Number(item.storeQty || 0) === 0 && Number(item.godownQty || 0) > 0 ? (
                                  <Link
                                    to="/inventory?tab=transfers"
                                    className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold text-[11px] border border-blue-200 hover:bg-blue-100"
                                  >
                                    <span>Move</span>
                                    <ChevronRight className="w-3 h-3" />
                                  </Link>
                                ) : (
                                  <Badge variant="neutral">In Stock</Badge>
                                )}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};

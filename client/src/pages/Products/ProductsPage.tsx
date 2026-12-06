import React, { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Search,
  AlertCircle,
  CheckCircle,
  Pencil,
  Tag,
  Power,
  Trash2,
  X,
  Printer,
  Boxes,
  RefreshCw,
} from 'lucide-react';
import { productService, type CreateProductInput, type UpdateProductInput } from '../../services/productService';
import { categoryService } from '../../services/categoryService';
import { locationService } from '../../services/locationService';
import { inventoryService } from '../../services/inventoryService';
import type { Product } from '../../types';
import { isOwner } from '../../types';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { LoadingState, EmptyState } from '../../components/ui/FeedbackStates';
import { PrintableStickerModal, type StickerItem } from '../../components/qr/PrintableStickerModal';
import { useAuth } from '../../hooks/useAuth';

function buildAutoSku(name: string, size?: string, color?: string, seed = '101'): string {
  const token = (val: string, maxLen: number) =>
    val.toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, maxLen);
  const parts = [
    token(name, 6) || 'ITEM',
    token(size || '', 4),
    token(color || '', 3),
    seed,
  ].filter(Boolean);
  return parts.join('-');
}

export interface ProductsPageProps {
  embedded?: boolean;
  autoOpenAdd?: boolean;
  onAutoOpenHandled?: () => void;
}

export const ProductsPage: React.FC<ProductsPageProps> = ({
  embedded = false,
  autoOpenAdd = false,
  onAutoOpenHandled,
}) => {
  const { role } = useAuth();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [quickStockProduct, setQuickStockProduct] = useState<Product | null>(null);
  const [isCategoriesModalOpen, setIsCategoriesModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [stickerPrintItems, setStickerPrintItems] = useState<StickerItem[] | null>(null);
  const [lastBatchStickers, setLastBatchStickers] = useState<StickerItem[] | null>(null);

  const canEdit = isOwner(role);

  const [autoSkuSeed, setAutoSkuSeed] = useState(() => String(Math.floor(100 + Math.random() * 900)));
  const [skuEditedManually, setSkuEditedManually] = useState(false);
  const [addOpeningStock, setAddOpeningStock] = useState(true);
  const [openingStockForm, setOpeningStockForm] = useState({
    locationId: '',
    quantity: 5,
    unitPurchaseCost: '',
  });
  const [quickStockForm, setQuickStockForm] = useState({
    locationId: '',
    quantity: 5,
    unitPurchaseCost: '',
  });
  const [quickStockError, setQuickStockError] = useState<string | null>(null);

  // Form State for Create
  const [formData, setFormData] = useState<CreateProductInput>({
    sku: '',
    name: '',
    categoryId: '',
    size: 'M',
    color: 'Navy Blue',
    unit: 'pcs',
    unitPrice: 0,
    description: '',
  });

  // Form State for Edit
  const [editFormData, setEditFormData] = useState<UpdateProductInput>({
    sku: '',
    name: '',
    categoryId: '',
    size: '',
    color: '',
    unitPrice: 0,
    description: '',
    isActive: true,
  });

  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Query Categories from real backend endpoint
  const { data: allCategories = [] } = useQuery({
    queryKey: ['categories', 'all'],
    queryFn: () => categoryService.getCategories(true),
  });
  const categories = useMemo(
    () => allCategories.filter(c => c.isActive),
    [allCategories]
  );

  const createCategoryMutation = useMutation({
    mutationFn: (name: string) => categoryService.createCategory({ name }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      setNewCategoryName('');
      setCategoryError(null);
    },
    onError: (err: any) => {
      setCategoryError(err.message || 'Failed to add category');
    },
  });

  const toggleCategoryMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      categoryService.updateCategory(id, { isActive }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      setCategoryError(null);
    },
    onError: (err: any) => {
      setCategoryError(err.message || 'Failed to update category');
    },
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: (id: string) => categoryService.deleteCategory(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      setCategoryError(null);
    },
    onError: (err: any) => {
      setCategoryError(err.message || 'Cannot delete category with products.');
    },
  });

  // Query Products
  const { data: products = [], isLoading } = useQuery({
    queryKey: ['products'],
    queryFn: () => productService.getProducts(),
  });

  const { data: locations = [] } = useQuery({
    queryKey: ['locations'],
    queryFn: () => locationService.getLocations(),
  });

  const openAddProductModal = () => {
    const newSeed = String(Math.floor(100 + Math.random() * 900));
    const defaultCatId = categories[0]?.id || '';
    const defaultGodownId = locations.find(l => l.type === 'GODOWN')?.id || locations[0]?.id || '';
    setAutoSkuSeed(newSeed);
    setSkuEditedManually(false);
    setFormData({
      sku: buildAutoSku('', 'M', 'Navy Blue', newSeed),
      name: '',
      categoryId: defaultCatId,
      size: 'M',
      color: 'Navy Blue',
      unit: 'pcs',
      unitPrice: 0,
      description: '',
    });
    setAddOpeningStock(true);
    setOpeningStockForm({
      locationId: defaultGodownId,
      quantity: 5,
      unitPurchaseCost: '',
    });
    setFormError(null);
    setIsAddModalOpen(true);
  };

  useEffect(() => {
    if (autoOpenAdd && canEdit) {
      openAddProductModal();
      onAutoOpenHandled?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenAdd, canEdit]);

  // Create Mutation (creates product + optional opening stock batch)
  const createProductMutation = useMutation({
    mutationFn: async (payload: {
      product: CreateProductInput;
      openingStock?: { locationId: string; quantity: number; unitPurchaseCost: number };
    }) => {
      const created = await productService.createProduct(payload.product);
      if (payload.openingStock) {
        const batch = await inventoryService.receiveBatch({
          productId: created.id,
          locationId: payload.openingStock.locationId,
          quantity: payload.openingStock.quantity,
          unitPurchaseCost: payload.openingStock.unitPurchaseCost,
          unitSellingPrice: created.unitPrice,
        });
        return { created, batch };
      }
      return { created, batch: null };
    },
    onSuccess: ({ created, batch }) => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['inventoryItems'] });
      queryClient.invalidateQueries({ queryKey: ['stockSummaries'] });
      setIsAddModalOpen(false);
      setFormError(null);

      if (batch) {
        const stickers: StickerItem[] = batch.items.map(i => ({
          id: i.id,
          itemCode: i.itemCode,
          productName: created.name,
          sku: created.sku,
          size: created.size,
          color: created.color,
          sellingPrice: batch.receivingRecord.unitSellingPrice,
        }));
        setLastBatchStickers(stickers);
        setStickerPrintItems(stickers);
        setSuccessMsg(`Saved "${created.name}" and added ${batch.items.length} items to stock.`);
      } else {
        setLastBatchStickers(null);
        setSuccessMsg(`Product "${created.name}" created.`);
      }
    },
    onError: (err: any) => {
      setFormError(err.message || 'Failed to save product');
    },
  });

  const quickReceiveMutation = useMutation({
    mutationFn: async (params: {
      product: Product;
      locationId: string;
      quantity: number;
      unitPurchaseCost: number;
    }) => {
      const batch = await inventoryService.receiveBatch({
        productId: params.product.id,
        locationId: params.locationId,
        quantity: params.quantity,
        unitPurchaseCost: params.unitPurchaseCost,
        unitSellingPrice: params.product.unitPrice,
      });
      return { product: params.product, batch };
    },
    onSuccess: ({ product, batch }) => {
      queryClient.invalidateQueries({ queryKey: ['inventoryItems'] });
      queryClient.invalidateQueries({ queryKey: ['stockSummaries'] });
      const stickers: StickerItem[] = batch.items.map(i => ({
        id: i.id,
        itemCode: i.itemCode,
        productName: product.name,
        sku: product.sku,
        size: product.size,
        color: product.color,
        sellingPrice: batch.receivingRecord.unitSellingPrice,
      }));
      setQuickStockProduct(null);
      setQuickStockError(null);
      setLastBatchStickers(stickers);
      setStickerPrintItems(stickers);
      setSuccessMsg(`Added ${batch.items.length} items of "${product.name}" to stock.`);
    },
    onError: (err: any) => {
      setQuickStockError(err.message || 'Failed to add stock');
    },
  });

  // Edit Mutation
  const updateProductMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateProductInput }) =>
      productService.updateProduct(id, data),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setEditingProduct(null);
      setSuccessMsg(`Product "${updated.name}" updated.`);
      setTimeout(() => setSuccessMsg(null), 3500);
      setFormError(null);
    },
    onError: (err: any) => {
      setFormError(err.message || 'Failed to update product');
    },
  });

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formData.name.trim()) {
      setFormError('Product name is required');
      return;
    }
    const effectiveCategoryId = formData.categoryId || categories[0]?.id || '';
    if (!effectiveCategoryId) {
      setFormError('Please select a category');
      return;
    }
    if (formData.unitPrice <= 0) {
      setFormError('Selling price must be greater than zero');
      return;
    }

    const finalSku =
      formData.sku.trim() || buildAutoSku(formData.name, formData.size, formData.color, autoSkuSeed);

    let openingStockPayload: { locationId: string; quantity: number; unitPurchaseCost: number } | undefined;
    if (addOpeningStock && locations.length > 0) {
      const targetLocId =
        openingStockForm.locationId ||
        locations.find(l => l.type === 'GODOWN')?.id ||
        locations[0]?.id ||
        '';
      if (!targetLocId) {
        setFormError('Please select a stock location');
        return;
      }
      if (openingStockForm.quantity < 1) {
        setFormError('Opening stock quantity must be at least 1');
        return;
      }
      const parsedCost = Number(openingStockForm.unitPurchaseCost);
      if (openingStockForm.unitPurchaseCost === '' || isNaN(parsedCost) || parsedCost < 0) {
        setFormError('Please enter a valid cost price per piece');
        return;
      }
      openingStockPayload = {
        locationId: targetLocId,
        quantity: openingStockForm.quantity,
        unitPurchaseCost: parsedCost,
      };
    }

    createProductMutation.mutate({
      product: {
        ...formData,
        sku: finalSku.toUpperCase(),
        categoryId: effectiveCategoryId,
      },
      openingStock: openingStockPayload,
    });
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setFormError(null);

    if (!editFormData.name?.trim()) {
      setFormError('Product name is required');
      return;
    }
    if ((editFormData.unitPrice ?? 0) <= 0) {
      setFormError('Selling price must be greater than zero');
      return;
    }

    updateProductMutation.mutate({
      id: editingProduct.id,
      data: editFormData,
    });
  };

  // Filter products
  const categoryNames = ['all', ...Array.from(new Set(categories.map(c => c.name)))];

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: products.length };
    products.forEach(p => {
      if (p.category) {
        counts[p.category] = (counts[p.category] || 0) + 1;
      }
    });
    return counts;
  }, [products]);

  const filteredProducts = products.filter(p => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.size && p.size.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (p.color && p.color.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesCategory = categoryFilter === 'all' || p.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const openQuickStockForProduct = (p: Product) => {
    const defaultGodownId = locations.find(l => l.type === 'GODOWN')?.id || locations[0]?.id || '';
    setQuickStockProduct(p);
    setQuickStockForm({
      locationId: defaultGodownId,
      quantity: 5,
      unitPurchaseCost: '',
    });
    setQuickStockError(null);
  };

  return (
    <div className={embedded ? 'space-y-4' : 'space-y-6'}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {!embedded ? (
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Products
          </h1>
        ) : (
          <p className="text-xs text-slate-500">
            Add products, adjust prices, or restock directly from any item.
          </p>
        )}

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setCategoryError(null);
                setIsCategoriesModalOpen(true);
              }}
              icon={<Tag className="w-3.5 h-3.5" />}
            >
              Categories
            </Button>
            <Button
              size="sm"
              onClick={openAddProductModal}
              icon={<Plus className="w-3.5 h-3.5" />}
            >
              Add Product & Stock
            </Button>
          </div>
        )}
      </div>

      {successMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          {lastBatchStickers && lastBatchStickers.length > 0 && (
            <button
              type="button"
              onClick={() => setStickerPrintItems(lastBatchStickers)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 bg-white px-2.5 py-1 rounded-md border border-emerald-300 hover:bg-emerald-100 shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print {lastBatchStickers.length} Stickers</span>
            </button>
          )}
        </div>
      )}

      {/* Filter Bar */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by SKU, name, size or colour..."
            className="w-full pl-9 pr-9 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 p-0.5"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Category Filter Chips (One-tap touch friendly) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {categoryNames.map(c => {
            const isActive = categoryFilter === c;
            const count = categoryCounts[c] ?? 0;
            return (
              <button
                key={c}
                type="button"
                onClick={() => setCategoryFilter(c)}
                className={`shrink-0 text-xs px-3 py-1.5 rounded-full font-medium transition active:scale-95 flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span>{c === 'all' ? 'All' : c}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                    isActive ? 'bg-blue-700/80 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Products Presentation */}
      <Card>
        <CardHeader title={`All Products (${filteredProducts.length})`} />
        <CardContent className="p-0">
          {isLoading ? (
            <LoadingState message="Loading products..." />
          ) : filteredProducts.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No products found"
                description="Try clearing your search or add a new product."
                action={
                  canEdit ? (
                    <Button size="sm" onClick={openAddProductModal}>
                      Add Product & Stock
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <>
              {/* Mobile Touch Cards (< md) */}
              <div className="md:hidden divide-y divide-slate-100">
                {filteredProducts.map((p) => (
                  <div key={p.id} className="p-4 space-y-2.5 active:bg-slate-50/80 transition-colors">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-xs text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 break-all">
                            {p.sku}
                          </span>
                          <Badge variant={p.status === 'active' ? 'success' : 'neutral'}>
                            {p.status.toUpperCase()}
                          </Badge>
                        </div>
                        <h4 className="text-sm font-semibold text-slate-900 leading-snug break-words">{p.name}</h4>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-sm font-bold text-slate-900 font-mono block">
                          ₹{p.unitPrice.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </span>
                        <span className="text-[10px] text-slate-400">Retail Price</span>
                      </div>
                    </div>

                    {p.description && (
                      <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed break-words">
                        {p.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="min-w-0 flex-1 flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                          {p.category}
                        </span>
                        {p.size && (
                          <span className="text-[11px] font-mono font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                            Size {p.size}
                          </span>
                        )}
                        {p.color && (
                          <span className="text-[11px] text-slate-600 bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                            {p.color}
                          </span>
                        )}
                      </div>

                      {canEdit && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openQuickStockForProduct(p)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-lg transition"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Stock</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProduct(p);
                              setEditFormData({
                                sku: p.sku,
                                name: p.name,
                                categoryId: p.categoryId || (categories.find(c => c.name === p.category)?.id || ''),
                                size: p.size || '',
                                color: p.color || '',
                                unitPrice: p.unitPrice,
                                description: p.description || '',
                                isActive: p.status === 'active',
                              });
                              setFormError(null);
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 px-2 py-1 rounded-lg hover:bg-blue-50 transition"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                        </div>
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
                      <th className="py-3 px-4">SKU / Code</th>
                      <th className="py-3 px-4">Product Name</th>
                      <th className="py-3 px-4">Size</th>
                      <th className="py-3 px-4">Colour</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4 text-right">Selling Price</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      {canEdit && <th className="py-3 px-4 text-center">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredProducts.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">{p.sku}</td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{p.name}</div>
                          {p.description && (
                            <div className="text-[11px] text-slate-400 truncate max-w-xs">{p.description}</div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {p.size ? (
                            <span className="font-mono font-bold bg-slate-100 text-slate-800 px-2 py-0.5 rounded border border-slate-200">
                              {p.size}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {p.color ? (
                            <span className="font-medium text-slate-700 bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                              {p.color}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-600">{p.category}</td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">
                          ₹{p.unitPrice.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <Badge variant={p.status === 'active' ? 'success' : 'neutral'}>
                            {p.status.toUpperCase()}
                          </Badge>
                        </td>
                        {canEdit && (
                          <td className="py-3 px-4 text-center">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openQuickStockForProduct(p)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-1 rounded transition"
                                title="Add Stock"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Stock</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingProduct(p);
                                  setEditFormData({
                                    sku: p.sku,
                                    name: p.name,
                                    categoryId: p.categoryId || (categories.find(c => c.name === p.category)?.id || ''),
                                    size: p.size || '',
                                    color: p.color || '',
                                    unitPrice: p.unitPrice,
                                    description: p.description || '',
                                    isActive: p.status === 'active',
                                  });
                                  setFormError(null);
                                }}
                                className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded transition"
                                title="Edit Product"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Add Product (+ Optional Opening Stock) Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Add Product"
      >
        <form onSubmit={handleFormSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2 text-xs text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <Input
            label="Product Name"
            placeholder="e.g. Slim Fit Cotton Shirt"
            value={formData.name}
            onChange={(e) => {
              const name = e.target.value;
              setFormData(prev => ({
                ...prev,
                name,
                sku: skuEditedManually ? prev.sku : buildAutoSku(name, prev.size, prev.color, autoSkuSeed),
              }));
            }}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Size"
              placeholder="e.g. M, L, 32"
              value={formData.size || ''}
              onChange={(e) => {
                const size = e.target.value;
                setFormData(prev => ({
                  ...prev,
                  size,
                  sku: skuEditedManually ? prev.sku : buildAutoSku(prev.name, size, prev.color, autoSkuSeed),
                }));
              }}
            />

            <Input
              label="Colour"
              placeholder="e.g. Navy Blue"
              value={formData.color || ''}
              onChange={(e) => {
                const color = e.target.value;
                setFormData(prev => ({
                  ...prev,
                  color,
                  sku: skuEditedManually ? prev.sku : buildAutoSku(prev.name, prev.size, color, autoSkuSeed),
                }));
              }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Category"
              value={formData.categoryId || (categories[0]?.id || '')}
              onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
              options={categories.map(c => ({
                label: c.name,
                value: c.id,
              }))}
              required
            />

            <Input
              label="Selling Price (₹)"
              type="number"
              inputMode="decimal"
              placeholder="e.g. 1299"
              value={formData.unitPrice || ''}
              onChange={(e) => setFormData({ ...formData, unitPrice: parseFloat(e.target.value) || 0 })}
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-slate-700">
                SKU (Auto-filled)
              </label>
              <button
                type="button"
                onClick={() => {
                  const seed = String(Math.floor(100 + Math.random() * 900));
                  setAutoSkuSeed(seed);
                  setSkuEditedManually(false);
                  setFormData(prev => ({
                    ...prev,
                    sku: buildAutoSku(prev.name, prev.size, prev.color, seed),
                  }));
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Auto</span>
              </button>
            </div>
            <input
              type="text"
              value={formData.sku}
              onChange={(e) => {
                setSkuEditedManually(true);
                setFormData({ ...formData, sku: e.target.value.toUpperCase() });
              }}
              placeholder="Auto-generated if left blank"
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono uppercase focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
            />
          </div>

          {locations.length > 0 && (
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <Boxes className="w-4 h-4 text-blue-600" />
                  <span>Add stock & print QR stickers now</span>
                </span>
                <input
                  type="checkbox"
                  checked={addOpeningStock}
                  onChange={(e) => setAddOpeningStock(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
              </label>

              {addOpeningStock && (
                <div className="space-y-3 pt-2 border-t border-slate-200/80">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Select
                      label="Location"
                      value={
                        openingStockForm.locationId ||
                        locations.find(l => l.type === 'GODOWN')?.id ||
                        locations[0]?.id ||
                        ''
                      }
                      onChange={(e) =>
                        setOpeningStockForm(prev => ({ ...prev, locationId: e.target.value }))
                      }
                      options={locations.map(l => ({
                        label: `${l.name} (${l.type})`,
                        value: l.id,
                      }))}
                    />

                    <Input
                      label="Cost Price (₹)"
                      type="number"
                      min={0}
                      step="0.01"
                      inputMode="decimal"
                      placeholder="Cost per piece"
                      value={openingStockForm.unitPurchaseCost}
                      onChange={(e) =>
                        setOpeningStockForm(prev => ({ ...prev, unitPurchaseCost: e.target.value }))
                      }
                      required={addOpeningStock}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-slate-700">Quantity</label>
                      <div className="flex items-center gap-1">
                        {[5, 10, 20].map(q => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => setOpeningStockForm(prev => ({ ...prev, quantity: q }))}
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold border transition ${
                              openingStockForm.quantity === q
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
                      value={openingStockForm.quantity}
                      onChange={(e) =>
                        setOpeningStockForm(prev => ({
                          ...prev,
                          quantity: Math.max(1, parseInt(e.target.value, 10) || 1),
                        }))
                      }
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="pt-3 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsAddModalOpen(false)}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              loading={createProductMutation.isPending}
              className="w-full sm:w-auto"
            >
              {addOpeningStock && locations.length > 0 ? 'Save & Print Stickers' : 'Save Product'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Product Modal */}
      {editingProduct && (
        <Modal
          isOpen={true}
          onClose={() => setEditingProduct(null)}
          title="Edit Product"
          subtitle={editingProduct.sku}
        >
          <form onSubmit={handleEditSubmit} className="space-y-4">
            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2 text-xs text-rose-700">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Product SKU Code"
                value={editFormData.sku || ''}
                onChange={(e) => setEditFormData({ ...editFormData, sku: e.target.value.toUpperCase() })}
                required
              />

              <Select
                label="Category"
                value={editFormData.categoryId || ''}
                onChange={(e) => setEditFormData({ ...editFormData, categoryId: e.target.value })}
                options={categories.map(c => ({
                  label: c.name,
                  value: c.id,
                }))}
                required
              />
            </div>

            <Input
              label="Product Title / Name"
              value={editFormData.name || ''}
              onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Size"
                value={editFormData.size || ''}
                onChange={(e) => setEditFormData({ ...editFormData, size: e.target.value })}
              />

              <Input
                label="Colour"
                value={editFormData.color || ''}
                onChange={(e) => setEditFormData({ ...editFormData, color: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Selling Price (₹)"
                type="number"
                inputMode="decimal"
                value={editFormData.unitPrice || ''}
                onChange={(e) => setEditFormData({ ...editFormData, unitPrice: parseFloat(e.target.value) || 0 })}
                required
              />

              <div className="flex items-center gap-2 pt-6">
                <input
                  type="checkbox"
                  id="edit-product-active"
                  checked={editFormData.isActive !== false}
                  onChange={(e) => setEditFormData({ ...editFormData, isActive: e.target.checked })}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                />
                <label htmlFor="edit-product-active" className="text-xs font-medium text-slate-700">
                  Active in Catalog
                </label>
              </div>
            </div>

            <div className="pt-3 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditingProduct(null)}
                className="w-full sm:w-auto"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                loading={updateProductMutation.isPending}
                className="w-full sm:w-auto"
              >
                Save Changes
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Manage Categories Modal */}
      {isCategoriesModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsCategoriesModalOpen(false)}
          title="Categories"
        >
          <div className="space-y-4 text-xs">
            {categoryError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2 text-rose-700">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                <span>{categoryError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newCategoryName.trim()) {
                  setCategoryError('Enter a category name.');
                  return;
                }
                createCategoryMutation.mutate(newCategoryName.trim());
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="New category name..."
                className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
              />
              <Button
                type="submit"
                size="sm"
                loading={createCategoryMutation.isPending}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                Add
              </Button>
            </form>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-72 overflow-y-auto">
              {allCategories.length === 0 ? (
                <div className="p-4 text-center text-slate-500">No categories yet.</div>
              ) : (
                allCategories.map((cat) => (
                  <div key={cat.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-white">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-slate-900 truncate">{cat.name}</span>
                      <Badge variant={cat.isActive ? 'success' : 'neutral'}>
                        {cat.isActive ? 'Active' : 'Hidden'}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          toggleCategoryMutation.mutate({ id: cat.id, isActive: !cat.isActive })
                        }
                        className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded transition"
                        title={cat.isActive ? 'Hide' : 'Show'}
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCategoryMutation.mutate(cat.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={() => setIsCategoriesModalOpen(false)}>
                Done
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Quick Restock Modal for Existing Product */}
      {quickStockProduct && (
        <Modal
          isOpen={true}
          onClose={() => setQuickStockProduct(null)}
          title="Add Stock"
          subtitle={`${quickStockProduct.name} · ₹${quickStockProduct.unitPrice}`}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setQuickStockError(null);
              const cost = Number(quickStockForm.unitPurchaseCost);
              if (!quickStockForm.locationId) {
                setQuickStockError('Select a location.');
                return;
              }
              if (quickStockForm.quantity < 1) {
                setQuickStockError('Quantity must be at least 1.');
                return;
              }
              if (quickStockForm.unitPurchaseCost === '' || isNaN(cost) || cost < 0) {
                setQuickStockError('Enter a valid cost price.');
                return;
              }
              quickReceiveMutation.mutate({
                product: quickStockProduct,
                locationId: quickStockForm.locationId,
                quantity: quickStockForm.quantity,
                unitPurchaseCost: cost,
              });
            }}
            className="space-y-4"
          >
            {quickStockError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2 text-xs text-rose-700">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                <span>{quickStockError}</span>
              </div>
            )}

            <Select
              label="Location"
              value={quickStockForm.locationId}
              onChange={(e) => setQuickStockForm(prev => ({ ...prev, locationId: e.target.value }))}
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
                      onClick={() => setQuickStockForm(prev => ({ ...prev, quantity: q }))}
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold border transition ${
                        quickStockForm.quantity === q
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
                value={quickStockForm.quantity}
                onChange={(e) =>
                  setQuickStockForm(prev => ({
                    ...prev,
                    quantity: Math.max(1, parseInt(e.target.value, 10) || 1),
                  }))
                }
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
                required
              />
            </div>

            <Input
              label="Cost Price (₹)"
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              placeholder="Cost per piece"
              value={quickStockForm.unitPurchaseCost}
              onChange={(e) =>
                setQuickStockForm(prev => ({ ...prev, unitPurchaseCost: e.target.value }))
              }
              required
            />

            <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setQuickStockProduct(null)}
                className="w-full sm:w-auto"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                loading={quickReceiveMutation.isPending}
                className="w-full sm:w-auto"
              >
                Add Stock & Print Stickers
              </Button>
            </div>
          </form>
        </Modal>
      )}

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

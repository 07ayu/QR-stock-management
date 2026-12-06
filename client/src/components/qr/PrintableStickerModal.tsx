import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, X, Tag } from 'lucide-react';
import { Button } from '../ui/Button';

export interface StickerItem {
  id: string;
  itemCode: string;
  productName: string;
  sku: string;
  size?: string | null;
  color?: string | null;
  sellingPrice: number | string;
}

interface PrintableStickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  items: StickerItem[];
}

export const PrintableStickerModal: React.FC<PrintableStickerModalProps> = ({
  isOpen,
  onClose,
  title = 'Print QR Stickers',
  subtitle = 'Ready to print and stick on each item',
  items,
}) => {
  const [qrDataUrls, setQrDataUrls] = useState<Record<string, string>>({});
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!isOpen || items.length === 0) return;

    let isMounted = true;

    const generateAll = async () => {
      setGenerating(true);
      const urls: Record<string, string> = {};
      for (const item of items) {
        try {
          const url = await QRCode.toDataURL(item.itemCode, {
            width: 140,
            margin: 1,
            errorCorrectionLevel: 'M',
            color: { dark: '#000000', light: '#ffffff' },
          });
          urls[item.itemCode] = url;
        } catch (err) {
          console.error(`QR generation error for ${item.itemCode}:`, err);
        }
      }
      if (isMounted) {
        setQrDataUrls(urls);
        setGenerating(false);
      }
    };

    generateAll();

    return () => {
      isMounted = false;
    };
  }, [isOpen, items]);

  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/80 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header - Hidden on Print */}
        <div className="print:hidden flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
          <div>
            <div className="flex items-center gap-2">
              <Tag className="w-5 h-5 text-blue-600" />
              <h3 className="text-lg font-bold text-slate-900">{title}</h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handlePrint}
              disabled={generating}
              icon={<Printer className="w-4 h-4" />}
            >
              Print All ({items.length} Labels)
            </Button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/50 transition-colors"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sticker Sheet Container */}
        <div className="p-6 overflow-y-auto flex-1 bg-slate-100 print:bg-white print:p-0 print:m-0 print:overflow-visible">
          {generating ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Generating QR barcodes...
            </div>
          ) : (
            <div
              id="printable-sticker-sheet"
              className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 print:grid-cols-2 print:gap-3 print:p-2"
            >
              {items.map((item) => {
                const qrUrl = qrDataUrls[item.itemCode];
                return (
                  <div
                    key={item.itemCode}
                    className="bg-white border-2 border-slate-800 rounded-lg p-3 text-slate-900 flex flex-col justify-between shadow-xs print:shadow-none print:break-inside-avoid print:border-black"
                    style={{ minHeight: '190px' }}
                  >
                    {/* Top Row: SKU */}
                    <div className="flex justify-end items-center border-b border-slate-200 pb-1 mb-2">
                      <span className="font-mono text-[10px] font-bold text-slate-600">
                        {item.sku}
                      </span>
                    </div>

                    {/* Middle Section: QR + Details */}
                    <div className="flex items-center gap-3">
                      {qrUrl ? (
                        <img
                          src={qrUrl}
                          alt={item.itemCode}
                          className="w-24 h-24 shrink-0 border border-slate-200 p-0.5 rounded bg-white"
                        />
                      ) : (
                        <div className="w-24 h-24 shrink-0 bg-slate-100 flex items-center justify-center text-[10px] text-slate-400">
                          Loading...
                        </div>
                      )}

                      <div className="flex-1 space-y-1 min-w-0">
                        <div className="font-bold text-xs leading-tight text-slate-900 line-clamp-2">
                          {item.productName}
                        </div>

                        {(item.size || item.color) && (
                          <div className="flex flex-wrap gap-1 text-[10px]">
                            {item.size && (
                              <span className="font-bold bg-slate-100 px-1.5 py-0.5 rounded border border-slate-300">
                                Size: {item.size}
                              </span>
                            )}
                            {item.color && (
                              <span className="bg-slate-100 px-1.5 py-0.5 rounded border border-slate-300">
                                {item.color}
                              </span>
                            )}
                          </div>
                        )}

                        <div className="text-sm font-black text-slate-950 pt-0.5">
                          ₹{Number(item.sellingPrice).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </div>
                      </div>
                    </div>

                    {/* Bottom Row: Item Code */}
                    <div className="mt-2 pt-1 border-t border-slate-200 flex justify-center items-center text-[10px]">
                      <span className="font-mono font-bold tracking-wider text-slate-900">
                        {item.itemCode}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer - Hidden on Print */}
        <div className="print:hidden px-6 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Done
          </Button>
          <Button
            size="sm"
            onClick={handlePrint}
            disabled={generating}
            icon={<Printer className="w-4 h-4" />}
          >
            Print Stickers
          </Button>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useId, useRef, useState, useCallback } from 'react';
import { Html5Qrcode, Html5QrcodeScannerState } from 'html5-qrcode';
import { Camera, X, AlertCircle, Keyboard, RefreshCw, CheckCircle2 } from 'lucide-react';

export interface ScanFeedback {
  ok: boolean;
  message?: string;
}

interface QrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanSuccess: (decodedText: string) => void | ScanFeedback | Promise<void | ScanFeedback>;
  title?: string;
  description?: string;
  continuous?: boolean;
  doneLabel?: string;
}

function playScanFeedback(ok: boolean) {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(ok ? 80 : [60, 40, 60]);
    }
  } catch {
    // Ignore vibration errors
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = ok ? 880 : 280;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (ok ? 0.11 : 0.22));
    osc.onended = () => {
      void ctx.close().catch(() => {});
    };
  } catch {
    // Ignore audio errors when blocked by autoplay policy
  }
}

function getCameraErrorMessage(err: unknown): string {
  const errName =
    typeof err === 'object' && err !== null && 'name' in err
      ? String((err as { name?: unknown }).name || '')
      : '';
  const errMsg = err instanceof Error ? err.message : String(err);
  const combined = `${errName} ${errMsg}`;

  if (
    combined.includes('NotAllowedError') ||
    combined.includes('PermissionDeniedError') ||
    combined.includes('Permission')
  ) {
    return 'Camera access was blocked. Allow camera permission in browser settings and retry, or type the code.';
  }
  if (
    combined.includes('NotFoundError') ||
    combined.includes('DevicesNotFoundError') ||
    combined.toLowerCase().includes('no camera')
  ) {
    return 'No camera found on this device. Please type the code instead.';
  }
  if (combined.includes('NotReadableError') || combined.includes('TrackStartError')) {
    return 'Camera is in use by another app or tab. Close it and retry, or type the code.';
  }
  if (combined.includes('OverconstrainedError')) {
    return 'Camera settings were not supported. Please retry or type the code.';
  }
  if (combined.includes('not supported') || combined.includes('mediaDevices')) {
    return 'Camera requires HTTPS (or localhost). Switch to https:// or type the code.';
  }
  return `Camera could not start: ${errMsg}`;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  isOpen,
  onClose,
  onScanSuccess,
  title = 'Scan Item QR',
  description = 'Point your camera at the tag QR code',
  continuous = false,
  doneLabel = 'Done',
}) => {
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [activeTab, setActiveTab] = useState<'camera' | 'manual'>('camera');
  const [isInitializing, setIsInitializing] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  const [scanStatus, setScanStatus] = useState<ScanFeedback | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const stopPromiseRef = useRef<Promise<void>>(Promise.resolve());
  const onScanSuccessRef = useRef(onScanSuccess);
  const onCloseRef = useRef(onClose);
  const continuousRef = useRef(continuous);
  const lastScanRef = useRef<{ code: string; at: number } | null>(null);
  const handlingScanRef = useRef(false);

  useEffect(() => {
    onScanSuccessRef.current = onScanSuccess;
  }, [onScanSuccess]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    continuousRef.current = continuous;
  }, [continuous]);

  useEffect(() => {
    if (!isOpen) {
      lastScanRef.current = null;
      handlingScanRef.current = false;
    }
  }, [isOpen]);

  const handleClose = useCallback(() => {
    setScanStatus(null);
    setManualCode('');
    lastScanRef.current = null;
    handlingScanRef.current = false;
    onCloseRef.current();
  }, []);

  const rawId = useId();
  const scannerElementId = `pwa-qr-reader-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const stopScanner = useCallback((): Promise<void> => {
    const scanner = scannerRef.current;
    if (!scanner) {
      return stopPromiseRef.current;
    }
    scannerRef.current = null;

    const cleanup = async () => {
      try {
        const state = scanner.getState();
        if (
          state === Html5QrcodeScannerState.SCANNING ||
          state === Html5QrcodeScannerState.PAUSED
        ) {
          await scanner.stop();
        }
      } catch {
        // Ignore stop errors if stream was already closed
      }
      try {
        scanner.clear();
      } catch {
        // Ignore clear errors if DOM container already unmounted
      }
    };

    const next = stopPromiseRef.current.then(cleanup, cleanup);
    stopPromiseRef.current = next;
    return next;
  }, []);

  useEffect(() => {
    if (!isOpen || activeTab !== 'camera') {
      void stopScanner();
      return;
    }

    let isCancelled = false;

    const startScanner = async () => {
      setIsInitializing(true);
      setCameraError(null);

      await stopScanner();
      await new Promise((resolve) => setTimeout(resolve, 120));
      if (isCancelled) return;

      if (
        typeof window === 'undefined' ||
        !window.isSecureContext ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setCameraError(
          'Camera requires HTTPS (or localhost). If opened over a LAN IP (http://...), use https:// or type the code.'
        );
        setIsInitializing(false);
        return;
      }

      if (!document.getElementById(scannerElementId)) {
        setIsInitializing(false);
        return;
      }

      const scanner = new Html5Qrcode(scannerElementId);
      scannerRef.current = scanner;

      const scanConfig = {
        fps: 10,
        qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
          const minSide = Math.min(viewfinderWidth, viewfinderHeight);
          const size = Math.max(50, Math.min(240, Math.floor(minSide * 0.72), minSide - 16));
          return { width: size, height: size };
        },
      };

      const handleDecoded = async (decodedText: string) => {
        if (isCancelled || handlingScanRef.current) return;

        const clean = decodedText.trim().toUpperCase();
        const now = Date.now();
        if (
          continuousRef.current &&
          lastScanRef.current &&
          lastScanRef.current.code === clean &&
          now - lastScanRef.current.at < 1800
        ) {
          return;
        }

        handlingScanRef.current = true;
        lastScanRef.current = { code: clean, at: now };

        try {
          if (!continuousRef.current) {
            isCancelled = true;
            playScanFeedback(true);
            void stopScanner();
            await onScanSuccessRef.current(decodedText);
            setScanStatus(null);
            onCloseRef.current();
            return;
          }

          const result = await onScanSuccessRef.current(decodedText);
          if (isCancelled) return;

          const ok = result ? result.ok : true;
          playScanFeedback(ok);
          setScanStatus({
            ok,
            message: result?.message || (ok ? `Added ${clean}` : 'Could not add item'),
          });
        } finally {
          handlingScanRef.current = false;
        }
      };

      const startWithSource = (cameraIdOrConfig: string | { facingMode: 'environment' | 'user' }) =>
        scanner.start(
          cameraIdOrConfig,
          scanConfig,
          (text) => {
            void handleDecoded(text);
          },
          () => {
            // Frame scan failure is normal for unfocused frames
          }
        );

      try {
        try {
          await startWithSource({ facingMode: 'environment' });
        } catch (primaryErr: unknown) {
          const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
          const isPermissionDenied =
            msg.includes('NotAllowedError') ||
            msg.includes('PermissionDeniedError') ||
            msg.includes('Permission');

          if (isPermissionDenied || isCancelled) {
            throw primaryErr;
          }

          const cameras = await Html5Qrcode.getCameras().catch(() => []);
          if (isCancelled) return;

          if (cameras.length > 0) {
            const preferred =
              cameras.find((c) => /back|rear|environment/i.test(c.label)) ?? cameras[0];
            await startWithSource(preferred.id);
          } else {
            await startWithSource({ facingMode: 'user' });
          }
        }

        if (isCancelled) {
          await stopScanner();
        }
      } catch (err: unknown) {
        if (scannerRef.current === scanner) {
          scannerRef.current = null;
        }
        try {
          scanner.clear();
        } catch {
          // Ignore clear failure
        }
        if (!isCancelled) {
          setCameraError(getCameraErrorMessage(err));
        }
      } finally {
        if (!isCancelled) {
          setIsInitializing(false);
        }
      }
    };

    void startScanner();

    return () => {
      isCancelled = true;
      void stopScanner();
    };
  }, [isOpen, activeTab, retryToken, scannerElementId, stopScanner]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = manualCode.trim().toUpperCase();
    if (!code) return;

    const result = await onScanSuccess(code);
    setManualCode('');

    if (continuous) {
      const ok = result ? result.ok : true;
      playScanFeedback(ok);
      setScanStatus({
        ok,
        message: result?.message || (ok ? `Added ${code}` : 'Could not add item'),
      });
    } else {
      handleClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{description}</p>
          </div>
          <button
            onClick={() => {
              void stopScanner();
              handleClose();
            }}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/50 transition-colors"
            aria-label="Close scanner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode selector */}
        <div className="flex border-b border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => setActiveTab('camera')}
            className={`flex-1 py-3 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
              activeTab === 'camera'
                ? 'border-blue-600 text-blue-600 bg-blue-50/40'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Camera className="w-4 h-4" />
            Camera
          </button>
          <button
            type="button"
            onClick={() => {
              void stopScanner();
              setActiveTab('manual');
            }}
            className={`flex-1 py-3 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
              activeTab === 'manual'
                ? 'border-blue-600 text-blue-600 bg-blue-50/40'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Keyboard className="w-4 h-4" />
            Type Code
          </button>
        </div>

        {/* Content body */}
        <div className="p-5 space-y-3">
          {scanStatus && (
            <div
              className={`p-3 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
                scanStatus.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {scanStatus.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{scanStatus.message}</span>
            </div>
          )}

          {activeTab === 'camera' ? (
            <div>
              {cameraError ? (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-center">
                  <AlertCircle className="w-8 h-8 text-amber-600 mx-auto mb-2" />
                  <p className="text-xs text-amber-900 font-medium mb-1">Camera Unavailable</p>
                  <p className="text-xs text-amber-700 mb-3">{cameraError}</p>
                  <div className="flex items-center justify-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setRetryToken((t) => t + 1)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-amber-100/60 text-amber-900 border border-amber-300 rounded-lg text-xs font-medium transition"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Retry
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('manual')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-medium transition"
                    >
                      Type Code Instead
                    </button>
                  </div>
                </div>
              ) : (
                <div className="relative rounded-lg overflow-hidden bg-slate-900 border border-slate-200">
                  <div id={scannerElementId} className="w-full min-h-[260px] flex items-center justify-center" />
                  {isInitializing && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/80 text-white text-xs gap-2">
                      <div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Starting camera...</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={(e) => void handleManualSubmit(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Item Code
                </label>
                <input
                  type="text"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="e.g. ITM-2611-0000001"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-mono uppercase"
                  autoFocus
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Enter the code printed on the tag.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                {!continuous && (
                  <button
                    type="button"
                    onClick={() => {
                      void stopScanner();
                      handleClose();
                    }}
                    className="px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={!manualCode.trim()}
                  className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg transition"
                >
                  {continuous ? 'Add Item' : 'Done'}
                </button>
              </div>
            </form>
          )}

          {continuous && (
            <button
              type="button"
              onClick={() => {
                void stopScanner();
                handleClose();
              }}
              className="w-full min-h-[48px] bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-sm font-bold rounded-xl transition-colors shadow-xs"
            >
              {doneLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

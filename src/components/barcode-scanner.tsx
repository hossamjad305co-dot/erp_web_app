'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Camera, Keyboard, AlertCircle, X, Search, Check, Smartphone, Monitor } from 'lucide-react';
import { useTranslation } from './rtl-provider';

interface Product {
  id: number;
  code: string;
  barcode: string;
  name_ar: string;
  name_en: string;
  retail_price: number;
  current_stock: number;
}

interface BarcodeScannerProps {
  onScan: (barcode: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}

export default function BarcodeScanner({ onScan, placeholder, autoFocus = false }: BarcodeScannerProps) {
  const { locale } = useTranslation();
  const [manualInput, setManualInput] = useState('');
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [hasDetector, setHasDetector] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationFrameId = useRef<number | null>(null);

  // Check for native BarcodeDetector support
  useEffect(() => {
    if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
      setHasDetector(true);
    }
    fetchProducts();
  }, []);

  const fetchProducts = async () => {
    try {
      const res = await fetch('/api/products');
      if (res.ok) {
        const data = await res.json();
        setProducts(data.products || []);
      }
    } catch (err) {
      console.error('Error fetching products for scanner simulation:', err);
    }
  };

  // Global USB Barcode Scanner Event Listener
  useEffect(() => {
    let accumulated = '';
    let lastKeyTime = Date.now();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta') {
        return;
      }

      // If typing in another input (other than manual barcode input), ignore
      if (
        document.activeElement &&
        (document.activeElement.tagName === 'INPUT' ||
         document.activeElement.tagName === 'TEXTAREA' ||
         document.activeElement.tagName === 'SELECT')
      ) {
        if (document.activeElement.id !== 'manual-barcode-input') {
          return;
        }
      }

      const now = Date.now();
      if (now - lastKeyTime > 50) {
        accumulated = '';
      }
      lastKeyTime = now;

      if (e.key === 'Enter') {
        if (accumulated.trim().length >= 3) {
          onScan(accumulated.trim());
          accumulated = '';
          e.preventDefault();
        }
      } else if (e.key.length === 1) {
        accumulated += e.key;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onScan]);

  // Handle manual submit
  const handleManualSubmit = () => {
    if (manualInput.trim()) {
      onScan(manualInput.trim());
      setManualInput('');
    }
  };

  const handleManualKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      handleManualSubmit();
    }
  };

  // Start Camera Scanning
  const startCamera = async () => {
    setCameraError('');
    setIsCameraActive(true);

    try {
      const constraints = {
        video: { facingMode: 'environment', width: { ideal: 640 }, height: { ideal: 480 } }
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
        
        // Start detection loop
        if ('BarcodeDetector' in window) {
          startDetectionLoop();
        }
      }
    } catch (err: any) {
      console.error('Camera access error:', err);
      setCameraError(locale === 'ar' ? 'عذراً، لم نتمكن من الوصول للكاميرا.' : 'Failed to access camera.');
    }
  };

  // Stop Camera
  const stopCamera = () => {
    if (animationFrameId.current) {
      cancelAnimationFrame(animationFrameId.current);
      animationFrameId.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setIsCameraActive(false);
  };

  // Native Barcode Detection Loop
  const startDetectionLoop = () => {
    const detector = new (window as any).BarcodeDetector({
      formats: ['code_128', 'ean_13', 'ean_8', 'qr_code', 'upc_a']
    });

    const detect = async () => {
      if (!isCameraActive || !videoRef.current || videoRef.current.readyState < 2) {
        animationFrameId.current = requestAnimationFrame(detect);
        return;
      }

      try {
        const barcodes = await detector.detect(videoRef.current);
        if (barcodes.length > 0) {
          const code = barcodes[0].rawValue;
          onScan(code);
          stopCamera();
          return;
        }
      } catch (err) {
        console.error('Detection error:', err);
      }

      animationFrameId.current = requestAnimationFrame(detect);
    };

    animationFrameId.current = requestAnimationFrame(detect);
  };

  // Filter products for simulation selection
  const filteredProducts = products.filter(p => {
    if (!p.barcode) return false;
    const term = searchQuery.toLowerCase();
    return (
      p.barcode.toLowerCase().includes(term) ||
      p.code.toLowerCase().includes(term) ||
      p.name_ar.toLowerCase().includes(term) ||
      p.name_en.toLowerCase().includes(term)
    );
  });

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl p-4 shadow-md text-start space-y-4">
      <div className="flex items-center justify-between border-b border-[var(--border-base)] pb-2">
        <div className="flex items-center gap-2">
          <Monitor size={16} className="text-teal-400" />
          <h4 className="text-xs font-bold text-[var(--text-bright)] uppercase tracking-wider">
            {locale === 'ar' ? 'قارئ الباركود الذكي' : 'Smart Barcode Scanner'}
          </h4>
        </div>
        <span className="text-[10px] text-teal-400 bg-teal-500/10 px-2 py-0.5 rounded border border-teal-500/20 font-semibold font-mono">
          USB: ACTIVE
        </span>
      </div>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <input
            id="manual-barcode-input"
            type="text"
            placeholder={placeholder || (locale === 'ar' ? 'أدخل الباركود أو امسح بالجهاز...' : 'Scan USB / Type barcode...')}
            autoFocus={autoFocus}
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            onKeyDown={handleManualKeyDown}
            className="w-full pl-8 pr-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none focus:ring-1 focus:ring-teal-500 font-mono"
          />
          <Keyboard size={14} className="absolute left-2.5 top-2.5 text-[var(--text-muted)]" />
        </div>
        <button
          type="button"
          onClick={startCamera}
          className="p-1.5 rounded-lg border border-[var(--border-base)] bg-[var(--bg-base)] hover:bg-[var(--bg-hover)] text-teal-400 transition-all cursor-pointer flex items-center justify-center"
          title={locale === 'ar' ? 'مسح بالكاميرا' : 'Camera Scan'}
        >
          <Camera size={16} />
        </button>
      </div>

      <p className="text-[10px] text-[var(--text-muted)]">
        {locale === 'ar' 
          ? 'المستشعر جاهز لاستقبال إدخالات قارئ USB الخارجي في أي وقت.' 
          : 'Global listener active. Scanner device triggers automatically on scan.'}
      </p>

      {/* Camera Scanning Modal */}
      {isCameraActive && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-md w-full overflow-hidden shadow-2xl flex flex-col relative animate-scaleIn">
            
            {/* Header */}
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <h3 className="text-sm font-bold text-[var(--text-bright)] flex items-center gap-2">
                <Camera size={16} className="text-teal-400" />
                <span>{locale === 'ar' ? 'كاميرا قارئ الباركود' : 'Camera Barcode Reader'}</span>
              </h3>
              <button 
                onClick={stopCamera}
                className="text-[var(--text-muted)] hover:text-[var(--text-bright)] text-xl cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Camera View Area */}
            <div className="relative aspect-video bg-[#000] flex items-center justify-center overflow-hidden">
              <video
                ref={videoRef}
                className="w-full h-full object-cover"
                playsInline
                muted
              />

              {/* Red Laser Scanning Effect */}
              <div className="absolute inset-x-0 top-1/2 h-0.5 bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)] animate-pulse z-10" />
              
              {/* Target bracket borders */}
              <div className="absolute w-48 h-24 border-2 border-teal-400/50 rounded-lg pointer-events-none" />

              {cameraError && (
                <div className="absolute inset-0 bg-[var(--bg-surface)]/90 flex flex-col items-center justify-center p-6 text-center text-red-400 gap-2">
                  <AlertCircle size={32} />
                  <p className="text-xs font-semibold">{cameraError}</p>
                </div>
              )}
            </div>

            {/* Simulation Picker / Fallback */}
            <div className="p-4 bg-[var(--bg-base)] flex-1 flex flex-col min-h-[200px] max-h-[300px]">
              <div className="text-[10px] text-[var(--text-muted)] mb-2 uppercase tracking-wide border-b border-[var(--border-base)] pb-1 flex justify-between">
                <span>{locale === 'ar' ? 'محاكاة الباركود / اختيار يدوي' : 'Barcode Simulator / Picker'}</span>
                {!hasDetector && (
                  <span className="text-amber-400 text-[9px] font-semibold">
                    {locale === 'ar' ? 'متصفحك لا يدعم القراءة المباشرة' : 'Native scan not supported in this browser'}
                  </span>
                )}
              </div>

              {/* Search Simulation Items */}
              <div className="relative mb-2">
                <input
                  type="text"
                  placeholder={locale === 'ar' ? 'ابحث عن صنف للمحاكاة...' : 'Search item to simulate...'}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-7 pr-3 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-xs text-[var(--text-bright)] focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
                <Search size={12} className="absolute left-2 top-2 text-[var(--text-muted)]" />
              </div>

              <div className="flex-1 overflow-y-auto space-y-1 pr-1 font-mono text-[11px]">
                {filteredProducts.length === 0 ? (
                  <p className="text-center text-xs text-[var(--text-muted)] italic py-4">
                    {locale === 'ar' ? 'لا يوجد أصناف بباركود متطابقة' : 'No items with barcodes found'}
                  </p>
                ) : (
                  filteredProducts.map(p => (
                    <button
                      key={p.id}
                      onClick={() => {
                        onScan(p.barcode);
                        stopCamera();
                      }}
                      className="w-full text-start p-1.5 rounded bg-[var(--bg-surface)] border border-[var(--border-base)] hover:border-teal-500/50 hover:bg-[var(--bg-hover)] transition-all flex justify-between items-center text-[var(--text-bright)] cursor-pointer"
                    >
                      <div className="truncate pr-2">
                        <span className="font-bold text-teal-400">{p.barcode}</span>
                        <span className="text-[var(--text-muted)] mx-1">|</span>
                        <span className="text-xs font-sans">{locale === 'ar' ? p.name_ar : p.name_en}</span>
                      </div>
                      <span className="text-[10px] text-gray-500">{p.code}</span>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="p-3 border-t border-[var(--border-base)] flex justify-end bg-[var(--bg-surface)]">
              <button
                onClick={stopCamera}
                className="px-4 py-1.5 rounded-lg border border-[var(--border-base)] text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
              >
                {locale === 'ar' ? 'إغلاق' : 'Close'}
              </button>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}

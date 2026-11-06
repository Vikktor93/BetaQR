import { useState, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { 
  X, 
  Printer as PrinterIcon, 
  RefreshCw, 
  Copy, 
  Check, 
  ExternalLink,
  ShieldAlert 
} from 'lucide-react';
import { regeneratePrinterToken } from '../../services/printerService';

export default function PrinterQrModal({ isOpen, onClose, printer, onPrinterUpdated }) {
  const [copied, setCopied] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [showRegenerateConfirm, setShowRegenerateConfirm] = useState(false);
  const printAreaRef = useRef(null);

  if (!isOpen || !printer) return null;

  const printerId = printer.docId || printer.id;
  // Ruta alineada con App.jsx: /impresora/:printerId?token=...
  const studentUrl = `${window.location.origin}/impresora/${printerId}?token=${printer.securityToken || ''}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(studentUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Error al copiar URL:', err);
    }
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      const newToken = await regeneratePrinterToken(printerId);
      if (onPrinterUpdated) {
        onPrinterUpdated({ ...printer, securityToken: newToken });
      }
      setShowRegenerateConfirm(false);
    } catch (err) {
      alert('Error al regenerar token. Intenta nuevamente.');
    } finally {
      setRegenerating(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #printable-qr-card, #printable-qr-card * {
            visibility: visible;
          }
          #printable-qr-card {
            position: fixed;
            left: 50%;
            top: 50%;
            transform: translate(-50%, -50%);
            width: 80mm;
            border: 2px dashed #000 !important;
            padding: 16px !important;
            background: white !important;
            color: black !important;
            box-shadow: none !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between no-print">
          <div>
            <h3 className="text-base font-bold text-slate-900">Código QR de Impresora</h3>
            <p className="text-xs text-slate-500">Etiqueta de acceso para escaneo móvil</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex flex-col items-center">
          <div
            id="printable-qr-card"
            ref={printAreaRef}
            className="w-full flex flex-col items-center p-6 bg-slate-50 border border-slate-200 rounded-2xl text-center"
          >
            <span className="text-[11px] font-bold tracking-wider uppercase text-blue-600 mb-1">
              Laboratorio de Prototipado 3D
            </span>
            <h2 className="text-lg font-bold text-slate-900">{printer.name}</h2>
            <p className="text-xs text-slate-500 mb-4">{printer.model || 'Impresora 3D'}</p>

            <div className="p-4 bg-white rounded-xl shadow-xs border border-slate-100 mb-4 inline-block">
              <QRCodeSVG
                value={studentUrl}
                size={180}
                level="H"
                includeMargin={false}
              />
            </div>

            <p className="text-xs font-semibold text-slate-700 mb-1">
              Escanea para registrar uso
            </p>
            <p className="text-[10px] text-slate-400 font-mono">
              Token ID: {printer.securityToken || 'Sin token'}
            </p>
          </div>

          {showRegenerateConfirm ? (
            <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-xl text-left w-full no-print">
              <div className="flex items-start gap-2 text-amber-800 text-xs mb-2">
                <ShieldAlert className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-600" />
                <span>
                  Regenerar el token invalidará de inmediato cualquier código QR impreso anteriormente.
                </span>
              </div>
              <div className="flex gap-2 justify-end">
                <button
                  onClick={() => setShowRegenerateConfirm(false)}
                  disabled={regenerating}
                  className="px-2.5 py-1 text-xs text-slate-600 hover:bg-amber-100/50 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleRegenerate}
                  disabled={regenerating}
                  className="px-2.5 py-1 text-xs font-semibold bg-amber-600 text-white rounded-lg hover:bg-amber-700 flex items-center gap-1 cursor-pointer"
                >
                  {regenerating && <RefreshCw className="w-3 h-3 animate-spin" />}
                  Confirmar regeneración
                </button>
              </div>
            </div>
          ) : null}

          <div className="w-full mt-4 flex flex-col gap-2 no-print">
            <div className="flex items-center gap-1.5 p-2 bg-slate-100 rounded-xl text-xs text-slate-600 font-mono overflow-hidden">
              <span className="truncate flex-1 pl-1">{studentUrl}</span>
              <button
                onClick={handleCopy}
                className="p-1.5 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors text-slate-700 flex items-center gap-1 cursor-pointer"
                title="Copiar URL"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              <a
                href={studentUrl}
                target="_blank"
                rel="noreferrer"
                className="p-1.5 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors text-slate-700"
                title="Abrir en pestaña nueva"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <button
              onClick={() => setShowRegenerateConfirm(true)}
              className="inline-flex items-center justify-center gap-1.5 py-1.5 text-xs text-slate-500 hover:text-amber-600 transition-colors self-center mt-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Regenerar token de seguridad
            </button>
          </div>
        </div>

        <div className="p-4 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50 no-print">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
          >
            Cerrar
          </button>
          <button
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl shadow-sm transition-all cursor-pointer"
          >
            <PrinterIcon className="w-4 h-4" />
            Imprimir Etiqueta
          </button>
        </div>
      </div>
    </div>
  );
}

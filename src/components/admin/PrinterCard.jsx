import { useState } from 'react';
import { 
  Printer, 
  ChevronDown, 
  ChevronUp, 
  Clock, 
  User, 
  GraduationCap, 
  QrCode, 
  Edit3, 
  Trash2, 
  Square, 
  Loader2 
} from 'lucide-react';
import { PRINTER_STATUS, normalizePrinterStatus } from '../../config/status';
import { useLiveTimer } from '../../hooks/useLiveTimer';

export default function PrinterCard({
  printer,
  isExpanded,
  onToggle,
  onForceStop,
  onEdit,
  onDelete,
  onShowQr,
  isForcing,
}) {
  const status = normalizePrinterStatus(printer.status);
  const currentSession = printer.currentSession || null;

  // Cronómetro reactivo para impresiones en curso
  const timer = useLiveTimer(currentSession?.startTime);

  const getStatusBadge = () => {
    switch (status) {
      case PRINTER_STATUS.AVAILABLE:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            Disponible
          </span>
        );
      case PRINTER_STATUS.BUSY:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
            En Uso
          </span>
        );
      case PRINTER_STATUS.UNAVAILABLE:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
            No Disponible
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden transition-all">
      {/* Fila principal de la tarjeta */}
      <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-slate-50 text-slate-700 rounded-xl border border-slate-100">
            <Printer className="w-5 h-5 text-slate-600" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">{printer.name}</h3>
            <p className="text-xs text-slate-500">{printer.model || 'Sin modelo asignado'}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {getStatusBadge()}

          {/* Botón Ver Código QR */}
          <button
            onClick={() => onShowQr && onShowQr(printer)}
            className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-colors cursor-pointer"
            title="Ver e Imprimir Código QR"
          >
            <QrCode className="w-4 h-4" />
          </button>

          {/* Botón Editar */}
          <button
            onClick={() => onEdit(printer)}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            title="Editar equipo"
          >
            <Edit3 className="w-4 h-4" />
          </button>

          {/* Botón Eliminar */}
          <button
            onClick={() => onDelete(printer)}
            className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
            title="Eliminar equipo"
          >
            <Trash2 className="w-4 h-4" />
          </button>

          {/* Botón Desplegar detalles si está ocupada */}
          {status === PRINTER_STATUS.BUSY && (
            <button
              onClick={onToggle}
              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              title={isExpanded ? 'Ocultar detalles' : 'Ver sesión activa'}
            >
              {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Panel desplegable con datos del estudiante y Kill-Switch */}
      {status === PRINTER_STATUS.BUSY && isExpanded && (
        <div className="p-4 bg-slate-50/60 border-t border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <User className="w-3.5 h-3.5 text-slate-400" />
              <span>{currentSession?.studentName || 'Estudiante'}</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <GraduationCap className="w-3.5 h-3.5 text-slate-400" />
              <span>{currentSession?.career || 'Carrera no especificada'}</span>
            </div>
            <div className="flex items-center gap-2 text-xs font-mono font-medium text-amber-700">
              <Clock className="w-3.5 h-3.5 text-amber-500" />
              <span>Tiempo de uso: {timer || '00:00:00'}</span>
            </div>
          </div>

          <button
            onClick={() => onForceStop(printer)}
            disabled={isForcing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 text-white text-xs font-semibold rounded-xl shadow-xs transition-all cursor-pointer disabled:cursor-not-allowed"
          >
            {isForcing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Square className="w-3.5 h-3.5 fill-current" />
            )}
            Liberación Forzada
          </button>
        </div>
      )}
    </div>
  );
}

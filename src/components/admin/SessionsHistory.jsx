import { useState, useEffect, useMemo } from 'react';
import { 
  FileSpreadsheet,
  FileText,
  Search,
  Filter, 
  Calendar, 
  Clock, 
  User, 
  Printer, 
  CheckCircle2, 
  AlertTriangle, 
  Loader2,
  ChevronDown,
  BarChart3,
} from 'lucide-react';
import {
  subscribeToSessions,
  getSessionsOnce,
  SESSIONS_PAGE_SIZE,
} from '../../services/sessionService';
import { exportSessionsToExcel, exportSessionsToCsv, EXPORT_ERRORS } from '../../utils/exportSessions';
import { usePrinters } from '../../hooks/usePrinters';
import ConfirmModal from './ConfirmModal';
import SessionsMetrics from './SessionsMetrics';
import { SESSION_STATUS, STOPPED_BY } from '../../config/status';

/**
 * Convierte el valor de un <input type="date"> ('2026-12-01') a un Date a las 00:00 hora local.
 */
const parseDateInput = (value) => {
  if (!value) return null;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
};

/**
 * Filtra por texto (estudiante, impresora o carrera). Se aplica en el navegador porque
 * Firestore no permite buscar "contiene" dentro de un texto.
 */
const matchesSearch = (session, term) => {
  if (!term) return true;
  const text = term.toLowerCase();
  return [session.studentName, session.printerName, session.career]
    .some((value) => value && value.toLowerCase().includes(text));
};

export default function SessionsHistory() {
  const { printers } = usePrinters();

  // Filtros que se aplican en Firestore (cambian qué sesiones se descargan)
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [printerFilter, setPrinterFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  // Cuántas páginas de SESSIONS_PAGE_SIZE sesiones se muestran
  const [pageCount, setPageCount] = useState(1);

  // Filtro de texto, se aplica sobre las sesiones ya descargadas
  const [searchTerm, setSearchTerm] = useState('');

  const [exporting, setExporting] = useState(false);
  const [showMetrics, setShowMetrics] = useState(false);
  const [exportNotice, setExportNotice] = useState(null);

  const serverFilters = useMemo(() => {
    const to = parseDateInput(toDate);
    // "Hasta" incluye el día completo: se consulta hasta las 00:00 del día siguiente.
    if (to) to.setDate(to.getDate() + 1);
    return {
      status: statusFilter === 'ALL' ? null : statusFilter,
      printerId: printerFilter === 'ALL' ? null : printerFilter,
      fromDate: parseDateInput(fromDate),
      toDate: to,
    };
  }, [statusFilter, printerFilter, fromDate, toDate]);

  const maxResults = pageCount * SESSIONS_PAGE_SIZE;
  const filterKey = JSON.stringify({ statusFilter, printerFilter, fromDate, toDate });
  const queryKey = `${filterKey}|${maxResults}`;

  // Resultado de la última consulta. 'key' indica a qué filtros corresponde,
  // así sabemos si todavía estamos esperando la respuesta de los filtros actuales.
  const [result, setResult] = useState({
    key: null, filterKey: null, sessions: [], hasMore: false, error: null,
  });

  useEffect(() => {
    const unsubscribe = subscribeToSessions(
      serverFilters,
      maxResults,
      ({ sessions, hasMore }) =>
        setResult({ key: queryKey, filterKey, sessions, hasMore, error: null }),
      (error) =>
        setResult({ key: queryKey, filterKey, sessions: [], hasMore: false, error })
    );

    return () => unsubscribe();
  }, [serverFilters, maxResults, queryKey, filterKey]);

  const loading = result.key !== queryKey;
  // "Cargar más": mismos filtros, más resultados. Se siguen mostrando las sesiones ya cargadas.
  const loadingMore = loading && result.filterKey === filterKey;
  const { sessions, hasMore, error: loadError } = result;

  // Métricas: necesitan TODAS las sesiones de los filtros (no solo las páginas cargadas),
  // así que se descargan solo cuando el usuario presiona "Ver métricas", igual que al exportar.
  const [metricsResult, setMetricsResult] = useState({ key: null, sessions: [], error: null });

  useEffect(() => {
    if (!showMetrics) return undefined;
    let cancelled = false;
    getSessionsOnce(serverFilters)
      .then((all) => {
        if (!cancelled) setMetricsResult({ key: filterKey, sessions: all, error: null });
      })
      .catch((error) => {
        if (!cancelled) setMetricsResult({ key: filterKey, sessions: [], error });
      });
    // Si cambian los filtros antes de que llegue la respuesta, se ignora la respuesta vieja.
    return () => {
      cancelled = true;
    };
  }, [showMetrics, serverFilters, filterKey]);

  const metricsLoading = showMetrics && metricsResult.key !== filterKey;
  const metricsSessions = useMemo(
    () => metricsResult.sessions.filter((session) => matchesSearch(session, searchTerm)),
    [metricsResult.sessions, searchTerm]
  );

  const filteredSessions = useMemo(
    () => sessions.filter((session) => matchesSearch(session, searchTerm)),
    [sessions, searchTerm]
  );

  // Al cambiar un filtro de Firestore se vuelve a la primera página.
  const changeServerFilter = (setter) => (e) => {
    setter(e.target.value);
    setPageCount(1);
  };

  const clearFilters = () => {
    setStatusFilter('ALL');
    setPrinterFilter('ALL');
    setFromDate('');
    setToDate('');
    setSearchTerm('');
    setPageCount(1);
  };

  const hasActiveFilters =
    statusFilter !== 'ALL' || printerFilter !== 'ALL' || fromDate || toDate || searchTerm;

  // Exporta TODAS las sesiones que cumplen los filtros (no solo las páginas cargadas).
  // Si falla, muestra el aviso dentro de la página (en vez de alert()).
  const runExport = async (exportFn) => {
    setExporting(true);
    try {
      const allSessions = await getSessionsOnce(serverFilters);
      await exportFn(allSessions.filter((session) => matchesSearch(session, searchTerm)));
    } catch (error) {
      if (error.message === EXPORT_ERRORS.NO_DATA) {
        setExportNotice({
          title: 'Sin datos para exportar',
          message: 'No hay sesiones que coincidan con los filtros seleccionados.',
        });
      } else {
        console.error('Error al exportar el historial:', error);
        setExportNotice({
          title: 'No se pudo exportar',
          message: 'Ocurrió un error al generar el archivo. Revisa tu conexión e intenta nuevamente.',
        });
      }
    } finally {
      setExporting(false);
    }
  };

  const handleExportExcel = () => runExport(exportSessionsToExcel);
  const handleExportCsv = () => runExport(exportSessionsToCsv);

  const getStatusBadge = (status) => {
    const normalized = String(status || '').trim().toUpperCase();

    if (normalized === SESSION_STATUS.FINISHED || normalized === 'FINALIZADO') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Finalizado
        </span>
      );
    }

    if (
      normalized === SESSION_STATUS.FORCED_RELEASE ||
      normalized === 'LIBERACION_FORZADA' ||
      normalized === 'LIBERACIÓN FORZADA'
    ) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800">
          <AlertTriangle className="w-3.5 h-3.5" />
          Liberación Forzada
        </span>
      );
    }

    if (normalized === SESSION_STATUS.IN_PROGRESS || normalized === 'EN_CURSO') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
          <Clock className="w-3.5 h-3.5" />
          En Curso
        </span>
      );
    }

    return (
      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
        {status || '-'}
      </span>
    );
  };

  return (
    <div className="bg-white rounded-2xl shadow-xs border border-slate-200/80 overflow-hidden">
      {/* Barra de cabecera y controles */}
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-blue-600" />
            Historial de Sesiones
          </h2>
          <p className="text-xs text-slate-500">
            Registro consolidado de impresiones del laboratorio
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleExportExcel}
            disabled={loading || exporting || filteredSessions.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-semibold text-xs rounded-xl transition-all shadow-sm cursor-pointer disabled:cursor-not-allowed"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
            Exportar a Excel
          </button>
          <button
            onClick={handleExportCsv}
            disabled={loading || exporting || filteredSessions.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-slate-50 disabled:bg-slate-100 disabled:text-slate-400 text-slate-700 border border-slate-200 font-semibold text-xs rounded-xl transition-all shadow-sm cursor-pointer disabled:cursor-not-allowed"
          >
            <FileText className="w-4 h-4" />
            Exportar a CSV
          </button>
        </div>
      </div>

      {/* Barra de filtros */}
      <div className="p-4 bg-slate-50/60 border-b border-slate-100 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por estudiante, máquina o carrera..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="relative">
            <Filter className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <select
              value={statusFilter}
              onChange={changeServerFilter(setStatusFilter)}
              className="w-full pl-9 pr-4 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="ALL">Todos los estados</option>
              <option value={SESSION_STATUS.FINISHED}>Finalizados</option>
              <option value={SESSION_STATUS.FORCED_RELEASE}>Liberación Forzada</option>
              <option value={SESSION_STATUS.IN_PROGRESS}>En Curso</option>
            </select>
          </div>

          <div className="relative">
            <Printer className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <select
              value={printerFilter}
              onChange={changeServerFilter(setPrinterFilter)}
              className="w-full pl-9 pr-4 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="ALL">Todas las impresoras</option>
              {printers.map((printer) => (
                <option key={printer.docId} value={printer.docId}>
                  {printer.name || printer.docId}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <label className="text-[11px] font-medium text-slate-500">
            Desde
            <input
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={changeServerFilter(setFromDate)}
              className="block mt-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>
          <label className="text-[11px] font-medium text-slate-500">
            Hasta
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={changeServerFilter(setToDate)}
              className="block mt-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="px-3 py-2 text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
            >
              Limpiar filtros
            </button>
          )}
          {searchTerm && hasMore && (
            <p className="text-[11px] text-slate-400 basis-full">
              La búsqueda por texto revisa solo las sesiones cargadas. Usa "Cargar más" para buscar en más sesiones; la exportación sí las incluye todas.
            </p>
          )}
        </div>
      </div>

      {/* Tarjetas de métricas (a pedido) */}
      <div className="px-4 pt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setShowMetrics((value) => !value)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
        >
          <BarChart3 className="w-4 h-4" />
          {showMetrics ? 'Ocultar métricas' : 'Ver métricas'}
        </button>
        {!showMetrics && (
          <span className="text-[11px] text-slate-400">
            Descarga todas las sesiones de los filtros actuales para calcularlas.
          </span>
        )}
      </div>
      {showMetrics && (
        metricsResult.error && !metricsLoading ? (
          <p className="p-4 border-b border-slate-100 text-xs text-rose-600">
            No se pudieron calcular las métricas
            {metricsResult.error.code === 'failed-precondition'
              ? ' (falta un índice de Firestore para estos filtros).'
              : '.'}
          </p>
        ) : metricsLoading ? (
          <div className="p-6 border-b border-slate-100 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            Calculando métricas...
          </div>
        ) : (
          <SessionsMetrics
            sessions={metricsSessions}
            fromDate={serverFilters.fromDate}
            toDate={serverFilters.toDate}
            showPrinterUsage={printerFilter === 'ALL'}
          />
        )
      )}

      {/* Contenido / Tabla */}
      <div className="overflow-x-auto">
        {loadError ? (
          <div className="p-12 text-center text-rose-600">
            <AlertTriangle className="w-8 h-8 mx-auto mb-2" />
            <p className="text-sm font-semibold">No se pudo cargar el historial.</p>
            <p className="text-xs text-slate-500 mt-1">
              {loadError.code === 'failed-precondition'
                ? 'Falta un índice de Firestore para esta combinación de filtros. Debe agregarse en firestore.indexes.json y publicarse.'
                : 'Revisa tu conexión o tus permisos de administrador e intenta nuevamente.'}
            </p>
          </div>
        ) : loading && !loadingMore ? (
          <div className="flex flex-col items-center justify-center p-12 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600 mb-2" />
            <p className="text-xs">Cargando sesiones...</p>
          </div>
        ) : filteredSessions.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <p className="text-sm">No se encontraron sesiones registradas con los filtros actuales.</p>
          </div>
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-100">
                <th className="py-3 px-4 min-w-[150px]">Impresora</th>
                <th className="py-3 px-4 min-w-[180px]">Estudiante / Carrera</th>
                <th className="py-3 px-4 min-w-[150px]">Inicio</th>
                <th className="py-3 px-4 min-w-[150px]">Término</th>
                <th className="py-3 px-4 min-w-[90px]">Duración</th>
                <th className="py-3 px-4 min-w-[150px]">Estado</th>
                <th className="py-3 px-4 min-w-[120px]">Cierre</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSessions.map((session) => (
                <tr 
                  key={session.id}
                  className="hover:bg-slate-50/80 transition-colors"
                >
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <Printer className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      {session.printerName || session.printerId || 'Sin asignar'}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-slate-900 font-medium flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                      {session.studentName || 'Anónimo'}
                    </div>
                    <div className="text-[11px] text-slate-500 pl-5">
                      {session.career || 'Sin especificar'}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                    {session.startTimeFormatted}
                  </td>
                  <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                    {session.endTimeFormatted}
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-mono font-medium text-slate-800">
                      {session.durationFormatted || '00:00:00'}
                    </span>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    {getStatusBadge(session.status)}
                  </td>
                  <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                    {session.stoppedBy === STOPPED_BY.ADMIN || session.stoppedBy === 'ADMINISTRADOR'
                      ? 'Administrador'
                      : session.stoppedBy === STOPPED_BY.STUDENT || session.stoppedBy === 'ESTUDIANTE'
                      ? 'Estudiante'
                      : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Paginación: carga la siguiente página de sesiones */}
      {!loadError && sessions.length > 0 && (
        <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            Mostrando {filteredSessions.length} sesiones{searchTerm ? ` de ${sessions.length} cargadas` : ''}
          </p>
          {hasMore && (
            <button
              type="button"
              onClick={() => setPageCount((count) => count + 1)}
              disabled={loadingMore}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loadingMore ? <Loader2 className="w-4 h-4 animate-spin" /> : <ChevronDown className="w-4 h-4" />}
              Cargar más
            </button>
          )}
        </div>
      )}

      <ConfirmModal
        isOpen={exportNotice !== null}
        title={exportNotice?.title}
        message={exportNotice?.message}
        variant="warning"
        confirmText="Entendido"
        hideCancel
        onConfirm={() => setExportNotice(null)}
        onCancel={() => setExportNotice(null)}
      />
    </div>
  );
}

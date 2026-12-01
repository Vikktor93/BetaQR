import { useMemo } from 'react';
import { BarChart3, Clock, CalendarDays, Timer } from 'lucide-react';

const DAY_MS = 24 * 60 * 60 * 1000;

const formatNumber = (value, decimals = 0) =>
  value.toLocaleString('es-CL', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

const formatHours = (seconds) => `${formatNumber(seconds / 3600, 1)} h`;

const formatDuration = (seconds) => {
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) return `${hours} h ${minutes} min`;
  if (minutes > 0) return `${minutes} min ${secs} s`;
  return `${secs} s`;
};

/**
 * Cantidad de días del período: desde el filtro "Desde" (o la primera sesión)
 * hasta el filtro "Hasta" (o hoy). Mínimo 1 día.
 */
const countDays = (fromDate, toDate, firstStart) => {
  const start = fromDate || firstStart;
  if (!start) return 1;
  const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const now = new Date();
  const end = toDate && toDate < now ? toDate : now;
  return Math.max(1, Math.ceil((end - startDay) / DAY_MS));
};

/**
 * Agrupa las sesiones por un campo y suma cantidad y segundos de cada grupo,
 * ordenado de mayor a menor uso.
 */
const groupUsage = (sessions, getId, getLabel) => {
  const groups = new Map();
  sessions.forEach((session) => {
    const id = getId(session);
    const group = groups.get(id) || { id, label: getLabel(session), sessions: 0, seconds: 0 };
    group.sessions += 1;
    group.seconds += session.durationSeconds || 0;
    groups.set(id, group);
  });
  return [...groups.values()].sort((a, b) => b.seconds - a.seconds || b.sessions - a.sessions);
};

function StatCard({ icon: Icon, label, value, hint }) {
  return (
    <div className="bg-white border border-slate-200/80 rounded-2xl p-4">
      <div className="flex items-center gap-2 text-slate-500 text-[11px] font-semibold uppercase tracking-wide">
        <Icon className="w-4 h-4 text-blue-600" />
        {label}
      </div>
      <p className="text-2xl font-bold text-slate-900 mt-2">{value}</p>
      {hint && <p className="text-[11px] text-slate-400 mt-0.5">{hint}</p>}
    </div>
  );
}

function UsageList({ title, items, emptyText }) {
  const maxSeconds = Math.max(...items.map((item) => item.seconds), 1);

  return (
    <div className="bg-white border border-slate-200/80 rounded-2xl p-4">
      <h3 className="text-xs font-bold text-slate-700 mb-3">{title}</h3>
      {items.length === 0 ? (
        <p className="text-xs text-slate-400">{emptyText}</p>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.id}>
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="text-slate-700 font-medium truncate">{item.label}</span>
                <span className="text-slate-500 whitespace-nowrap">
                  {formatHours(item.seconds)} · {item.sessions} {item.sessions === 1 ? 'sesión' : 'sesiones'}
                </span>
              </div>
              <div className="h-1.5 bg-slate-100 rounded-full mt-1.5 overflow-hidden">
                <div
                  className="h-full bg-blue-500 rounded-full"
                  style={{ width: `${Math.max(2, (item.seconds / maxSeconds) * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Tarjetas de métricas del historial. Se calculan en el navegador a partir de las
 * sesiones que ya pasaron los filtros de la tabla (búsqueda, estado, impresora y fechas).
 * - fromDate / toDate: Date de los filtros de fecha ("Hasta" ya incluye el día completo)
 * - showPrinterUsage: false cuando se filtró por una sola impresora
 */
export default function SessionsMetrics({ sessions, fromDate, toDate, showPrinterUsage = true }) {
  const metrics = useMemo(() => {
    const totalSeconds = sessions.reduce((acc, s) => acc + (s.durationSeconds || 0), 0);
    const firstStart = sessions.reduce(
      (oldest, s) => (s.startDateObj && (!oldest || s.startDateObj < oldest) ? s.startDateObj : oldest),
      null
    );

    return {
      totalSessions: sessions.length,
      totalSeconds,
      days: countDays(fromDate, toDate, firstStart),
      byPrinter: groupUsage(
        sessions,
        (s) => s.printerId || 'sin-impresora',
        (s) => s.printerName || s.printerId || 'Sin asignar'
      ),
      byCareer: groupUsage(
        sessions,
        (s) => s.career || 'sin-carrera',
        (s) => s.career || 'Sin especificar'
      ),
    };
  }, [sessions, fromDate, toDate]);

  const { totalSessions, totalSeconds, days, byPrinter, byCareer } = metrics;
  const averageSeconds = totalSessions > 0 ? totalSeconds / totalSessions : 0;

  return (
    <div className="p-4 border-b border-slate-100 space-y-3">
      <p className="text-[11px] text-slate-500">Métricas según los filtros aplicados.</p>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard icon={BarChart3} label="Sesiones" value={formatNumber(totalSessions)} />
        <StatCard
          icon={Clock}
          label="Horas totales"
          value={formatHours(totalSeconds)}
          hint="Suma de sesiones terminadas"
        />
        <StatCard
          icon={CalendarDays}
          label="Sesiones por día"
          value={formatNumber(totalSessions / days, 1)}
          hint={`Promedio en ${days} ${days === 1 ? 'día' : 'días'}`}
        />
        <StatCard icon={Timer} label="Duración promedio" value={formatDuration(averageSeconds)} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {showPrinterUsage && (
          <UsageList title="Uso por impresora" items={byPrinter} emptyText="Sin sesiones en este período." />
        )}
        <UsageList title="Uso por carrera" items={byCareer} emptyText="Sin sesiones en este período." />
      </div>
    </div>
  );
}

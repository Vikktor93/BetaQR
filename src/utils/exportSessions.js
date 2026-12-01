import { SESSION_STATUS, STOPPED_BY } from '../config/status';

// Errores que lanzan las funciones de exportación. La pantalla decide cómo mostrarlos.
export const EXPORT_ERRORS = Object.freeze({
  NO_DATA: 'NO_DATA',
});

/**
 * Traduce el código de estado a un texto legible para el reporte.
 */
const getStatusLabel = (status) => {
  switch (status) {
    case SESSION_STATUS.FINISHED:
      return 'Finalizado';
    case SESSION_STATUS.FORCED_RELEASE:
      return 'Liberación Forzada';
    case SESSION_STATUS.IN_PROGRESS:
      return 'En Curso';
    default:
      return status || '-';
  }
};

/**
 * Traduce quién detuvo la sesión a un texto legible.
 */
const getStoppedByLabel = (stoppedBy) => {
  switch (stoppedBy) {
    case STOPPED_BY.STUDENT:
      return 'Estudiante';
    case STOPPED_BY.ADMIN:
      return 'Administrador';
    default:
      return stoppedBy || '-';
  }
};

/**
 * Convierte las sesiones en filas con columnas legibles.
 * Lo usan tanto el Excel como el CSV, así ambos reportes tienen las mismas columnas.
 */
const buildExportRows = (sessions) =>
  sessions.map((session, index) => ({
    'N°': index + 1,
    'Impresora': session.printerName || session.printerId || 'Sin asignar',
    'Estudiante': session.studentName || 'Anónimo',
    'Carrera': session.career || 'Sin especificar',
    'Fecha / Hora Inicio': session.startTimeFormatted || '-',
    'Fecha / Hora Término': session.endTimeFormatted || '-',
    'Duración': session.durationFormatted || '00:00:00',
    'Segundos Totales': session.durationSeconds || 0,
    'Estado': getStatusLabel(session.status),
    'Finalizado Por': getStoppedByLabel(session.stoppedBy),
  }));

/**
 * Nombre de archivo con la fecha de hoy, por ejemplo BetaQR_Historico_Sesiones_2026-12-01.csv
 */
const buildFileName = (prefix, extension) => {
  const today = new Date().toISOString().split('T')[0];
  return `${prefix}_${today}.${extension}`;
};

/**
 * Genera y descarga un archivo .xlsx con el listado de sesiones filtradas.
 * Es asíncrona porque primero descarga la librería SheetJS.
 * @param {Array} sessions - Arreglo de sesiones procesadas desde sessionService.
 * @param {string} fileNamePrefix - Prefijo para el nombre del archivo descargado.
 */
export const exportSessionsToExcel = async (sessions, fileNamePrefix = 'BetaQR_Historico_Sesiones') => {
  if (!sessions || sessions.length === 0) {
    throw new Error(EXPORT_ERRORS.NO_DATA);
  }

  // SheetJS es pesado: se descarga solo cuando alguien exporta, no al abrir la app.
  const XLSX = await import('xlsx');

  const worksheet = XLSX.utils.json_to_sheet(buildExportRows(sessions));

  // Anchos sugeridos para las columnas (legibilidad en Excel)
  worksheet['!cols'] = [
    { wch: 6 },  // N°
    { wch: 25 }, // Impresora
    { wch: 25 }, // Estudiante
    { wch: 32 }, // Carrera
    { wch: 20 }, // Inicio
    { wch: 20 }, // Término
    { wch: 14 }, // Duración
    { wch: 18 }, // Segundos Totales
    { wch: 20 }, // Estado
    { wch: 16 }, // Finalizado Por
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Historial Sesiones');
  XLSX.writeFile(workbook, buildFileName(fileNamePrefix, 'xlsx'));
};

/**
 * Escapa un valor para CSV: lo encierra entre comillas y duplica las comillas internas.
 */
const toCsvValue = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;

/**
 * Genera y descarga un archivo .csv con el listado de sesiones filtradas.
 * Usa ';' como separador porque Excel en español usa la coma para los decimales,
 * y agrega un BOM al inicio para que Excel reconozca las tildes y la ñ (UTF-8).
 */
export const exportSessionsToCsv = (sessions, fileNamePrefix = 'BetaQR_Historico_Sesiones') => {
  if (!sessions || sessions.length === 0) {
    throw new Error(EXPORT_ERRORS.NO_DATA);
  }

  const rows = buildExportRows(sessions);
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.map(toCsvValue).join(';'),
    ...rows.map((row) => headers.map((header) => toCsvValue(row[header])).join(';')),
  ];
  const csvContent = '﻿' + lines.join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = buildFileName(fileNamePrefix, 'csv');
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

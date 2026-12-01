import {
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  getDocs,
  Timestamp,
} from 'firebase/firestore';
import { db } from '../config/firebase';

// Cantidad de sesiones que carga cada página del historial.
export const SESSIONS_PAGE_SIZE = 25;

/**
 * Convierte de forma segura un valor de fecha/timestamp de Firestore a un objeto Date.
 * Maneja tanto Timestamps nativos (.toDate()) como strings de pruebas antiguas.
 */
export const parseFirestoreDate = (timestamp) => {
  if (!timestamp) return null;
  if (typeof timestamp.toDate === 'function') {
    return timestamp.toDate();
  }
  const date = new Date(timestamp);
  return isNaN(date.getTime()) ? null : date;
};

/**
 * Formatea un objeto Date a formato local chileno legible (DD/MM/YYYY HH:MM:SS)
 */
export const formatSessionDate = (date) => {
  if (!date) return '-';
  return new Intl.DateTimeFormat('es-CL', {
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(date);
};

/**
 * Convierte un documento de Firestore en una sesión lista para mostrar.
 */
const toSession = (doc) => {
  // 'estimate': una sesión recién iniciada trae una hora estimada mientras el servidor confirma la real.
  const data = doc.data({ serverTimestamps: 'estimate' });
  const start = parseFirestoreDate(data.startTime);
  const end = parseFirestoreDate(data.endTime);

  return {
    id: doc.id,
    ...data,
    startDateObj: start,
    endDateObj: end,
    startTimeFormatted: formatSessionDate(start),
    endTimeFormatted: formatSessionDate(end),
  };
};

/**
 * Arma la consulta del historial con los filtros que se aplican en Firestore.
 * Todos los filtros son opcionales:
 * - status:    estado exacto de la sesión (ver SESSION_STATUS)
 * - printerId: ID de la impresora
 * - fromDate:  Date, incluye sesiones iniciadas desde esa fecha
 * - toDate:    Date, excluye sesiones iniciadas desde esa fecha (límite abierto)
 *
 * Las combinaciones de printerId/status con el orden por startTime necesitan
 * índices compuestos, definidos en firestore.indexes.json.
 */
export const buildSessionsQuery = ({ status, printerId, fromDate, toDate } = {}) => {
  const constraints = [];
  if (printerId) constraints.push(where('printerId', '==', printerId));
  if (status) constraints.push(where('status', '==', status));
  if (fromDate) constraints.push(where('startTime', '>=', Timestamp.fromDate(fromDate)));
  if (toDate) constraints.push(where('startTime', '<', Timestamp.fromDate(toDate)));
  constraints.push(orderBy('startTime', 'desc'));
  return query(collection(db, 'print_sessions'), ...constraints);
};

/**
 * Se suscribe en tiempo real a las sesiones más recientes que cumplen los filtros.
 * Solo descarga las primeras `maxResults` sesiones; para ver más, se vuelve a suscribir
 * con un número mayor ("Cargar más").
 * El callback recibe { sessions, hasMore }.
 */
export const subscribeToSessions = (filters, maxResults, callback, onError) => {
  const q = query(buildSessionsQuery(filters), limit(maxResults));

  return onSnapshot(
    q,
    (snapshot) => {
      callback({
        sessions: snapshot.docs.map(toSession),
        // Si llegó la página completa, probablemente quedan más sesiones por cargar.
        hasMore: snapshot.size === maxResults,
      });
    },
    (error) => {
      console.error('Error al obtener sesiones en tiempo real:', error);
      if (onError) onError(error);
    }
  );
};

/**
 * Obtiene una sola vez TODAS las sesiones que cumplen los filtros (sin paginar).
 * Se usa al exportar y en las métricas, para incluir todo y no solo las páginas cargadas.
 */
export const getSessionsOnce = async (filters) => {
  try {
    const snapshot = await getDocs(buildSessionsQuery(filters));
    return snapshot.docs.map(toSession);
  } catch (error) {
    console.error('Error al consultar sesiones:', error);
    throw error;
  }
};

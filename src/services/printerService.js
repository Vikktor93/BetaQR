import { db } from '../config/firebase';
import {
  doc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocs,
  collection,
  serverTimestamp,
  Timestamp,
  onSnapshot,
  runTransaction,
  deleteField
} from 'firebase/firestore';
import {
  PRINTER_STATUS,
  SESSION_STATUS,
  STOPPED_BY,
  normalizePrinterStatus
} from '../config/status';

export const PRINT_ERRORS = Object.freeze({
  PRINTER_NOT_FOUND: 'PRINTER_NOT_FOUND',
  PRINTER_BUSY: 'PRINTER_BUSY',
  PRINTER_UNAVAILABLE: 'PRINTER_UNAVAILABLE',
  PRINTER_ID_TAKEN: 'PRINTER_ID_TAKEN',
});

const printError = (code) => {
  const error = new Error(code);
  error.code = code;
  return error;
};

const getPrinterId = (printer) =>
  printer?.docId || printer?.id || (typeof printer === 'string' ? printer : null);

export const subscribeToPrinter = (printerId, callback) => {
  if (!printerId) return () => {};
  const printerRef = doc(db, 'printers', printerId);
  return onSnapshot(
    printerRef,
    (snapshot) => {
      if (snapshot.exists()) {
        callback({ ...snapshot.data(), id: snapshot.id, docId: snapshot.id });
      } else {
        callback(null);
      }
    },
    (error) => {
      console.error("Error al escuchar la impresora:", error);
      callback(null);
    }
  );
};

const formatDuration = (totalSeconds) => {
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
};

const toMillis = (val) => {
  if (!val) return Date.now();
  if (typeof val.toMillis === 'function') return val.toMillis();
  if (typeof val.toDate === 'function') return val.toDate().getTime();
  if (typeof val.seconds === 'number') return val.seconds * 1000;
  if (val instanceof Date) return val.getTime();
  const parsed = new Date(val).getTime();
  return isNaN(parsed) ? Date.now() : parsed;
};

export const startPrintSession = async (printer, studentName, career) => {
  const printerId = getPrinterId(printer);
  if (!printerId) throw printError(PRINT_ERRORS.PRINTER_NOT_FOUND);

  const printerRef = doc(db, 'printers', printerId);
  const sessionRef = doc(collection(db, 'print_sessions'));
  const nowTimestamp = Timestamp.now();

  await runTransaction(db, async (transaction) => {
    const printerSnap = await transaction.get(printerRef);

    if (!printerSnap.exists()) {
      throw printError(PRINT_ERRORS.PRINTER_NOT_FOUND);
    }

    const current = printerSnap.data();
    const status = normalizePrinterStatus(current.status);

    if (status === PRINTER_STATUS.UNAVAILABLE) {
      throw printError(PRINT_ERRORS.PRINTER_UNAVAILABLE);
    }
    if (status === PRINTER_STATUS.BUSY || current.currentSession) {
      throw printError(PRINT_ERRORS.PRINTER_BUSY);
    }

    transaction.set(sessionRef, {
      printerId,
      printerName: current.name || 'Impresora 3D',
      studentName,
      career,
      startTime: nowTimestamp,
      endTime: null,
      durationSeconds: 0,
      durationFormatted: '00:00:00',
      status: SESSION_STATUS.IN_PROGRESS,
      stoppedBy: null,
      createdAt: serverTimestamp(),
    });

    transaction.update(printerRef, {
      status: PRINTER_STATUS.BUSY,
      currentSession: {
        sessionId: sessionRef.id,
        studentName,
        career,
        startTime: nowTimestamp,
      },
      updatedAt: serverTimestamp(),
    });
  });

  return sessionRef.id;
};

export const stopPrintSession = async (printer, detenidoPor = STOPPED_BY.STUDENT) => {
  const printerId = getPrinterId(printer);
  if (!printerId) throw printError(PRINT_ERRORS.PRINTER_NOT_FOUND);

  const printerRef = doc(db, 'printers', printerId);
  const endTimestamp = Timestamp.now();

  let activeSessionId = null;
  let startMs = null;

  await runTransaction(db, async (transaction) => {
    const printerSnap = await transaction.get(printerRef);

    if (!printerSnap.exists()) {
      throw printError(PRINT_ERRORS.PRINTER_NOT_FOUND);
    }

    const pData = printerSnap.data();
    activeSessionId = pData.currentSession?.sessionId || null;
    startMs = toMillis(pData.currentSession?.startTime);

    if (activeSessionId) {
      const durationSeconds = Math.max(0, Math.round((endTimestamp.toMillis() - startMs) / 1000));
      const durationFormatted = formatDuration(durationSeconds);

      const statusEnum = detenidoPor === STOPPED_BY.ADMIN
        ? SESSION_STATUS.FORCED_RELEASE
        : SESSION_STATUS.FINISHED;

      transaction.update(doc(db, 'print_sessions', activeSessionId), {
        endTime: endTimestamp,
        durationSeconds,
        durationFormatted,
        status: statusEnum,
        stoppedBy: detenidoPor,
        updatedAt: serverTimestamp(),
      });
    }

    transaction.update(printerRef, {
      status: PRINTER_STATUS.AVAILABLE,
      currentSession: deleteField(),
      updatedAt: serverTimestamp(),
    });
  });

  return { activeSessionId };
};

export const generateSecurityToken = () => {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};

export const buildPrinterQrUrl = (printerId, securityToken) => {
  const url = new URL(`/impresora/${printerId}`, window.location.origin);
  if (securityToken) url.searchParams.set('token', securityToken);
  return url.toString();
};

const getNextPrinterId = async () => {
  const snapshot = await getDocs(collection(db, 'printers'));
  const maxNumber = snapshot.docs.reduce((max, d) => {
    const match = /^printer_(\d+)$/.exec(d.id);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `printer_${String(maxNumber + 1).padStart(2, '0')}`;
};

export const createPrinter = async ({ name, model, status = PRINTER_STATUS.AVAILABLE }) => {
  const printerId = await getNextPrinterId();
  const printerRef = doc(db, 'printers', printerId);
  const securityToken = generateSecurityToken();

  await runTransaction(db, async (transaction) => {
    const existing = await transaction.get(printerRef);
    if (existing.exists()) {
      throw printError(PRINT_ERRORS.PRINTER_ID_TAKEN);
    }
    transaction.set(printerRef, {
      name,
      model,
      status,
      securityToken,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  return { id: printerId, docId: printerId, name, model, status, securityToken };
};

export const updatePrinter = async (printerId, updatedData) => {
  const printerRef = doc(db, 'printers', printerId);
  await updateDoc(printerRef, {
    ...updatedData,
    updatedAt: serverTimestamp()
  });
};

export const deletePrinter = async (printerId) => {
  const printerRef = doc(db, 'printers', printerId);
  await deleteDoc(printerRef);
};

export const regeneratePrinterToken = async (printerId) => {
  try {
    const characters = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let newToken = '';
    for (let i = 0; i < 10; i++) {
      newToken += characters.charAt(Math.floor(Math.random() * characters.length));
    }

    const printerRef = doc(db, 'printers', printerId);
    await updateDoc(printerRef, {
      securityToken: newToken,
      updatedAt: serverTimestamp(),
    });

    return newToken;
  } catch (error) {
    console.error('Error al regenerar token de la impresora:', error);
    throw error;
  }
};

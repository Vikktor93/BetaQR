// Pruebas de las reglas de seguridad de Firestore (firestore.rules)
// Se ejecutan contra el emulador local con: npm run test:rules
// Las funciones de ayuda replican las mismas operaciones que src/services/printerService.js.

import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';

const ADMIN_UID = 'admin-uid';
const PRINTER_ID = 'printer_01';
const CAREER = 'Ingeniería Civil en Informática';

let testEnv;

// Contextos: estudiante (sin login), administrador y usuario autenticado que NO es admin
const studentDb = () => testEnv.unauthenticatedContext().firestore();
const adminDb = () => testEnv.authenticatedContext(ADMIN_UID).firestore();
const intruderDb = () => testEnv.authenticatedContext('otro-usuario').firestore();

// --- Operaciones iguales a printerService.js ---

const sessionData = (printerId, printerName, studentName, startTime = serverTimestamp()) => ({
  printerId,
  printerName,
  studentName,
  career: CAREER,
  startTime,
  endTime: null,
  durationSeconds: 0,
  durationFormatted: '00:00:00',
  status: 'EN_CURSO',
  stoppedBy: null,
  createdAt: serverTimestamp(),
});

const startSession = (db, printerId = PRINTER_ID, studentName = 'Juan Pérez', startTime) => {
  const printerRef = doc(db, 'printers', printerId);
  const sessionRef = doc(collection(db, 'print_sessions'));
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(printerRef);
    tx.set(sessionRef, sessionData(printerId, snap.data().name, studentName, startTime));
    tx.update(printerRef, {
      status: 'Ocupado',
      currentSession: {
        sessionId: sessionRef.id,
        studentName,
        career: CAREER,
        startTime: startTime ?? serverTimestamp(),
      },
      updatedAt: serverTimestamp(),
    });
  }).then(() => sessionRef.id);
};

const stopSession = (db, stoppedBy = 'ESTUDIANTE', printerId = PRINTER_ID) => {
  const printerRef = doc(db, 'printers', printerId);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(printerRef);
    const sessionId = snap.data().currentSession?.sessionId || null;
    if (!sessionId) return null;
    tx.update(doc(db, 'print_sessions', sessionId), {
      endTime: serverTimestamp(),
      status: stoppedBy === 'ADMINISTRADOR' ? 'LIBERACION_FORZADA' : 'FINALIZADO',
      stoppedBy,
      updatedAt: serverTimestamp(),
    });
    tx.update(printerRef, {
      status: 'Disponible',
      currentSession: deleteField(),
      updatedAt: serverTimestamp(),
    });
    return sessionId;
  });
};

const formatDuration = (s) =>
  [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');

const writeDuration = async (db, sessionId, override = null) => {
  const ref = doc(db, 'print_sessions', sessionId);
  const { startTime, endTime } = (await getDoc(ref)).data();
  const seconds = Math.max(0, Math.round((endTime.toMillis() - startTime.toMillis()) / 1000));
  return updateDoc(ref, override ?? { durationSeconds: seconds, durationFormatted: formatDuration(seconds) });
};

// Deja una sesión cerrada con 2 horas de duración real, para probar la escritura de la duración
const seedClosedSession = (sessionId, status = 'FINALIZADO') =>
  testEnv.withSecurityRulesDisabled(async (context) => {
    const start = new Date(Date.now() - 2 * 3600 * 1000);
    await setDoc(doc(context.firestore(), 'print_sessions', sessionId), {
      ...sessionData(PRINTER_ID, 'Bambu Lab A1 Mini #01', 'Juan Pérez', Timestamp.fromDate(start)),
      createdAt: Timestamp.fromDate(start),
      endTime: Timestamp.now(),
      status,
      stoppedBy: status === 'FINALIZADO' ? 'ESTUDIANTE' : 'ADMINISTRADOR',
      updatedAt: Timestamp.now(),
    });
  });

// --- Preparación ---

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-betaqr',
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

after(async () => {
  await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'admins', ADMIN_UID), { email: 'admin@ulagos.cl' });
    await setDoc(doc(db, 'printers', PRINTER_ID), {
      name: 'Bambu Lab A1 Mini #01',
      model: 'Bambu Lab A1 Mini',
      status: 'Disponible',
      securityToken: 'a8f9e2b1c4d3e5f6',
    });
    await setDoc(doc(db, 'printers', 'printer_02'), {
      name: 'Bambu Lab P1S #02',
      model: 'Bambu Lab P1S',
      status: 'No disponible',
    });
  });
});

// --- Pruebas ---

describe('Impresoras: lectura', () => {
  test('el estudiante puede leer una impresora por su ID', async () => {
    await assertSucceeds(getDoc(doc(studentDb(), 'printers', PRINTER_ID)));
  });

  test('el estudiante NO puede listar todas las impresoras', async () => {
    await assertFails(getDocs(collection(studentDb(), 'printers')));
  });

  test('un usuario autenticado que no es admin NO puede listar impresoras', async () => {
    await assertFails(getDocs(collection(intruderDb(), 'printers')));
  });

  test('el admin puede listar las impresoras ordenadas por nombre (usePrinters)', async () => {
    const db = adminDb();
    await assertSucceeds(getDocs(query(collection(db, 'printers'), orderBy('name', 'asc'))));
  });
});

describe('Impresoras: gestión', () => {
  const newPrinter = {
    name: 'Nueva #03',
    model: 'Bambu Lab A1',
    status: 'Disponible',
    securityToken: '0011223344556677',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  test('el admin puede crear, editar, regenerar el token y eliminar impresoras', async () => {
    const db = adminDb();
    const ref = doc(db, 'printers', 'printer_03');
    await assertSucceeds(setDoc(ref, newPrinter));
    await assertSucceeds(updateDoc(ref, { name: 'Editada #03', updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(ref, { securityToken: 'ffeeddccbbaa9988', updatedAt: serverTimestamp() }));
    await assertSucceeds(deleteDoc(ref));
  });

  test('el admin NO puede guardar un estado inválido', async () => {
    await assertFails(updateDoc(doc(adminDb(), 'printers', PRINTER_ID), { status: 'En uso' }));
  });

  test('el estudiante NO puede crear, renombrar, cambiar el token ni eliminar impresoras', async () => {
    const db = studentDb();
    await assertFails(setDoc(doc(db, 'printers', 'printer_03'), newPrinter));
    await assertFails(updateDoc(doc(db, 'printers', PRINTER_ID), { name: 'Hackeada' }));
    await assertFails(updateDoc(doc(db, 'printers', PRINTER_ID), { securityToken: '' }));
    await assertFails(deleteDoc(doc(db, 'printers', PRINTER_ID)));
  });

  test('un usuario autenticado que no es admin NO puede crear impresoras', async () => {
    await assertFails(setDoc(doc(intruderDb(), 'printers', 'printer_03'), newPrinter));
  });
});

describe('Sesiones: flujo del estudiante', () => {
  test('flujo completo: iniciar, detener (STOP) y guardar la duración', async () => {
    const db = studentDb();
    const sessionId = await assertSucceeds(startSession(db));
    await assertSucceeds(stopSession(db));
    await assertSucceeds(writeDuration(db, sessionId));
  });

  test('puede guardar la duración real de una sesión larga', async () => {
    await seedClosedSession('sesion-larga');
    await assertSucceeds(writeDuration(studentDb(), 'sesion-larga'));
  });

  test('NO puede iniciar en una impresora ocupada', async () => {
    await startSession(studentDb());
    await assertFails(startSession(studentDb(), PRINTER_ID, 'Otra Persona'));
  });

  test('NO puede iniciar en una impresora no disponible', async () => {
    await assertFails(startSession(studentDb(), 'printer_02'));
  });

  test('NO puede iniciar con nombre vacío', async () => {
    await assertFails(startSession(studentDb(), PRINTER_ID, ''));
  });

  test('NO puede usar la hora de su dispositivo como inicio', async () => {
    const fakeStart = Timestamp.fromDate(new Date('2020-01-01'));
    await assertFails(startSession(studentDb(), PRINTER_ID, 'Juan Pérez', fakeStart));
  });

  test('NO puede crear una sesión sin ocupar la impresora', async () => {
    await assertFails(
      setDoc(
        doc(studentDb(), 'print_sessions', 'sesion-falsa'),
        sessionData(PRINTER_ID, 'X', 'Juan Pérez')
      )
    );
  });

  test('NO puede cerrar su sesión como liberación forzada del admin', async () => {
    await startSession(studentDb());
    await assertFails(stopSession(studentDb(), 'ADMINISTRADOR'));
  });

  test('NO puede guardar una duración falsa', async () => {
    await seedClosedSession('sesion-larga');
    await assertFails(
      writeDuration(studentDb(), 'sesion-larga', { durationSeconds: 60, durationFormatted: '00:01:00' })
    );
  });

  test('NO puede modificar la duración una vez guardada', async () => {
    await seedClosedSession('sesion-larga');
    await writeDuration(studentDb(), 'sesion-larga');
    await assertFails(
      writeDuration(studentDb(), 'sesion-larga', { durationSeconds: 1, durationFormatted: '00:00:01' })
    );
  });

  test('detener una sesión ya cerrada no escribe nada y no falla', async () => {
    await startSession(studentDb());
    await stopSession(studentDb());
    await assertSucceeds(stopSession(studentDb()));
  });
});

describe('Sesiones: administrador e historial', () => {
  test('el admin puede hacer una liberación forzada y guardar la duración', async () => {
    const sessionId = await startSession(studentDb());
    await assertSucceeds(stopSession(adminDb(), 'ADMINISTRADOR'));
    await assertSucceeds(writeDuration(adminDb(), sessionId));
  });

  test('el estudiante puede leer su propia sesión por ID', async () => {
    const sessionId = await startSession(studentDb());
    await assertSucceeds(getDoc(doc(studentDb(), 'print_sessions', sessionId)));
  });

  test('el estudiante NO puede listar el historial de sesiones', async () => {
    await startSession(studentDb());
    await assertFails(getDocs(collection(studentDb(), 'print_sessions')));
  });

  test('un usuario autenticado que no es admin NO puede listar el historial', async () => {
    await startSession(studentDb());
    await assertFails(getDocs(collection(intruderDb(), 'print_sessions')));
  });

  test('el admin puede listar el historial ordenado por inicio (sessionService)', async () => {
    await startSession(studentDb());
    const db = adminDb();
    await assertSucceeds(getDocs(query(collection(db, 'print_sessions'), orderBy('startTime', 'desc'))));
  });

  test('el estudiante NO puede eliminar sesiones', async () => {
    const sessionId = await startSession(studentDb());
    await assertFails(deleteDoc(doc(studentDb(), 'print_sessions', sessionId)));
  });
});

describe('Administradores', () => {
  test('nadie puede agregarse como admin desde la aplicación', async () => {
    await assertFails(setDoc(doc(intruderDb(), 'admins', 'otro-usuario'), { email: 'x@x.cl' }));
  });

  test('un admin puede leer su propio documento', async () => {
    await assertSucceeds(getDoc(doc(adminDb(), 'admins', ADMIN_UID)));
  });
});

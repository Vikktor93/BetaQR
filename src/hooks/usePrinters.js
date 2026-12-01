import { useState, useEffect } from "react";
import { collection, onSnapshot, query, orderBy } from "firebase/firestore";
import { db } from "../config/firebase";

export function usePrinters() {
  const [printers, setPrinters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const q = query(collection(db, "printers"), orderBy("name", "asc"));

    // Los errores (por ejemplo, falta de permisos) llegan por el segundo callback de onSnapshot
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const printerList = snapshot.docs.map((doc) => ({
          // 'estimate' evita que startTime llegue vacío mientras el servidor confirma la hora
          ...doc.data({ serverTimestamps: 'estimate' }),
          id: doc.id,
          docId: doc.id,
        }));
        setPrinters(printerList);
        setError(null);
        setLoading(false);
      },
      (err) => {
        console.error("Error al escuchar impresoras:", err);
        setError(err);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  return { printers, loading, error };
}

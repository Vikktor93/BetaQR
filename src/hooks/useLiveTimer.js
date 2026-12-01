import { useState, useEffect } from "react";

// Convierte startTime a milisegundos. Acepta Timestamp de Firestore, objetos { seconds },
// Date y strings ISO (sesiones antiguas). Devuelve null si no hay un valor válido.
const getStartTimeMs = (value) => {
  if (!value) return null;
  if (typeof value.toMillis === "function") return value.toMillis();
  if (typeof value.toDate === "function") return value.toDate().getTime();
  if (typeof value.seconds === "number") return value.seconds * 1000;
  if (value instanceof Date) return value.getTime();
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? null : parsed;
};

const formatElapsed = (diffMs) => {
  const totalSec = Math.floor(Math.max(0, diffMs) / 1000);
  const pad = (n) => String(n).padStart(2, "0");
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
};

// Cronómetro "HH:MM:SS" desde startTime hasta ahora, actualizado cada segundo.
// El tiempo transcurrido se calcula al renderizar; el efecto solo actualiza la hora actual
// con un intervalo, así no se llama a setState directamente dentro del efecto.
export function useLiveTimer(startTime) {
  const startMs = getStartTimeMs(startTime);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (startMs === null) return undefined;

    // Primera actualización inmediata (en el siguiente ciclo) y luego cada segundo
    const timeout = setTimeout(() => setNow(Date.now()), 0);
    const interval = setInterval(() => setNow(Date.now()), 1000);

    return () => {
      clearTimeout(timeout);
      clearInterval(interval);
    };
  }, [startMs]);

  if (startMs === null) return "00:00:00";
  return formatElapsed(now - startMs);
}

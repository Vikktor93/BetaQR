import { useState, useEffect } from "react";

export function useLiveTimer(startTime) {
  const [elapsed, setElapsed] = useState("00:00:00");

  useEffect(() => {
    if (!startTime) {
      setElapsed("00:00:00");
      return;
    }

    const getStartTimeMs = (val) => {
      if (!val) return null;
      if (typeof val.toMillis === "function") return val.toMillis();
      if (typeof val.toDate === "function") return val.toDate().getTime();
      if (typeof val.seconds === "number") return val.seconds * 1000;
      if (val instanceof Date) return val.getTime();
      const parsed = new Date(val).getTime();
      return isNaN(parsed) ? null : parsed;
    };

    const calculateElapsed = () => {
      const startMs = getStartTimeMs(startTime);
      if (!startMs) return;

      const now = Date.now();
      const diffMs = Math.max(0, now - startMs);

      const totalSec = Math.floor(diffMs / 1000);
      const hours = Math.floor(totalSec / 3600);
      const minutes = Math.floor((totalSec % 3600) / 60);
      const seconds = totalSec % 60;

      const pad = (n) => String(n).padStart(2, "0");
      setElapsed(`${pad(hours)}:${pad(minutes)}:${pad(seconds)}`);
    };

    calculateElapsed();
    const interval = setInterval(calculateElapsed, 1000);
    return () => clearInterval(interval);
  }, [startTime]);

  return elapsed;
}

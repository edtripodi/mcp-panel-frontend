import { useEffect, useState } from "react";

export interface ThrottleCountdown {
  /** `true` mientras `Date.now() < deadlineMs`. El caller lo aplica como
   *  `isDisabled` del botón. */
  disabled: boolean;
  /** Segundos restantes redondeados hacia arriba, o `0` cuando ya venció. */
  secondsLeft: number;
}

/** Countdown reactivo hasta un deadline en ms epoch. Re-renderiza cada
 *  segundo con `setTimeout` recursivo (evita el drift de `setInterval` bajo
 *  double-mount latente — el proyecto no usa `React.StrictMode` pero mantengo
 *  el patrón defensivo por si vuelve).
 *
 *  `deadlineMs = null` desarma el timer y devuelve `{disabled: false,
 *  secondsLeft: 0}` — el estado natural cuando no hay throttle activo.
 */
export function useThrottleCountdown(
  deadlineMs: number | null,
): ThrottleCountdown {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (deadlineMs === null || deadlineMs <= Date.now()) {
      return;
    }
    let handle: ReturnType<typeof setTimeout> | null = null;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (current < deadlineMs) {
        handle = setTimeout(tick, 1000);
      }
    };
    handle = setTimeout(tick, 1000);
    return () => {
      if (handle !== null) clearTimeout(handle);
    };
  }, [deadlineMs]);

  if (deadlineMs === null) return { disabled: false, secondsLeft: 0 };
  const remaining = deadlineMs - now;
  if (remaining <= 0) return { disabled: false, secondsLeft: 0 };
  return { disabled: true, secondsLeft: Math.ceil(remaining / 1000) };
}

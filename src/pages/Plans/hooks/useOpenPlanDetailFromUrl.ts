import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";

/** Lee `?detail=<planId>` de la URL una vez en mount. Si es un entero
 *  válido, invoca `onOpen(id)` (típicamente abre el modal de detail) y
 *  limpia el param con `replace: true` para que el modal no se re-abra
 *  al cerrarlo. Consumido por las 4 páginas que renderizan PlansModal
 *  (Plans, Bugs, Directives, FeatureRequests) para que la navegación
 *  desde el dashboard `/home` deje el detail abierto sin colisionar con
 *  el filtro `?id=<x>` existente. */
export function useOpenPlanDetailFromUrl(
  onOpen: (planId: number) => void,
): void {
  const [sp, setSp] = useSearchParams();

  useEffect(() => {
    const raw = sp.get("detail");
    if (!raw) return;
    const id = Number(raw);
    if (!Number.isInteger(id) || id <= 0) return;
    onOpen(id);
    setSp((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("detail");
      return next;
    }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import { useCallback, useState } from "react";
import { postServiceExec } from "../../../../../../api/managementClient";
import type {
  PostExecBody,
  PostExecResponse,
} from "../../../../../../api/types";
import { parseRetryAfter } from "../../../../../../lib/retryAfter";

interface Options {
  serviceSlug: string;
  onQueued: (res: PostExecResponse) => void;
}

/** Mutation compartida del `POST /exec`. Diferencias vs migrate/restart:
 *   - Invalida `listServiceCommands` (historial de exec), NO `deploys`.
 *   - **Estado 2026-08-02**: el hook no implementó `/be/exec` — devuelve
 *     502 `request_failed`. El copy user-friendly ("exec aún no habilitado
 *     en el host") lo produce `extractApiError`. La orden queda registrada
 *     en `/commands` como `request_failed`; invalidar commands también en
 *     `onError` para reflejarlo en la CommandsTab. */
export function useExecMutation({ serviceSlug, onQueued }: Options) {
  const qc = useQueryClient();
  const [deadlineMs, setDeadlineMs] = useState<number | null>(null);

  const mutation = useMutation({
    mutationFn: (body: PostExecBody) => postServiceExec(serviceSlug, body),
    retry: false,
    onSuccess: (res) => {
      onQueued(res);
      qc.invalidateQueries({ queryKey: ["getProdStatus"] });
      qc.invalidateQueries({ queryKey: ["listServiceCommands"] });
    },
    onError: (err) => {
      const retryIn = parseRetryAfter(err as AxiosError);
      if (retryIn !== null) setDeadlineMs(Date.now() + retryIn * 1000);
      // El 502 request_failed sí registró la fila local — refrescamos
      // Commands para verla como `request_failed`.
      const status = (err as AxiosError).response?.status;
      if (status === 502) {
        qc.invalidateQueries({ queryKey: ["listServiceCommands"] });
      }
    },
  });

  const reset = useCallback(() => {
    mutation.reset();
    setDeadlineMs(null);
  }, [mutation]);

  return { mutation, deadlineMs, reset };
}

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import { useCallback, useState } from "react";
import { postServiceMigrate } from "../../../../../../api/managementClient";
import type {
  PostBeOperationResponse,
  PostMigrateBody,
} from "../../../../../../api/types";
import { parseRetryAfter } from "../../../../../../lib/retryAfter";

interface Options {
  serviceSlug: string;
  onQueued: (res: PostBeOperationResponse) => void;
}

/** Mutation compartida del `POST /migrate`. Encapsula:
 *   - `retry: false` (nunca reintentar automáticamente órdenes de prod).
 *   - Countdown 429: detecta `retry_after_s` + Retry-After, expone
 *     `deadlineMs` para el `useThrottleCountdown` del botón.
 *   - Invalidación en éxito: `getProdStatus` + `listBeDeploys` (el
 *     historial de órdenes lo consume `LocalOrdersTab`).
 *   - `onQueued` para abrir el `BeDeployProgressModal` con el
 *     `remote_deploy_id` recién asignado.
 *
 *  403/502 NO tienen tratamiento especial: llegan a `<ApiErrorMessage>` del
 *  modal via `mutation.error`. `extractApiError` produce el copy correcto. */
export function useMigrateMutation({ serviceSlug, onQueued }: Options) {
  const qc = useQueryClient();
  const [deadlineMs, setDeadlineMs] = useState<number | null>(null);

  const mutation = useMutation({
    mutationFn: (body: PostMigrateBody) => postServiceMigrate(serviceSlug, body),
    retry: false,
    onSuccess: (res) => {
      onQueued(res);
      qc.invalidateQueries({ queryKey: ["getProdStatus"] });
      qc.invalidateQueries({ queryKey: ["infra", "prod", "be", "deploys"] });
      qc.invalidateQueries({
        queryKey: ["getServiceMigrationsHistory", serviceSlug],
      });
    },
    onError: (err) => {
      const retryIn = parseRetryAfter(err as AxiosError);
      if (retryIn !== null) setDeadlineMs(Date.now() + retryIn * 1000);
    },
  });

  const reset = useCallback(() => {
    mutation.reset();
    setDeadlineMs(null);
  }, [mutation]);

  return { mutation, deadlineMs, reset };
}

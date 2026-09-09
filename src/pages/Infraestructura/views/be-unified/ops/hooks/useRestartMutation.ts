import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import { useCallback, useState } from "react";
import { postServiceRestart } from "../../../../../../api/managementClient";
import type {
  PostBeOperationResponse,
  PostRestartBody,
} from "../../../../../../api/types";
import { parseRetryAfter } from "../../../../../../lib/retryAfter";

interface Options {
  serviceSlug: string;
  onQueued: (res: PostBeOperationResponse) => void;
}

/** Mutation compartida del `POST /restart`. Mismo patrón que
 *  `useMigrateMutation`: `retry: false`, countdown 429, invalidación de
 *  `getProdStatus` + deploys. No invalida el history de migraciones — un
 *  restart no ejecuta migraciones.
 *
 *  Gates: `operate_prod` (mismo que migrate) + throttle 120s → 429. */
export function useRestartMutation({ serviceSlug, onQueued }: Options) {
  const qc = useQueryClient();
  const [deadlineMs, setDeadlineMs] = useState<number | null>(null);

  const mutation = useMutation({
    mutationFn: (body: PostRestartBody) => postServiceRestart(serviceSlug, body),
    retry: false,
    onSuccess: (res) => {
      onQueued(res);
      qc.invalidateQueries({ queryKey: ["getProdStatus"] });
      qc.invalidateQueries({ queryKey: ["infra", "prod", "be", "deploys"] });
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

import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GitMerge } from "lucide-react";
import { mcp } from "../../../../api/managementClient";
import { featureVerdictColor, featureVerdictLabel } from "../../../../api/labels";
import type {
  FeatureJob, PostFeatureApproveMergeResponse,
} from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";

export interface FeatureApproveMergeFormProps {
  job: FeatureJob;
  onSuccess: () => void;
  onCancel: () => void;
}

/** Aprueba el merge de un feature `ready_review` (`POST /feature_jobs/{id}/
 *  approve_merge`): mergea a main y cierra el plan. Acción no reversible por
 *  UI → confirmación explícita. Gate real (nota 387): staff backend del slug
 *  o admin (el botón ya viene gateado desde el detalle). */
export function FeatureApproveMergeForm({
  job, onSuccess, onCancel,
}: FeatureApproveMergeFormProps) {
  const qc = useQueryClient();

  const merge = useMutation({
    mutationFn: async () => (
      await mcp.post<PostFeatureApproveMergeResponse>(
        `/api/management/feature_jobs/${job.id}/approve_merge`,
        {},
      )
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarFeatureJobs"] });
      qc.invalidateQueries({ queryKey: ["getFeatureJob", job.id] });
      qc.invalidateQueries({ queryKey: ["getListarPlanEvents"] });
      qc.invalidateQueries({ queryKey: ["getListarPlans"] });
      qc.invalidateQueries({ queryKey: ["getPlan", job.plan_id] });
      onSuccess();
    },
  });

  const v = job.verdicts;

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Aprobar merge del feature
        </h2>
        <p className="text-xs text-default-500 mt-1">
          Feature · job #{job.id} · plan #{job.plan_id}
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        <div className="bg-warning-50 border border-warning-200 rounded-md p-3 space-y-1">
          <p className="text-xs font-semibold text-warning-700 uppercase">
            Esto mergea a main y cierra el plan
          </p>
          <p className="text-xs text-warning-700">
            Se lleva la branch <code>{job.branch ?? "del feature"}</code> a main
            y el plan #{job.plan_id} pasa a <code>done</code>. Revisá los
            veredictos y el diff antes de confirmar.
          </p>
        </div>

        {v && (v.diff || v.e2e || v.security) && (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-default-500 uppercase">
              Veredictos
            </p>
            <div className="flex flex-wrap gap-1.5">
              {v.diff && (
                <Chip size="sm" variant="flat" color={featureVerdictColor(v.diff)}>
                  Diff: {featureVerdictLabel(v.diff)}
                </Chip>
              )}
              {v.e2e && (
                <Chip size="sm" variant="flat" color={featureVerdictColor(v.e2e)}>
                  E2E: {featureVerdictLabel(v.e2e)}
                </Chip>
              )}
              {v.security && (
                <Chip
                  size="sm"
                  variant="flat"
                  color={featureVerdictColor(v.security)}
                >
                  Seguridad: {featureVerdictLabel(v.security)}
                </Chip>
              )}
            </div>
          </div>
        )}

        {merge.isError && <ApiErrorMessage error={merge.error} />}
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button
          size="sm"
          variant="light"
          onPress={onCancel}
          isDisabled={merge.isPending}
        >
          Cancelar
        </Button>
        <Button
          size="sm"
          color="success"
          startContent={<GitMerge size={14} />}
          isLoading={merge.isPending}
          onPress={() => merge.mutate()}
        >
          Aprobar y mergear
        </Button>
      </footer>
    </div>
  );
}

import { Button } from "@heroui/button";
import { Textarea } from "@heroui/input";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MessageSquare } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../../api/managementClient";
import type { DesignJob, PostDesignAnswerResponse } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";

export interface DesignAnswerFormProps {
  job: DesignJob;
  onSuccess: () => void;
  onCancel: () => void;
}

/** Contesta las preguntas del designer (`POST /design_jobs/{id}/answer`). El
 *  texto viaja al `--resume` de la sesión claude del design-worker, que
 *  retoma con contexto completo (+1 round). Gate: `read_public` del scope
 *  (contestar es barato). */
export function DesignAnswerForm({ job, onSuccess, onCancel }: DesignAnswerFormProps) {
  const [answersMd, setAnswersMd] = useState("");
  const qc = useQueryClient();

  const answer = useMutation({
    mutationFn: async () => (
      await mcp.post<PostDesignAnswerResponse>(
        `/api/management/design_jobs/${job.id}/answer`,
        { answers_md: answersMd.trim() },
      )
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarDesignJobs"] });
      qc.invalidateQueries({ queryKey: ["getDesignJob", job.id] });
      qc.invalidateQueries({ queryKey: ["getListarPlanEvents"] });
      qc.invalidateQueries({ queryKey: ["getFeatureFlow", job.plan_id] });
      onSuccess();
    },
  });

  const canSubmit = answersMd.trim().length > 0 && !answer.isPending;

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Contestar al designer
        </h2>
        <p className="text-xs text-default-500 mt-1">
          Diseño · job #{job.id} · plan #{job.plan_id}
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
        {job.questions_md?.trim() && (
          <div className="bg-warning-50 border border-warning-200 rounded-md p-3 space-y-1">
            <p className="text-xs font-semibold text-warning-700 uppercase">
              Preguntas abiertas
            </p>
            <p className="text-xs text-warning-700 whitespace-pre-wrap">
              {job.questions_md}
            </p>
          </div>
        )}

        <Textarea
          size="sm"
          variant="bordered"
          label="Tu respuesta"
          placeholder="Markdown libre. Retoma la MISMA sesión del designer (no arranca de cero)."
          minRows={5}
          isRequired
          value={answersMd}
          onValueChange={setAnswersMd}
          description="El design-worker suma un round y sigue con tu respuesta."
        />

        {answer.isError && <ApiErrorMessage error={answer.error} />}
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button
          size="sm"
          variant="light"
          onPress={onCancel}
          isDisabled={answer.isPending}
        >
          Cancelar
        </Button>
        <Button
          size="sm"
          color="primary"
          startContent={<MessageSquare size={14} />}
          isDisabled={!canSubmit}
          isLoading={answer.isPending}
          onPress={() => answer.mutate()}
        >
          Enviar respuesta
        </Button>
      </footer>
    </div>
  );
}

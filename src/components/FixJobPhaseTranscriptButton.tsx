import { Button } from "@heroui/button";
import { useMutation } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { ExternalLink } from "lucide-react";
import { useMemo, useState } from "react";
import { mcp } from "../api/managementClient";
import type { FixJobTranscriptResponse } from "../api/types";

interface FriendlyError {
  message: string;
  hint?: string;
}

const ERROR_LABELS: Record<string, FriendlyError> = {
  no_transcript: {
    message: "Corrida sin transcript guardado.",
    hint: "Sucede en corridas previas a la config del bucket S3.",
  },
  s3_not_configured: {
    message: "Transcript no disponible: storage S3 no configurado.",
    hint: "Avisale a un admin para habilitar el bucket de transcripts.",
  },
  phase_not_found: {
    message: "La fase no existe o no pertenece a este job.",
  },
  forbidden: {
    message: "No tenés permiso para ver este transcript.",
  },
};

function mapTranscriptError(err: unknown): FriendlyError {
  if (err instanceof AxiosError) {
    const data = err.response?.data as Record<string, unknown> | undefined;
    const code = typeof data?.error === "string" ? data.error : null;
    if (code && code in ERROR_LABELS) return ERROR_LABELS[code];
    const status = err.response?.status;
    if (status === 403) return ERROR_LABELS.forbidden;
    if (status === 404) return ERROR_LABELS.phase_not_found;
  }
  return {
    message: "No pudimos obtener el transcript en este momento.",
    hint: "Probá de nuevo; si persiste, avisá al equipo.",
  };
}

export interface FixJobPhaseTranscriptButtonProps {
  jobId: number;
  phaseId: number;
  /** Etiqueta de la fase para el `aria-label` ("triage", "fixer", etc.). */
  phaseLabel: string;
}

/** Trigger one-shot que pide la presigned URL y abre el transcript del agente
 *  en una pestaña nueva. La URL S3 vence en 15 min — no la cacheamos. */
export function FixJobPhaseTranscriptButton({
  jobId, phaseId, phaseLabel,
}: FixJobPhaseTranscriptButtonProps) {
  const [showError, setShowError] = useState(false);

  const mutation = useMutation({
    mutationFn: async () => (
      await mcp.get<FixJobTranscriptResponse>(
        `/api/management/fix_jobs/${jobId}/phases/${phaseId}/transcript`,
      )
    ).data,
    onSuccess: (data) => {
      setShowError(false);
      window.open(data.url, "_blank", "noopener,noreferrer");
    },
    onError: () => setShowError(true),
  });

  const friendly = useMemo(
    () => (mutation.error ? mapTranscriptError(mutation.error) : null),
    [mutation.error],
  );

  return (
    <div className="space-y-1">
      <Button
        size="sm"
        variant="flat"
        color="secondary"
        isLoading={mutation.isPending}
        startContent={!mutation.isPending && <ExternalLink size={14} />}
        onPress={() => mutation.mutate()}
        aria-label={`Abrir transcript de la fase ${phaseLabel}`}
      >
        Ver transcript
      </Button>
      {showError && friendly && (
        <div className="bg-danger-50 border border-danger-200 rounded-md p-2 space-y-0.5">
          <p className="text-xs text-danger font-medium">{friendly.message}</p>
          {friendly.hint && (
            <p className="text-xs text-default-600">{friendly.hint}</p>
          )}
        </div>
      )}
    </div>
  );
}

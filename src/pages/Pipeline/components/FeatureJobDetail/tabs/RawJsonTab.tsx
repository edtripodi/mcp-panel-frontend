import type { FeatureJob } from "../../../../../api/types";
import { CopyButton } from "../../../../../components/CopyButton";

export interface RawJsonTabProps {
  job: FeatureJob;
}

/** Payload crudo del feature_job — utility para devs/PMs que necesitan la
 *  raw. Formatea con 2 espacios de indent. Copy button arriba a la derecha. */
export function RawJsonTab({ job }: RawJsonTabProps) {
  const text = JSON.stringify(job, null, 2);
  return (
    <div className="h-full min-h-0 flex flex-col p-4 md:p-6 space-y-2">
      <div className="flex items-center justify-between flex-shrink-0">
        <p className="text-xs font-semibold text-default-500 uppercase">
          Payload crudo · <span className="font-mono">GET /feature_jobs/{job.id}</span>
        </p>
        <CopyButton
          text={text}
          ariaLabel="Copiar el payload crudo"
          tooltip="Copiar el JSON al portapapeles"
        />
      </div>
      <pre className="flex-1 min-h-0 overflow-auto rounded-md border border-divider bg-default-50 p-3 text-xs font-mono text-default-700 whitespace-pre">
        {text}
      </pre>
    </div>
  );
}

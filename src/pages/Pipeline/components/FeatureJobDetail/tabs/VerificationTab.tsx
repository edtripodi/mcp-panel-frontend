import { Chip } from "@heroui/chip";
import { useMemo } from "react";
import type { FeatureJob, FeatureVerdictEntry } from "../../../../../api/types";
import {
  featureVerdictColor, featureVerdictKeyLabel, featureVerdictLabel,
} from "../../../../../api/labels";
import { latestVerdicts } from "../../../utils/featureVerdicts";
import { VerificationBlastRadiusTable } from "./VerificationBlastRadiusTable";
import { VerificationCallsTable } from "./VerificationCallsTable";
import { VerificationConventionsTable } from "./VerificationConventionsTable";
import { VerificationHallazgosList } from "./VerificationHallazgosList";
import { VerificationSideNav } from "./VerificationSideNav";
import { VerificationTestsBlock } from "./VerificationTestsBlock";

export interface VerificationTabProps {
  job: FeatureJob;
  selectedValidator: string | null;
  onSelectValidator: (key: string) => void;
}

/** Drill-down de verdicts. Layout master-detail:
 *  - Nav lateral (min 180px): un item por validator del set más reciente.
 *  - Panel derecho: banner con detail + tablas condicionales según qué
 *    sección del `report` tenga contenido.
 *
 *  Toda la data del `report` se surfacea acá — es el "cerebro" del rediseño. */
export function VerificationTab({
  job, selectedValidator, onSelectValidator,
}: VerificationTabProps) {
  const verdicts = useMemo(() => latestVerdicts(job.verdicts), [job.verdicts]);
  const current = useMemo<FeatureVerdictEntry | null>(() => {
    if (!selectedValidator) return verdicts[0] ?? null;
    return verdicts.find((v) => v.validator_key === selectedValidator)
      ?? verdicts[0] ?? null;
  }, [verdicts, selectedValidator]);

  if (verdicts.length === 0) {
    return (
      <div className="p-6 text-sm text-default-500 italic">
        Todavía sin veredictos (el executor no llegó a verificar).
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 divide-x divide-divider">
      <aside className="flex-shrink-0 overflow-y-auto max-w-[220px]">
        <VerificationSideNav
          verdicts={verdicts}
          selectedKey={current?.validator_key ?? null}
          onSelect={onSelectValidator}
        />
      </aside>
      <section className="flex-1 min-w-0 overflow-y-auto p-4 space-y-4">
        {current && <VerdictPane verdict={current} />}
      </section>
    </div>
  );
}

function VerdictPane({ verdict }: { verdict: FeatureVerdictEntry }) {
  const label = featureVerdictKeyLabel(verdict.validator_key);
  const stateLabel = featureVerdictLabel(verdict.state);
  const color = featureVerdictColor(verdict.state);
  const detail = verdict.detail?.trim();
  const report = verdict.report;

  return (
    <>
      <header className="space-y-1">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">{label}</h3>
          <Chip size="sm" variant="flat" color={color}>{stateLabel}</Chip>
          {verdict.round > 0 && (
            <span className="text-xs text-default-500 font-mono">
              round {verdict.round}
            </span>
          )}
        </div>
        {detail && (
          <div
            className={
              "rounded-md p-2 text-xs "
              + bannerClassesFor(color)
            }
          >
            {detail}
          </div>
        )}
      </header>

      {(report?.calls?.length ?? 0) > 0 && (
        <VerificationCallsTable calls={report!.calls!} />
      )}

      {(report?.hallazgos?.length ?? 0) > 0 && (
        <VerificationHallazgosList hallazgos={report!.hallazgos!} />
      )}

      {(report?.blast_radius?.length ?? 0) > 0 && (
        <VerificationBlastRadiusTable entries={report!.blast_radius!} />
      )}

      {(report?.conventions?.length ?? 0) > 0 && (
        <VerificationConventionsTable checks={report!.conventions!} />
      )}

      {(report?.tests?.length ?? 0) > 0 && (
        <VerificationTestsBlock tests={report!.tests!} />
      )}

      {isReportEmpty(report) && !detail && (
        <p className="text-xs text-default-400 italic">
          El validator no dejó reporte estructurado para esta ronda.
        </p>
      )}
    </>
  );
}

function bannerClassesFor(color: string): string {
  switch (color) {
    case "success":
      return "bg-success-50 border border-success-200 text-success-800";
    case "warning":
      return "bg-warning-50 border border-warning-200 text-warning-800";
    case "danger":
      return "bg-danger-50 border border-danger-200 text-danger-800";
    default:
      return "bg-default-50 border border-default-200 text-default-700";
  }
}

function isReportEmpty(
  r: FeatureVerdictEntry["report"] | null | undefined,
): boolean {
  if (!r) return true;
  return (r.calls?.length ?? 0) === 0
    && (r.hallazgos?.length ?? 0) === 0
    && (r.blast_radius?.length ?? 0) === 0
    && (r.conventions?.length ?? 0) === 0
    && (r.tests?.length ?? 0) === 0;
}

import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { AlertTriangle, Maximize2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  designJobStatusColor, designJobStatusLabel,
  featureJobStatusColor, featureJobStatusLabel,
  PLAN_KIND_LABELS,
  triageClassificationColor, triageClassificationLabel,
  triageJobStatusColor, triageJobStatusLabel,
} from "../../../api/labels";
import type { PlanKind } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import {
  getStoredVisibility, setStoredVisibility, type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../lib/tableColumns";
import type { PipelineJob } from "../../Sandbox/components/CompactJobCard";
import { PIPELINE_JOB_KIND_LABEL } from "../../Sandbox/components/CompactJobCard";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import { KIND_COLOR } from "../../Plans/utils/planChipColors";
import { PLANS_TABLE_CLASS_NAMES } from "../../Plans/utils/tableClassNames";
import type { PipelineStageOrAll } from "../hooks/useJobBucketCounts";
import type { JobBucket } from "../utils/jobBuckets";
import { JOB_BUCKET_LABELS } from "../utils/jobBuckets";

/** Label del stage para el copy de la tabla ("Sin corridas de …"). Cuando
 *  la vista combina las 3 etapas caemos a un genérico. */
function stageCopyLabel(stage: PipelineStageOrAll): string {
  if (stage === "all") return "corridas";
  return `corridas de ${PIPELINE_JOB_KIND_LABEL[stage].toLowerCase()}`;
}

type ColumnKey =
  | "id"
  | "plan"
  | "service"
  | "status"
  | "extra"
  | "rounds"
  | "requested_at"
  | "finished_at"
  | "actions";

const BASE_COLUMNS: ReadonlyArray<TableColumnSpec<ColumnKey>> = [
  { key: "id", label: "#", alwaysVisible: true },
  { key: "plan", label: "Plan", alwaysVisible: true },
  { key: "service", label: "Service" },
  { key: "status", label: "Estado" },
  { key: "extra", label: "Detalle" },
  { key: "rounds", label: "Rondas", defaultVisible: false },
  { key: "requested_at", label: "Encolado", defaultVisible: false },
  { key: "finished_at", label: "Cerrado", defaultVisible: false },
  // Siempre visible: es el afordance explícito del detalle. El row click
  // sigue funcionando, pero no se descubre solo.
  { key: "actions", label: "", alwaysVisible: true },
];

const COLUMN_WIDTHS: Record<ColumnKey, number> = {
  id: 90,
  plan: 380,
  service: 140,
  status: 130,
  extra: 200,
  rounds: 90,
  requested_at: 150,
  finished_at: 150,
  actions: 130,
};

const HIDE_ON_SM = "hidden md:table-cell";
const HIDE_ON_MD = "hidden lg:table-cell";

function responsiveClass(key: ColumnKey): string {
  switch (key) {
    case "service":
    case "status":
      return HIDE_ON_SM;
    case "extra":
    case "rounds":
    case "requested_at":
    case "finished_at":
      return HIDE_ON_MD;
    default:
      return "";
  }
}

export interface PipelineJobsTableProps {
  items: PipelineJob[];
  stage: PipelineStageOrAll;
  bucket: JobBucket;
  totalUnfiltered: number;
  isLoading: boolean;
  error: unknown;
  approx: boolean;
  /** Prefijo del `tableId` para localStorage de column visibility. La stage
   *  se concatena → cada tab guarda sus propias prefs. */
  tableIdPrefix: string;
  onSelectJob: (job: PipelineJob) => void;
  /** Cuando hay serviceSlug filtrado, ocultamos la columna Service (redundante).
   *  Igual el user puede prenderla desde el menú si quiere. */
  hasServiceFilter: boolean;
  /** Cuando se provee, la tabla asume que los items ya fueron pre-filtrados
   *  al `plan_id` buscado (ver `PipelineJobsSection`). El label del contador
   *  y el empty state cambian para reflejar el modo "búsqueda por ID". */
  focusPlanId?: number | null;
}

/** Tabla de jobs de UNA stage del pipeline. Reusa `PLANS_TABLE_CLASS_NAMES`
 *  (header sticky + look-feel coherente con `PlansTable` / `BugsTable` / etc.)
 *  y `TableColumnsMenu` para ocultar columnas. Click en fila abre modal
 *  (el consumer setea el `view` del `PipelineJobDetailModal`). */
export function PipelineJobsTable({
  items, stage, bucket, totalUnfiltered, isLoading, error, approx,
  tableIdPrefix, onSelectJob, hasServiceFilter, focusPlanId,
}: PipelineJobsTableProps) {
  const tableId = `${tableIdPrefix}-${stage}`;

  const columns = useMemo(() => {
    // Rondas no aplica a triage — la escondemos por default en esa stage
    // (el user puede prenderla desde el menú si insiste).
    if (stage === "triage") {
      return BASE_COLUMNS.filter((c) => c.key !== "rounds");
    }
    return BASE_COLUMNS;
  }, [stage]);

  const [visibility, setVisibility] = useState<
    TableColumnVisibility<ColumnKey>
  >(() => getStoredVisibility(tableId, columns));

  useEffect(() => {
    setVisibility(getStoredVisibility(tableId, columns));
  }, [tableId, columns]);

  const handleVisibilityChange = (
    next: TableColumnVisibility<ColumnKey>,
  ) => {
    setVisibility(next);
    setStoredVisibility(tableId, next);
  };

  const isCol = (k: ColumnKey) => visibility[k] !== false;

  const visibleColumns = useMemo(() => {
    return columns.filter((c) => {
      if (!isCol(c.key)) return false;
      // Auto-hide service cuando hay filtro server-side por service_slug
      // (la columna sería un chip repetido en todas las filas). El user
      // puede re-mostrarla desde el menú.
      if (c.key === "service" && hasServiceFilter) return false;
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columns, visibility, hasServiceFilter]);

  if (isLoading && items.length === 0) {
    return <Spinner size="sm" label="Cargando jobs…" />;
  }
  if (error) return <ApiErrorMessage error={error} />;
  if (items.length === 0) {
    const label = stageCopyLabel(stage);
    return (
      <p className="text-default-500 mt-2">
        {focusPlanId != null
          ? `Sin ${label} para el plan #${focusPlanId}.`
          : bucket === "all"
          ? `Sin ${label} con los filtros actuales.`
          : `Sin ${label} en "${JOB_BUCKET_LABELS[bucket]}".`}
      </p>
    );
  }

  return (
    <div className="flex flex-col h-full gap-2">
      <div className="flex items-center justify-between gap-2 flex-wrap flex-shrink-0">
        <p className="text-xs text-default-500">
          {focusPlanId != null ? (
            <>
              {items.length} para plan #{focusPlanId}
              {" · ID exacto ignora bucket/service/status"}
            </>
          ) : (
            <>
              {items.length} de {totalUnfiltered}
              {approx && <> · aprox. (cap {totalUnfiltered}+)</>}
              {bucket !== "all" && <> · filtro "{JOB_BUCKET_LABELS[bucket]}"</>}
            </>
          )}
        </p>
        <TableColumnsMenu
          columns={columns}
          value={visibility}
          onChange={handleVisibilityChange}
        />
      </div>
      <div className="flex-1 min-h-0 overflow-auto">
        <Table
          aria-label={`Jobs de ${stageCopyLabel(stage)}`}
          removeWrapper
          classNames={PLANS_TABLE_CLASS_NAMES}
          selectionMode="single"
          onRowAction={(key) => {
            const found = items.find(
              (it) => `${it.kind}-${it.job.id}` === String(key),
            );
            if (found) onSelectJob(found);
          }}
        >
          <TableHeader columns={visibleColumns}>
            {(col) => (
              <TableColumn
                key={col.key}
                className={responsiveClass(col.key)}
                width={COLUMN_WIDTHS[col.key]}
              >
                {col.label}
              </TableColumn>
            )}
          </TableHeader>
          <TableBody items={items}>
            {(entry) => (
              // Compound key: distintos stages tienen ID-spaces separados
              // (Triage #15 ≠ Design #15 ≠ Feature #15). Sin prefijo, React
              // Aria colisiona claves y deja filas fantasma en las
              // transiciones de `items` — típico al aplicar/quitar el filtro
              // por plan_id.
              <TableRow
                key={`${entry.kind}-${entry.job.id}`}
                className="cursor-pointer"
              >
                {(columnKey) => (
                  <TableCell
                    className={responsiveClass(columnKey as ColumnKey)}
                  >
                    {renderCell(entry, columnKey as ColumnKey, onSelectJob)}
                  </TableCell>
                )}
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function renderCell(
  entry: PipelineJob,
  columnKey: ColumnKey,
  onSelectJob: (job: PipelineJob) => void,
): React.ReactNode {
  const { kind, job } = entry;
  switch (columnKey) {
    case "id":
      return (
        <code className="text-xs text-default-600">
          {PIPELINE_JOB_KIND_LABEL[kind]} #{job.id}
        </code>
      );
    case "plan":
      return (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <PlanKindChip kind={job.plan_kind ?? null} />
            <code className="text-[11px] text-default-500">
              plan #{job.plan_id}
            </code>
          </div>
          {job.plan_title ? (
            <span className="text-sm text-foreground line-clamp-2 leading-snug">
              {job.plan_title}
            </span>
          ) : (
            <span className="text-xs text-default-400">Sin título</span>
          )}
        </div>
      );
    case "service":
      return job.service_slug ? (
        <code className="text-xs text-default-600">{job.service_slug}</code>
      ) : (
        <span className="text-default-400 text-xs">—</span>
      );
    case "status":
      return <StatusChip entry={entry} />;
    case "extra":
      if (kind === "triage") {
        if (job.classification) {
          return (
            <Chip
              size="sm"
              variant="flat"
              color={triageClassificationColor(job.classification)}
            >
              {triageClassificationLabel(job.classification)}
            </Chip>
          );
        }
        if (job.last_error) {
          return (
            <AppTooltip variant="action" title={job.last_error}>
              <span className="inline-flex items-center gap-1 text-[11px] text-danger-600">
                <AlertTriangle size={12} aria-hidden />
                {job.last_error.slice(0, 40)}
                {job.last_error.length > 40 && "…"}
              </span>
            </AppTooltip>
          );
        }
        return <span className="text-default-400 text-xs">—</span>;
      }
      if (kind === "design") {
        return (
          <div className="flex items-center gap-1.5 flex-wrap">
            {job.has_questions && (
              <Chip size="sm" variant="flat" color="warning">preguntas</Chip>
            )}
            {job.has_design && (
              <Chip size="sm" variant="flat" color="success">diseño</Chip>
            )}
            {!job.has_questions && !job.has_design && (
              <span className="text-default-400 text-xs">—</span>
            )}
          </div>
        );
      }
      // feature
      return job.branch ? (
        <code className="text-[11px] text-default-600 truncate max-w-[180px] inline-block align-bottom">
          {job.branch}
        </code>
      ) : (
        <span className="text-default-400 text-xs">—</span>
      );
    case "rounds":
      if (kind === "triage") {
        return <span className="text-default-400 text-xs">—</span>;
      }
      return (
        <span className="text-xs text-default-600 tabular-nums">
          {job.rounds}
        </span>
      );
    case "requested_at":
      return job.requested_at ? (
        <span className="text-xs text-default-600">
          {formatDateTime(job.requested_at)}
        </span>
      ) : (
        <span className="text-default-400 text-xs">—</span>
      );
    case "finished_at":
      return job.finished_at ? (
        <span className="text-xs text-default-600">
          {formatDateTime(job.finished_at)}
        </span>
      ) : (
        <span className="text-default-400 text-xs">En curso</span>
      );
    case "actions":
      return (
        <Button
          size="sm"
          variant="light"
          color="primary"
          startContent={<Maximize2 size={14} />}
          // `stopPropagation`: la fila entera ya dispara `onRowAction`. Sin
          // esto el click cuenta dos veces (botón + fila) y el modal se abre
          // y se vuelve a montar en el mismo gesto.
          onPress={() => onSelectJob(entry)}
          onClick={(e) => e.stopPropagation()}
        >
          Ver detalle
        </Button>
      );
  }
}

function StatusChip({ entry }: { entry: PipelineJob }) {
  if (entry.kind === "triage") {
    return (
      <Chip
        size="sm"
        variant="flat"
        color={triageJobStatusColor(entry.job.status)}
      >
        {triageJobStatusLabel(entry.job.status)}
      </Chip>
    );
  }
  if (entry.kind === "design") {
    return (
      <Chip
        size="sm"
        variant="flat"
        color={designJobStatusColor(entry.job.status)}
      >
        {designJobStatusLabel(entry.job.status)}
      </Chip>
    );
  }
  return (
    <Chip
      size="sm"
      variant="flat"
      color={featureJobStatusColor(entry.job.status)}
    >
      {featureJobStatusLabel(entry.job.status)}
    </Chip>
  );
}

function PlanKindChip({ kind }: { kind: PlanKind | null | undefined }) {
  if (!kind) return null;
  return (
    <Chip size="sm" variant="flat" color={KIND_COLOR[kind]}>
      {PLAN_KIND_LABELS[kind] ?? kind}
    </Chip>
  );
}

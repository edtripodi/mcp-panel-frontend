import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { PieChart as PieChartIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { PLAN_KIND_LABELS } from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type {
  PlanKind, PlanKindSummaryEntry, PlanKindSummaryResponse,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { MiniDonut } from "../../Metrics/components/charts/MiniDonut";
import { chartColors } from "../../Metrics/utils/chartColors";
import { ymdToIsoSince, ymdToIsoUntil } from "../utils/dateRange";

/** Orden de despliegue de kinds en la tabla-legend. Difiere del orden del
 *  BE (que es alfabético/enum) para poner los kinds de trabajo activo
 *  primero (plan/bug/FR) y luego los auxiliares (directive/task). */
const KIND_DISPLAY_ORDER: PlanKind[] = [
  "plan", "bug", "feature_request", "directive", "task",
];

const KIND_COLOR: Record<PlanKind, string> = {
  plan: chartColors.primary,
  task: chartColors.foreground,
  bug: chartColors.danger,
  feature_request: chartColors.success,
  directive: chartColors.warning,
};

const EMPTY: PlanKindSummaryEntry[] = [];

export interface KindDistributionCardProps {
  /** YYYY-MM-DD desde (inclusive). "" = sin filtro created_since. */
  desde: string;
  /** YYYY-MM-DD hasta (inclusive). "" = sin filtro created_until. */
  hasta: string;
}

/** Distribución de items por kind creados en el período. Donut grande
 *  centrado con el total en el centro; mini-tabla con hover-highlight.
 *  Alineado con `OngoingPlansListCard` — misma ventana temporal, mismo
 *  universo (todos los status, no sólo open). */
export function KindDistributionCard({
  desde, hasta,
}: KindDistributionCardProps) {
  const [hovered, setHovered] = useState<PlanKind | null>(null);

  const createdSince = useMemo(() => ymdToIsoSince(desde), [desde]);
  const createdUntil = useMemo(() => ymdToIsoUntil(hasta), [hasta]);

  const q = useQuery({
    queryKey: ["home-summary-by-kind", createdSince, createdUntil],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (createdSince) params.created_since = createdSince;
      if (createdUntil) params.created_until = createdUntil;
      return (
        await mcp.get<PlanKindSummaryResponse>(
          "/api/management/plans/summary_by_kind",
          { params },
        )
      ).data;
    },
    staleTime: 60_000,
  });

  const rawRows = q.data?.results ?? EMPTY;

  // Reordena según KIND_DISPLAY_ORDER; kinds fuera del catálogo van al
  // final en el orden que vinieron del BE.
  const rows = useMemo(() => {
    const byKind = new Map(rawRows.map((r) => [r.kind, r]));
    const ordered: PlanKindSummaryEntry[] = [];
    for (const k of KIND_DISPLAY_ORDER) {
      const row = byKind.get(k);
      if (row) ordered.push(row);
    }
    for (const r of rawRows) {
      if (!KIND_DISPLAY_ORDER.includes(r.kind)) ordered.push(r);
    }
    return ordered;
  }, [rawRows]);

  const slices = useMemo(
    () =>
      rows
        .filter((r) => r.total > 0)
        .map((r) => ({
          key: r.kind,
          label: PLAN_KIND_LABELS[r.kind] ?? r.kind,
          value: r.total,
          color: KIND_COLOR[r.kind] ?? chartColors.muted,
        })),
    [rows],
  );

  const totalItems = rows.reduce((s, r) => s + r.total, 0);
  const totalAwaiting = rows.reduce((s, r) => s + r.awaiting_human, 0);

  return (
    <Card shadow="sm" className="flex flex-col h-full min-h-0">
      <CardHeader className="flex flex-col items-start gap-1 flex-shrink-0 pb-2">
        <div className="flex items-center gap-2 w-full">
          <PieChartIcon size={16} className="text-default-500" />
          <h2 className="text-base font-semibold text-foreground">
            Distribución
          </h2>
          {totalAwaiting > 0 && (
            <Chip size="sm" variant="flat" color="warning" className="ml-auto">
              {totalAwaiting} pendientes
            </Chip>
          )}
        </div>
        <p className="text-xs text-default-500">
          Items abiertos cross-equipo por tipo.
        </p>
      </CardHeader>
      <CardBody className="pt-0 flex-1 min-h-0 overflow-hidden flex flex-col items-center justify-center gap-4">
        {q.isLoading && (
          <div className="flex items-center gap-2 text-default-500">
            <Spinner size="sm" />
            <span className="text-sm">Cargando resumen…</span>
          </div>
        )}
        {q.error && <ApiErrorMessage error={q.error} />}
        {!q.isLoading && !q.error && totalItems === 0 && (
          <p className="text-sm text-default-500">
            No hay trabajo abierto. Todo cerrado.
          </p>
        )}
        {totalItems > 0 && (
          <>
            <DonutWithCenter
              slices={slices}
              totalItems={totalItems}
              hovered={hovered}
            />
            <KindMiniTable
              rows={rows}
              hovered={hovered}
              onHover={setHovered}
            />
          </>
        )}
      </CardBody>
    </Card>
  );
}

interface KindMiniTableProps {
  rows: PlanKindSummaryEntry[];
  hovered: PlanKind | null;
  onHover: (k: PlanKind | null) => void;
}

/** Mini-tabla debajo del donut. 3 columnas: dot+label, count, awaiting.
 *  Hover sobre una fila resalta el slice del donut correspondiente y
 *  atenúa los otros. */
function KindMiniTable({ rows, hovered, onHover }: KindMiniTableProps) {
  return (
    <table
      className="w-full max-w-[280px] text-xs"
      role="table"
      aria-label="Detalle por tipo"
    >
      <tbody>
        {rows.map((r) => {
          const isDim = hovered != null && hovered !== r.kind;
          const label = PLAN_KIND_LABELS[r.kind] ?? r.kind;
          return (
            <tr
              key={r.kind}
              onMouseEnter={() => onHover(r.kind)}
              onMouseLeave={() => onHover(null)}
              className={
                "cursor-default transition-opacity " +
                (isDim ? "opacity-30" : "opacity-100")
              }
            >
              <td className="py-0.5">
                <span className="flex items-center gap-1.5">
                  <span
                    className="inline-block w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: KIND_COLOR[r.kind] }}
                    aria-hidden="true"
                  />
                  <span className="text-foreground truncate">{label}</span>
                </span>
              </td>
              <td className="py-0.5 pl-2 text-right tabular-nums font-medium text-foreground">
                {r.total}
              </td>
              <td className="py-0.5 pl-2 text-right tabular-nums text-warning text-[11px] w-12">
                {r.awaiting_human > 0 ? `(${r.awaiting_human}!)` : ""}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

interface DonutWithCenterProps {
  slices: {
    key: string;
    label: string;
    value: number;
    color?: string;
  }[];
  totalItems: number;
  hovered: PlanKind | null;
}

/** MiniDonut más grande con overlay central mostrando el total.
 *  Ancho responsive vía `container size` — usamos aspect-square y clamp
 *  para que el donut escale con el card sin romper el hueco central. */
function DonutWithCenter({
  slices, totalItems, hovered,
}: DonutWithCenterProps) {
  // Si hay hover activo, resaltamos ese slice y dimeamos el resto vía
  // opacity en el color HSL — MiniDonut acepta color por slice.
  const displaySlices = useMemo(() => {
    if (!hovered) return slices;
    return slices.map((s) =>
      s.key === hovered
        ? s
        : { ...s, color: chartColors.subtle },
    );
  }, [slices, hovered]);

  return (
    <div
      className="relative shrink-0"
      style={{ width: 220, height: 220 }}
    >
      <MiniDonut
        slices={displaySlices}
        size={220}
        ariaLabel="Distribución de items del período por kind"
      />
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <span className="text-4xl font-bold text-foreground tabular-nums">
          {totalItems}
        </span>
        <span className="text-[10px] uppercase tracking-wide text-default-500 mt-0.5">
          Items
        </span>
      </div>
    </div>
  );
}

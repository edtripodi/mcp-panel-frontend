import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Divider } from "@heroui/divider";
import {
  ModalBody, ModalFooter, ModalHeader,
} from "@heroui/modal";
import { Spinner } from "@heroui/spinner";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import { Ban, Check } from "lucide-react";
import { useState } from "react";
import { PLAN_STATUS_LABELS } from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { PlanLite, PlanStatus, SprintLite } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { CHART_TOOLTIP_CLASSES } from "../../../components/ChartTooltipCard";
import { MarkdownView } from "../../../components/MarkdownView";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import { statusChipProps } from "../../Plans/utils/planChipColors";
import {
  SprintCloseConfirmModal, type SprintCloseAction,
} from "./SprintCloseConfirmModal";
import { SprintDetailHeader } from "./SprintDetailHeader";
import {
  SprintDetailTabs, type SprintDetailTab,
} from "./SprintDetailTabs";
import { SprintEditSection } from "./SprintEditSection";
import { SprintEventsSection } from "./SprintEventsSection";

export interface SprintDetailProps {
  sprintId: number;
  onClose: () => void;
}

type ManageMode = "edit" | "events";

/** Composición agnóstica al contenedor (regla 18). Single-column con
 *  altura fija; ningún scroll en el wrapper del modal.
 *
 *  Patrón "cabecera compacta + un único bloque flexible":
 *  - Resumen: período inline + objetivo/motivo en <details> + Plans
 *    linkeados como único contenido scrolleable.
 *  - Gestión: segmented control Events/Editar/Cerrar; solo se muestra
 *    una sub-vista a la vez. */
export function SprintDetail({ sprintId, onClose }: SprintDetailProps) {
  const [tab, setTab] = useState<SprintDetailTab>("overview");
  const [manageMode, setManageMode] = useState<ManageMode>("edit");
  const [confirmAction, setConfirmAction] =
    useState<SprintCloseAction | null>(null);

  const {
    data: sprint, isLoading, error,
  } = useQuery({
    queryKey: ["getSprint", sprintId],
    queryFn: async () => (
      await mcp.get<SprintLite>(`/api/management/sprints/${sprintId}`)
    ).data,
    enabled: sprintId > 0,
  });

  return (
    <>
      <ModalHeader className="flex flex-col gap-2 flex-shrink-0">
        <SprintDetailHeader sprint={sprint} sprintId={sprintId} />
        <SprintDetailTabs value={tab} onChange={setTab} />
      </ModalHeader>
      <ModalBody className="flex-1 min-h-0 overflow-hidden p-4">
        {isLoading ? (
          <Spinner size="sm" label="Cargando sprint…" />
        ) : error ? (
          <ApiErrorMessage error={error} />
        ) : !sprint ? (
          <p className="text-default-500 text-sm">Sprint no encontrado.</p>
        ) : tab === "overview" ? (
          <OverviewTab sprint={sprint} sprintId={sprintId} />
        ) : (
          <ManageTab
            sprint={sprint}
            sprintId={sprintId}
            mode={manageMode}
            onChangeMode={setManageMode}
          />
        )}
      </ModalBody>
      <ModalFooter className="flex-shrink-0 py-2 flex flex-wrap justify-end gap-2">
        {sprint?.status === "active" && (
          <>
            <Button
              size="sm"
              color="danger"
              variant="flat"
              startContent={<Ban size={14} />}
              onPress={() => setConfirmAction("cancel")}
            >
              Cancelar sprint
            </Button>
            <Button
              size="sm"
              color="warning"
              variant="flat"
              startContent={<Check size={14} />}
              onPress={() => setConfirmAction("close")}
            >
              Cerrar sprint
            </Button>
          </>
        )}
        <Button size="sm" variant="light" onPress={onClose}>
          Cerrar
        </Button>
      </ModalFooter>

      {sprint && (
        <SprintCloseConfirmModal
          sprint={sprint}
          action={confirmAction}
          onClose={() => setConfirmAction(null)}
        />
      )}
    </>
  );
}

function OverviewTab({
  sprint, sprintId,
}: { sprint: SprintLite; sprintId: number }) {
  return (
    <div className="flex flex-col h-full min-h-0 gap-3">
      {/* Cabecera mínima: período inline */}
      <div className="flex-shrink-0 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-default-600">
        <span>
          <span className="text-default-400 mr-1">Inicio:</span>
          {formatDateTime(sprint.starts_at)}
        </span>
        <span className="text-default-300">·</span>
        <span>
          <span className="text-default-400 mr-1">Fin:</span>
          {formatDateTime(sprint.ends_at)}
        </span>
      </div>

      {/* Objetivo: abierto por default, scroll interno único */}
      <div className="flex flex-col flex-1 min-h-0">
        <p className="text-xs font-semibold text-default-500 uppercase mb-1 flex-shrink-0">
          Objetivo
        </p>
        <div className="flex-1 min-h-0 overflow-y-auto pr-1 border-l-2 border-default-200 pl-3">
          {sprint.goal_md ? (
            <MarkdownView source={sprint.goal_md} />
          ) : (
            <p className="text-sm text-default-400">
              Sin objetivo registrado.
            </p>
          )}
        </div>
      </div>

      {/* Motivo de cierre (solo si aplica) en collapsible compacto */}
      {sprint.closed_reason_md && (
        <details className="flex-shrink-0">
          <summary className="cursor-pointer text-xs text-default-500 select-none hover:text-foreground">
            Ver motivo de cierre / cancelación
          </summary>
          <div className="text-sm mt-2 border-l-2 border-warning-200 pl-3 max-h-32 overflow-y-auto">
            <MarkdownView source={sprint.closed_reason_md} />
          </div>
        </details>
      )}

      <Divider className="flex-shrink-0" />

      {/* Plans linkeados al pie — compacto, sin scroll propio */}
      <div className="flex-shrink-0">
        <LinkedPlansCompact sprintId={sprintId} />
      </div>
    </div>
  );
}

interface PlansListResponse {
  items?: PlanLite[];
  results?: PlanLite[];
}

/** Vista compacta de plans linkeados — chips one-line con tooltip de
 *  título. No scrollea: si hay más de `VISIBLE` plans, agrega un chip
 *  "+N más" con tooltip listando los ocultos. */
function LinkedPlansCompact({ sprintId }: { sprintId: number }) {
  const VISIBLE = 6;
  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarPlansForSprint", sprintId],
    queryFn: async () => {
      const raw = (await mcp.get<PlansListResponse | PlanLite[]>(
        "/api/management/plans",
        { params: { sprint_id: sprintId, limit: 200 } },
      )).data;
      if (Array.isArray(raw)) return raw;
      return raw.items ?? raw.results ?? [];
    },
    enabled: sprintId > 0,
    staleTime: 60_000,
  });

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-xs text-default-400">
        <Spinner size="sm" />
        <span>Cargando plans linkeados…</span>
      </div>
    );
  }
  if (error) return <ApiErrorMessage error={error} />;

  const plans: PlanLite[] = (data ?? []).filter(Boolean);
  if (plans.length === 0) {
    return (
      <p className="text-xs text-default-400">
        Sin plans linkeados a este sprint.
      </p>
    );
  }

  const visible = plans.slice(0, VISIBLE);
  const hidden = plans.slice(VISIBLE);

  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="text-xs font-semibold text-default-500 uppercase mr-1">
        Plans linkeados ({plans.length})
      </span>
      {visible.map((p) => (
        <Tooltip
          key={p.id}
          classNames={CHART_TOOLTIP_CLASSES}
          placement="top"
          content={
            <div className="text-xs max-w-xs">
              <p className="font-medium">{p.title}</p>
              <p className="text-default-400">
                {PLAN_STATUS_LABELS[p.status] ?? p.status} ·{" "}
                {p.scope_type}:{p.scope_id}
              </p>
            </div>
          }
        >
          <Chip size="sm" {...statusChipProps(p.status as PlanStatus)}>
            #{p.id}
          </Chip>
        </Tooltip>
      ))}
      {hidden.length > 0 && (
        <Tooltip
          classNames={CHART_TOOLTIP_CLASSES}
          placement="top"
          content={
            <div className="flex flex-col gap-0.5 max-w-xs py-1">
              {hidden.map((p) => (
                <span key={p.id} className="text-xs">
                  #{p.id} · {p.title}
                </span>
              ))}
            </div>
          }
        >
          <Chip size="sm" variant="flat" color="primary">
            +{hidden.length} más
          </Chip>
        </Tooltip>
      )}
    </div>
  );
}

function ManageTab({
  sprint, sprintId, mode, onChangeMode,
}: {
  sprint: SprintLite;
  sprintId: number;
  mode: ManageMode;
  onChangeMode: (m: ManageMode) => void;
}) {
  return (
    <div className="flex flex-col h-full min-h-0 gap-3">
      <ManageModeSwitcher mode={mode} onChange={onChangeMode} />

      <div className="flex-1 min-h-0 overflow-y-auto pr-1">
        {mode === "edit" && <SprintEditSection sprint={sprint} />}
        {mode === "events" && <SprintEventsSection sprintId={sprintId} />}
      </div>
    </div>
  );
}

const MANAGE_ITEMS: { value: ManageMode; label: string }[] = [
  { value: "edit", label: "Editar" },
  { value: "events", label: "Events" },
];

function ManageModeSwitcher({
  mode, onChange,
}: { mode: ManageMode; onChange: (m: ManageMode) => void }) {
  return (
    <div
      role="tablist"
      aria-label="Modo de gestión"
      className="flex flex-wrap gap-1 flex-shrink-0"
    >
      {MANAGE_ITEMS.map((it) => {
        const active = mode === it.value;
        return (
          <button
            key={it.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.value)}
            className={
              "px-3 py-1.5 text-xs rounded-md transition " + (
                active
                  ? "bg-primary text-white font-medium"
                  : "bg-default-100 text-default-600 hover:bg-default-200"
              )
            }
          >
            {it.label}
          </button>
        );
      })}
    </div>
  );
}

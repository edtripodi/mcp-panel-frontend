import { Chip } from "@heroui/chip";
import { Bot, Clock, KeyRound, ListOrdered, Server, User } from "lucide-react";
import type { LocalDev } from "../../../../api/types";
import { AUTO_FIXER_DEV_ID } from "../../../../api/constants";
import { DevName } from "../../../../components/DevName";
import { formatLeaseTtl } from "../../utils/formatLeaseTtl";
import type { ServiceRow } from "../ServiceRow";
import type { HoveredEntity } from "./types";

export interface LeaseGraphDetailPanelProps {
  sandbox: ServiceRow | null;
  hovered: HoveredEntity;
  devsById: Map<number, LocalDev>;
}

/** Columna 3: detalle enriquecido del sandbox hovereado. En Fase 2 lee
 *  todo desde `MountBulkRow` (data ya disponible en memoria). En Fase 3
 *  se agrega drill-down por worktree usando el `getMountState` prefetcheado. */
export function LeaseGraphDetailPanel(
  { sandbox, devsById }: LeaseGraphDetailPanelProps,
) {
  if (sandbox === null) {
    return (
      <div className="flex flex-col gap-1 rounded-md border border-dashed border-divider bg-content1 p-2 min-h-[320px] md:min-h-0 md:h-full">
        <div className="text-[11px] uppercase tracking-wide font-semibold text-default-500 px-1 pb-1 border-b border-divider flex-shrink-0">
          Detalle
        </div>
        <div className="flex-1 flex items-center justify-center text-xs text-default-400 italic text-center px-4">
          Hovereá un sandbox para ver holder, TTL y cola.
        </div>
      </div>
    );
  }

  const mount = sandbox.mount;
  const holderId = mount?.held_by_dev_id ?? null;
  const isAutofixer = holderId === AUTO_FIXER_DEV_ID;
  const ttl = formatLeaseTtl(mount?.expires_in_sec);
  const applied = mount?.applied_label ?? null;
  const queueLen = mount?.queue_length ?? 0;
  const worktreesCount = mount?.worktrees_count ?? 0;

  return (
    <div className="flex flex-col gap-3 rounded-md border border-divider bg-content1 p-3 min-h-[320px] md:min-h-0 md:h-full">
      <div className="flex items-center justify-between px-0 pb-1 border-b border-divider flex-shrink-0">
        <span className="text-[11px] uppercase tracking-wide font-semibold text-default-500 inline-flex items-center gap-1.5">
          <Server size={12} />
          Detalle
        </span>
        <code className="text-xs font-semibold text-foreground truncate max-w-[60%]">
          {sandbox.service.slug}
        </code>
      </div>

      <div className="flex flex-col gap-2 flex-1 min-h-0 overflow-y-auto">
        <span className="text-xs text-default-500">
          {sandbox.service.name || "Service sin nombre"}
        </span>

        <DetailRow
          icon={isAutofixer ? <Bot size={12} /> : <User size={12} />}
          label="Holder"
        >
          <div className="flex items-center gap-2">
            <DevName
              devId={holderId}
              devsById={devsById}
              placeholder="Holder desconocido"
              className="text-xs"
            />
            <Chip
              size="sm"
              variant="flat"
              color={isAutofixer ? "warning" : "primary"}
            >
              {isAutofixer ? "auto-fixer" : "dev"}
            </Chip>
          </div>
        </DetailRow>

        <DetailRow icon={<Clock size={12} />} label="TTL restante">
          <Chip size="sm" variant="flat" color="warning">
            {ttl}
          </Chip>
        </DetailRow>

        <DetailRow icon={<KeyRound size={12} />} label="Worktree aplicado">
          {applied != null
            ? (
              <code className="text-xs bg-warning-50 text-warning-700 rounded px-1.5 py-0.5">
                {applied}
              </code>
            )
            : (
              <span className="text-xs text-default-500 italic">
                Sin worktree aplicado
              </span>
            )}
        </DetailRow>

        <DetailRow icon={<Server size={12} />} label="Worktrees en disco">
          <Chip
            size="sm"
            variant="flat"
            color={worktreesCount > 0 ? "default" : "default"}
          >
            {worktreesCount === 0
              ? "Sin worktrees creados"
              : `${worktreesCount} worktree${worktreesCount === 1 ? "" : "s"}`}
          </Chip>
        </DetailRow>

        <DetailRow icon={<ListOrdered size={12} />} label="Cola de espera">
          <Chip
            size="sm"
            variant="flat"
            color={queueLen > 0 ? "danger" : "success"}
          >
            {queueLen === 0
              ? "Sin pedidos en cola"
              : `${queueLen} pedido${queueLen === 1 ? "" : "s"}`}
          </Chip>
        </DetailRow>
      </div>

      <p className="text-[11px] text-default-400 italic border-t border-divider pt-2 mt-auto">
        Clickeá el sandbox para abrir el detalle profundo con historial,
        cola completa y acciones.
      </p>
    </div>
  );
}

interface DetailRowProps {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}

function DetailRow({ icon, label, children }: DetailRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 min-h-[26px]">
      <span className="text-[11px] text-default-500 inline-flex items-center gap-1.5 flex-shrink-0">
        {icon}
        {label}
      </span>
      <div className="min-w-0 flex-shrink-0 flex items-center">
        {children}
      </div>
    </div>
  );
}

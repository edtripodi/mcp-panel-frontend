import { Button } from "@heroui/button";
import { GitBranchPlus, Hand, ScrollText } from "lucide-react";
import type { ReactNode } from "react";
import type { LocalDev } from "../../../../api/types";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import { useWorkspace } from "../../../../contexts/WorkspaceContext";
import { CompactServiceCard } from "../../../Sandbox/components/CompactServiceCard";
import type { ServiceRow } from "../../../Sandbox/components/ServiceRow";
import { canManageWorktree, canMount } from "../../../Sandbox/utils/mountCaps";

interface Props {
  rows: ServiceRow[];
  selectedSlug: string | null;
  devsById: Map<number, LocalDev>;
  /** Slug cuyo `MountState` se está resolviendo on-demand para abrir un modal
   *  (reclamar / worktree). Pone en loading sus dos botones de mount. */
  busySlug: string | null;
  onSelect: (slug: string) => void;
  onRequestMount: (slug: string) => void;
  onCreateWorktree: (slug: string) => void;
  onOpenLogs: (slug: string) => void;
}

/** Col 1 (1/3) del layout Sbx/BE. Reusa `CompactServiceCard` y le agrega un
 *  footer de acciones por fila (reclamar mount / nuevo worktree / logs),
 *  espejando el footer de las cards de `/sandbox`. El `role="listbox"` y el
 *  `aria-selected` los pone el `<button>` selector interno de cada card. */
export function SbxBeMinicardList({
  rows,
  selectedSlug,
  devsById,
  busySlug,
  onSelect,
  onRequestMount,
  onCreateWorktree,
  onOpenLogs,
}: Props) {
  const { has } = useWorkspace();

  if (rows.length === 0) {
    return (
      <p className="text-sm text-default-500 p-4">
        No hay services que coincidan con los filtros.
      </p>
    );
  }
  return (
    <ul
      role="listbox"
      aria-label="Sandbox de cada backend"
      className="flex flex-col divide-y divide-divider"
    >
      {rows.map((row) => {
        const slug = row.service.slug;
        const isInitialized = row.mount?.initialized ?? false;
        const mountAllowed = canMount(has, slug);
        const worktreeAllowed = canManageWorktree(has, slug);
        const isBusy = busySlug === slug;
        return (
          <li key={slug}>
            <CompactServiceCard
              row={row}
              isSelected={slug === selectedSlug}
              devsById={devsById}
              onClick={() => onSelect(slug)}
              actions={
                <>
                  <IconAction
                    label="Reclamar sandbox"
                    hint={
                      !mountAllowed
                        ? "Requiere capability mount_sandbox"
                        : !isInitialized
                          ? "Sandbox no inicializado"
                          : "Abre opciones avanzadas (preempt, prioridad, plan)"
                    }
                    icon={<Hand size={13} />}
                    isDisabled={!mountAllowed || !isInitialized}
                    isLoading={isBusy}
                    onPress={() => onRequestMount(slug)}
                  />
                  <IconAction
                    label="Nuevo worktree"
                    hint={
                      !worktreeAllowed
                        ? "Requiere capability manage_worktree"
                        : !isInitialized
                          ? "Sandbox no inicializado"
                          : undefined
                    }
                    icon={<GitBranchPlus size={13} />}
                    isDisabled={!worktreeAllowed || !isInitialized}
                    isLoading={isBusy}
                    onPress={() => onCreateWorktree(slug)}
                  />
                  <IconAction
                    label="Ver logs del sandbox"
                    icon={<ScrollText size={13} />}
                    onPress={() => onOpenLogs(slug)}
                  />
                </>
              }
            />
          </li>
        );
      })}
    </ul>
  );
}

interface IconActionProps {
  label: string;
  hint?: string;
  icon: ReactNode;
  onPress: () => void;
  isDisabled?: boolean;
  isLoading?: boolean;
}

/** Icon-button + AppTooltip. El `<span>` intermedio es imprescindible: HeroUI
 *  con `isDisabled` aplica `pointer-events: none` y corta el hover del tooltip
 *  (mismo patrón que `SandboxActionStrip`). */
function IconAction({
  label, hint, icon, onPress, isDisabled, isLoading,
}: IconActionProps) {
  const button = (
    <span className="inline-flex">
      <Button
        size="sm"
        isIconOnly
        variant="light"
        aria-label={label}
        isDisabled={isDisabled}
        isLoading={isLoading}
        onPress={onPress}
      >
        {icon}
      </Button>
    </span>
  );
  return hint != null ? (
    <AppTooltip variant="dense" title={label} footer={hint}>
      {button}
    </AppTooltip>
  ) : (
    <AppTooltip variant="action" title={label}>
      {button}
    </AppTooltip>
  );
}

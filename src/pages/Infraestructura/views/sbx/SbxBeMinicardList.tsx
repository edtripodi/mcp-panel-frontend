import { Button } from "@heroui/button";
import { GitBranchPlus, Hand, ScrollText, Terminal } from "lucide-react";
import type { ReactNode } from "react";
import type { BeProdStatusItem, LocalDev } from "../../../../api/types";
import { AppTooltip } from "../../../../components/ChartTooltipCard";
import { useWorkspace } from "../../../../contexts/WorkspaceContext";
import { CompactServiceCard } from "../../../Sandbox/components/CompactServiceCard";
import type { ServiceRow } from "../../../Sandbox/components/ServiceRow";
import { canManageWorktree, canMount } from "../../../Sandbox/utils/mountCaps";
import { computeTint } from "../be-unified/utils/prodStatusTint";

interface Props {
  rows: ServiceRow[];
  selectedSlug: string | null;
  devsById: Map<number, LocalDev>;
  /** Slug cuyo `MountState` se está resolviendo on-demand para abrir un modal
   *  (reclamar / worktree). Pone en loading sus dos botones de mount. */
  busySlug: string | null;
  /** Status prod indexado por slug. Alimenta el chip icon-only "Operativa" de
   *  cada minicard (color = `computeTint`, danger > warning > success >
   *  default). Puede llegar vacío mientras el hook resuelve. */
  prodStatusBySlug: Map<string, BeProdStatusItem>;
  onSelect: (slug: string) => void;
  onRequestMount: (slug: string) => void;
  onCreateWorktree: (slug: string) => void;
  onOpenLogs: (slug: string) => void;
  onOpenOpsMenu: (item: BeProdStatusItem) => void;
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
  prodStatusBySlug,
  onSelect,
  onRequestMount,
  onCreateWorktree,
  onOpenLogs,
  onOpenOpsMenu,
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
        const opsItem = prodStatusBySlug.get(slug) ?? null;
        const opsTint = opsItem ? computeTint(opsItem) : null;
        // Tint del `computeTint` → color del botón. `null` cae a default para
        // que la card sin status (o sin drift) no llame la atención.
        const opsColor: "default" | "danger" | "warning" | "success" =
          opsTint ?? "default";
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
                    label="Operativa"
                    hint={
                      opsItem
                        ? undefined
                        : "Cargando estado prod…"
                    }
                    icon={<Terminal size={13} />}
                    color={opsColor}
                    isDisabled={!opsItem}
                    onPress={() => opsItem && onOpenOpsMenu(opsItem)}
                  />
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
  /** Color del botón. Default omite el prop → variant `light` neutro. Los
   *  demás valores usan variant `flat` para que el color se lea (el `light`
   *  de HeroUI es casi transparente y no tinta el fondo). */
  color?: "default" | "danger" | "warning" | "success";
}

/** Icon-button + AppTooltip. El `<span>` intermedio es imprescindible: HeroUI
 *  con `isDisabled` aplica `pointer-events: none` y corta el hover del tooltip
 *  (mismo patrón que `SandboxActionStrip`). */
function IconAction({
  label, hint, icon, onPress, isDisabled, isLoading, color,
}: IconActionProps) {
  const colored = color && color !== "default";
  const button = (
    <span className="inline-flex">
      <Button
        size="sm"
        isIconOnly
        variant={colored ? "flat" : "light"}
        color={color}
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

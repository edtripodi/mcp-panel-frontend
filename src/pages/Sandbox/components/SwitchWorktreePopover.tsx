import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Popover, PopoverContent, PopoverTrigger } from "@heroui/popover";
import { Spinner } from "@heroui/spinner";
import { GitBranch } from "lucide-react";
import { useState } from "react";
import {
  CANONICAL_WORKTREE_LABEL,
  normalizeMountWorktrees,
  type MountState, type MountWorktreeItem,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { useSwitchWorktree } from "../hooks/useSwitchWorktree";
import { canMount, canPreempt } from "../utils/mountCaps";

export interface SwitchWorktreePopoverProps {
  serviceSlug: string;
  /** Mount pre-fetcheado por el padre (detail panel). Cuando es null, el
   *  popover fetchea internamente al abrirse — usa la MISMA queryKey
   *  `["getMountState", slug]` así comparte cache con el padre y con
   *  `ServiceDetailTabs`; nunca duplica requests. */
  mount: MountState | null;
  /** Handler para abrir el `RequestMountModal` completo. Se dispara desde el
   *  link "Opciones avanzadas" del footer del popover — cierra el popover
   *  antes de invocarlo. Se le pasa el mount ya resuelto para que el modal
   *  no vuelva a fetchear. */
  onOpenAdvanced: (mount: MountState) => void;
}

/** Icon-button + popover para cambiar el worktree aplicado del sandbox sin
 *  abrir el modal completo. Fast-path para el caso común: "estoy en canonical
 *  y quiero pasar a `fix-1234`" o viceversa.
 *
 *  Comportamiento por opción:
 *   - Target == canonical y tengo el lease → `POST /mount/release` (libera y
 *     el sandbox vuelve solo a canonical).
 *   - Cualquier otro caso → `POST /mount { label, priority: med, preempt }`.
 *     `preempt` = true sólo si el lease está en manos de otro dev Y tengo
 *     `override_mount`; si no, la opción queda deshabilitada con tooltip
 *     explicativo.
 *
 *  Para preempt con prioridad custom, source_plan_id, o labels que aún no
 *  existen como worktree, hay un link a "Opciones avanzadas" que abre
 *  `RequestMountModal`. La regla del flip vive en `useSwitchWorktree` —
 *  compartida con el botón "Llevar a Sandbox" de la matriz BE. */
export function SwitchWorktreePopover({
  serviceSlug, mount, onOpenAdvanced,
}: SwitchWorktreePopoverProps) {
  const [open, setOpen] = useState(false);
  const { has } = useWorkspace();

  const canMountCap = canMount(has, serviceSlug);
  const canPreemptCap = canPreempt(has, serviceSlug);

  // Fetch lazy: el hook sólo pide el mount cuando el popover está abierto Y el
  // padre no nos pasó uno. Cuando el padre sí lo pasa (detail panel), comparte
  // la query key `["getMountState", slug]` — nunca duplica requests.
  const {
    mutation, mount: effectiveMount, appliedLabel, isFree, isHeldByMe,
    requiresPreempt,
  } = useSwitchWorktree(serviceSlug, mount, { enabled: open });

  const items = effectiveMount ? buildWorktreeItems(effectiveMount) : [];

  const triggerDisabled = !canMountCap;

  return (
    <Popover placement="bottom-start" isOpen={open} onOpenChange={setOpen}>
      {/* Tooltip: cuando el trigger está disabled, usamos variant="dense"
           para separar el título de la razón del disable con divider (mismo
           patrón que SandboxActionStrip.IconAction). Cuando está enabled,
           variant="action" compacto con sólo el título. El <span>
           imprescindible: HeroUI Button con isDisabled aplica
           pointer-events:none y el Tooltip queda mudo sin él. */}
      {triggerDisabled ? (
        <AppTooltip
          variant="dense"
          title="Cambiar branch aplicada"
          footer="Requiere capability mount_sandbox sobre este service"
        >
          <span className="inline-flex">
            <PopoverTrigger>
              <Button
                size="sm"
                isIconOnly
                variant="flat"
                color="primary"
                aria-label="Cambiar branch aplicada"
                isDisabled
              >
                <GitBranch size={14} />
              </Button>
            </PopoverTrigger>
          </span>
        </AppTooltip>
      ) : (
        <AppTooltip variant="action" title="Cambiar branch aplicada">
          <span className="inline-flex">
            <PopoverTrigger>
              <Button
                size="sm"
                isIconOnly
                variant="flat"
                color="primary"
                aria-label="Cambiar branch aplicada"
              >
                <GitBranch size={14} />
              </Button>
            </PopoverTrigger>
          </span>
        </AppTooltip>
      )}
      <PopoverContent className="p-0">
        <div className="w-[340px] max-h-[440px] overflow-y-auto p-3 space-y-2">
          <div className="pb-2 border-b border-divider">
            <p className="text-xs uppercase text-default-500 font-semibold tracking-wide">
              Cambiar branch aplicada
            </p>
            <p className="text-[11px] text-default-500 mt-0.5">
              Actual: <code>{appliedLabel}</code>
              {effectiveMount != null && (
                <>
                  {" · "}
                  {isFree
                    ? <span className="text-default-400">lease libre</span>
                    : isHeldByMe
                      ? <span className="text-success-700">lease mío</span>
                      : <span className="text-warning-700">lease ajeno</span>}
                </>
              )}
            </p>
          </div>

          {mutation.error != null && (
            <ApiErrorMessage error={mutation.error} />
          )}

          {effectiveMount == null ? (
            <div className="flex items-center justify-center py-6">
              <Spinner size="sm" label="Cargando worktrees…" />
            </div>
          ) : (
            <>
              <ul className="space-y-1">
                {items.map((wt) => (
                  <WorktreeOption
                    key={wt.label}
                    wt={wt}
                    appliedLabel={appliedLabel}
                    requiresPreempt={requiresPreempt}
                    canPreemptCap={canPreemptCap}
                    isHeldByMe={isHeldByMe}
                    isPending={mutation.isPending}
                    onSelect={(label) =>
                      mutation.mutate(label, {
                        onSuccess: () => setOpen(false),
                      })
                    }
                  />
                ))}
              </ul>

              <div className="pt-2 border-t border-divider">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenAdvanced(effectiveMount);
                  }}
                  className="text-[11px] text-primary hover:underline"
                >
                  Opciones avanzadas (preempt, prioridad, plan asociado)…
                </button>
              </div>
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface WorktreeOptionProps {
  wt: MountWorktreeItem;
  appliedLabel: string;
  requiresPreempt: boolean;
  canPreemptCap: boolean;
  isHeldByMe: boolean;
  isPending: boolean;
  onSelect: (label: string) => void;
}

function WorktreeOption({
  wt, appliedLabel, requiresPreempt, canPreemptCap, isHeldByMe, isPending,
  onSelect,
}: WorktreeOptionProps) {
  const isCurrent = wt.label === appliedLabel;
  const isCanonical = wt.label === CANONICAL_WORKTREE_LABEL;
  // Salir a canonical con lease propio se resuelve con /mount/release, no
  // requiere preempt aunque el "holderId" siga siendo mío hasta la respuesta.
  const skipPreemptForRelease = isCanonical && isHeldByMe;
  const blockedByPreempt = requiresPreempt && !canPreemptCap
    && !skipPreemptForRelease;
  const disabled = isCurrent || isPending || blockedByPreempt;
  const reason = isCurrent
    ? "Ya está aplicado"
    : blockedByPreempt
      ? "Otro dev tiene el lease — requiere override_mount para preemptar"
      : null;

  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(wt.label)}
        disabled={disabled}
        className={
          "w-full text-left px-2 py-1.5 rounded transition "
          + "flex items-start gap-2 text-xs "
          + (isCurrent
            ? "bg-default-100 text-default-700 cursor-default"
            : disabled
              ? "opacity-50 cursor-not-allowed"
              : "hover:bg-default-100 cursor-pointer")
        }
      >
        <GitBranch
          size={12}
          className="text-default-400 flex-shrink-0 mt-0.5"
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <code className="truncate text-foreground">{wt.label}</code>
            {isCanonical && !isCurrent && (
              <Chip size="sm" variant="flat" color="default">canonical</Chip>
            )}
            {isCurrent && (
              <Chip size="sm" variant="flat" color="success">actual</Chip>
            )}
            {wt.git?.dirty && (
              <Chip size="sm" variant="flat" color="warning">dirty</Chip>
            )}
            {requiresPreempt && !isCurrent && !skipPreemptForRelease
              && canPreemptCap && (
              <Chip size="sm" variant="flat" color="danger">preempt</Chip>
            )}
          </div>
          {wt.git?.ref && wt.git.ref !== wt.label && (
            <p className="text-[10px] text-default-500 mt-0.5 truncate">
              ref <code>{wt.git.ref}</code>
              {wt.git.head_short && <> · <code>{wt.git.head_short}</code></>}
            </p>
          )}
          {reason && (
            <p className="text-[10px] text-default-500 mt-0.5 italic">
              {reason}
            </p>
          )}
        </div>
      </button>
    </li>
  );
}

/** Devuelve la lista de worktrees ordenada con canonical primero + sintetiza
 *  `canonical` si el backend no lo emitió (algunos sandboxes viejos no lo
 *  incluyen en `worktrees[]` pero sigue siendo un target válido para el flip). */
function buildWorktreeItems(mount: MountState): MountWorktreeItem[] {
  const raw = normalizeMountWorktrees(mount);
  const hasCanonical = raw.some((wt) => wt.label === CANONICAL_WORKTREE_LABEL);
  const items = hasCanonical
    ? raw
    : [{ label: CANONICAL_WORKTREE_LABEL, git: null } as MountWorktreeItem, ...raw];
  return items.slice().sort((a, b) => {
    if (a.label === CANONICAL_WORKTREE_LABEL) return -1;
    if (b.label === CANONICAL_WORKTREE_LABEL) return 1;
    return a.label.localeCompare(b.label);
  });
}

import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Popover, PopoverContent, PopoverTrigger } from "@heroui/popover";
import { Spinner } from "@heroui/spinner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GitBranch } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import {
  CANONICAL_WORKTREE_LABEL, MOUNT_PRIORITY_VALUES,
  normalizeMountWorktrees,
  type MountState, type MountWorktreeItem,
  type ReleaseMountResponse, type RequestMountBody, type RequestMountResponse,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import {
  clearLeaseToken, getLeaseToken, setLeaseToken,
} from "../utils/leaseTokenStorage";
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

type SwitchResult =
  | { kind: "released"; data: ReleaseMountResponse }
  | { kind: "mounted"; data: RequestMountResponse };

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
 *  `RequestMountModal`. */
export function SwitchWorktreePopover({
  serviceSlug, mount, onOpenAdvanced,
}: SwitchWorktreePopoverProps) {
  const [open, setOpen] = useState(false);
  const { has, workspace } = useWorkspace();
  const qc = useQueryClient();

  const canMountCap = canMount(has, serviceSlug);
  const canPreemptCap = canPreempt(has, serviceSlug);

  // Fetch lazy: sólo se dispara cuando el popover se abre Y el padre no nos
  // pasó mount. Cuando el padre sí lo pasa (detail panel), este useQuery
  // hidrata la cache con el prop de entrada — así los mutations onSuccess
  // (invalidateQueries) siguen refrescando ambos consumidores.
  const mountQuery = useQuery({
    queryKey: ["getMountState", serviceSlug],
    queryFn: async () => (
      await mcp.get<MountState>(
        `/api/management/services/${serviceSlug}/mount`,
      )
    ).data,
    enabled: open && mount == null,
    staleTime: 5 * 60 * 1000,
    refetchOnMount: false,
  });
  const effectiveMount = mount ?? mountQuery.data ?? null;

  const appliedLabel = effectiveMount?.applied_label ?? CANONICAL_WORKTREE_LABEL;
  const holderId = effectiveMount?.lease?.held_by_dev_id
    ?? effectiveMount?.held_by_dev_id
    ?? null;
  const isFree = holderId == null;
  const isHeldByMe = holderId === workspace.me.id;
  const requiresPreempt = !isFree && !isHeldByMe;

  const items = effectiveMount ? buildWorktreeItems(effectiveMount) : [];

  const mutation = useMutation<SwitchResult, unknown, string>({
    mutationFn: async (targetLabel) => {
      if (targetLabel === CANONICAL_WORKTREE_LABEL && isHeldByMe) {
        const token = getLeaseToken(serviceSlug);
        if (!token) {
          throw new Error(
            "No hay lease_token guardado en la sesión — no puedo liberar el "
            + "lease. Usá 'Opciones avanzadas' para reclamar canonical de nuevo.",
          );
        }
        const res = await mcp.post<ReleaseMountResponse>(
          `/api/management/services/${serviceSlug}/mount/release`,
          { lease_token: token },
        );
        return { kind: "released", data: res.data };
      }
      const body: RequestMountBody = {
        label: targetLabel,
        priority: MOUNT_PRIORITY_VALUES.med,
        preempt: requiresPreempt,
        source_plan_id: null,
      };
      const res = await mcp.post<RequestMountResponse>(
        `/api/management/services/${serviceSlug}/mount`,
        body,
      );
      return { kind: "mounted", data: res.data };
    },
    onSuccess: (result) => {
      if (result.kind === "mounted" && result.data.state === "granted") {
        setLeaseToken(serviceSlug, result.data.lease_token);
      }
      if (result.kind === "released") {
        clearLeaseToken(serviceSlug);
      }
      qc.invalidateQueries({ queryKey: ["getMountState", serviceSlug] });
      qc.invalidateQueries({ queryKey: ["getMountsBulk"] });
      qc.invalidateQueries({ queryKey: ["mountLeaseToken", serviceSlug] });
      setOpen(false);
    },
  });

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
          {mountQuery.error != null && effectiveMount == null && (
            <ApiErrorMessage error={mountQuery.error} />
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
                    onSelect={(label) => mutation.mutate(label)}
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

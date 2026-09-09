import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import {
  ChevronDown,
  ChevronRight,
  Clock,
  Container,
  GitBranch,
  Lock,
  Rocket,
  Star,
} from "lucide-react";
import type { LocalDev } from "../../../../../api/types";
import { AppTooltip } from "../../../../../components/ChartTooltipCard";
import { resolveDevLabel } from "../../../../../components/DevName";
import type { MatrixGroup } from "../../../types/beCommitMatrix";
import { ShaCode } from "../../../components/ShaCode";
import { LeaseOpsActions } from "../layers/LeaseOpsActions";
import { MountBranchButton } from "./MountBranchButton";

export interface MatrixGroupHeaderRowProps {
  group: MatrixGroup;
  serviceSlug: string;
  devsById: Map<number, LocalDev>;
  canManageGrants: boolean;
  /** Colapsar esconde las filas del grupo, no el header: la rama sigue
   *  visible en la lista, que es lo que la hace navegable. */
  isCollapsed: boolean;
  onToggleCollapsed: () => void;
  onOpsCompleted?: () => void;
}

/** Encabezado de una rama de la matriz (o el título de un tail group), a todo
 *  el ancho de las 3 columnas.
 *
 *  **Es la lista de ramas del panel.** Con el accordion exclusivo, los headers
 *  cerrados quedan apilados arriba y abajo del abierto: eso *ya* es una lista
 *  ordenada de ramas (canonical → la del lease → resto por `head_at`). Lo que
 *  faltaba era que se diferenciaran entre sí — todas se veían igual y el user
 *  no distinguía cuál corría. Por eso el header lleva ahora:
 *
 *  - un **riel izquierdo** de 4px cuyo color responde UNA pregunta: ¿esta rama
 *    corre en el sandbox? (`secondary` sí / `default` no). Es lo que el panel
 *    viene a contestar, así que no compite con nada. Desde que el chip
 *    `Corriendo en Sandbox` se mudó a la fila (`GitCell`), el riel + el nombre
 *    en `secondary-700` + el ícono son la señal de rama aplicada de acá.
 *  - el **lease** como pastilla propia a la derecha (`warning` + holder), que
 *    es un eje distinto: quién tiene tomado el sandbox. Antes lease y
 *    "corriendo" peleaban por el mismo color de fondo y ganaba uno solo.
 *  - la acción de **cambiar de rama** (`MountBranchButton`), que era el otro
 *    pedido: cambiar entre ramas pidiendo el lease.
 *
 *  **Sin el chip `canonical` redundante**: cuando el worktree se llama
 *  literalmente `canonical`, el nombre ya lo dice — el chip era la tercera
 *  copia de la misma palabra en la misma pantalla (el chip del strip del
 *  banner era la segunda, y murió con el strip). Sólo queda una estrella para
 *  el caso en que el canonical del service tenga otro label.
 *
 *  Tampoco usa `RowStatusBadge`: ocupa el ancho completo, no hay un borde del
 *  cual colgar el overhang de 8px. */
export function MatrixGroupHeaderRow({
  group,
  serviceSlug,
  devsById,
  canManageGrants,
  isCollapsed,
  onToggleCollapsed,
  onOpsCompleted,
}: MatrixGroupHeaderRowProps) {
  const isWorktree = group.kind === "worktree";
  // El riel responde una sola pregunta — ¿corre en el sandbox? — para que el
  // ojo la conteste sin leer. El lease se señaliza aparte.
  const tone = !isWorktree
    ? "border-l-default-300 bg-default-100/60"
    : group.isApplied
      ? "border-l-secondary bg-secondary-50/50"
      : "border-l-default-200 bg-default-50/40";

  return (
    <div
      className={`px-2 py-1.5 border-t border-divider border-l-4 ${tone} ${
        isCollapsed ? "" : "shadow-sm"
      }`}
    >
      <div className="flex items-start gap-1.5 min-w-0">
        <CollapseToggle
          isCollapsed={isCollapsed}
          count={group.rows.length}
          label={group.label}
          onToggle={onToggleCollapsed}
        />
        <div className="flex-1 min-w-0">
          {isWorktree ? (
            <WorktreeGroupHeader
              group={group}
              serviceSlug={serviceSlug}
              devsById={devsById}
              canManageGrants={canManageGrants}
              isCollapsed={isCollapsed}
              onToggleCollapsed={onToggleCollapsed}
              onOpsCompleted={onOpsCompleted}
            />
          ) : (
            <TailGroupHeader group={group} />
          )}
        </div>
      </div>
    </div>
  );
}

function CollapseToggle({
  isCollapsed,
  count,
  label,
  onToggle,
}: {
  isCollapsed: boolean;
  count: number;
  label: string;
  onToggle: () => void;
}) {
  return (
    <AppTooltip
      variant="action"
      title={
        isCollapsed
          ? `Mostrar los ${count} commits de ${label}`
          : `Ocultar los ${count} commits de ${label}`
      }
      placement="top"
    >
      <span className="inline-flex flex-shrink-0">
        <Button
          size="sm"
          isIconOnly
          variant="light"
          className="min-w-6 w-6 h-6"
          aria-label={isCollapsed ? `Expandir ${label}` : `Colapsar ${label}`}
          aria-expanded={!isCollapsed}
          onPress={onToggle}
        >
          {isCollapsed ? (
            <ChevronRight size={13} />
          ) : (
            <ChevronDown size={13} />
          )}
        </Button>
      </span>
    </AppTooltip>
  );
}

function WorktreeGroupHeader({
  group,
  serviceSlug,
  devsById,
  canManageGrants,
  onOpsCompleted,
}: MatrixGroupHeaderRowProps) {
  // `branch` sólo cuando aporta algo: si coincide con el label (o es el SHA
  // del HEAD en un worktree detached) repetirlo es ruido.
  const showBranch =
    group.branch != null &&
    group.branch !== group.label &&
    !(group.headShort && group.branch === group.headShort);

  return (
    <div className="flex items-center gap-2 flex-wrap min-w-0">
      <GitBranch
        size={13}
        className={
          group.isApplied
            ? "text-secondary flex-shrink-0"
            : "text-default-400 flex-shrink-0"
        }
        aria-hidden="true"
      />
      <code
        className={`text-sm font-mono truncate ${
          group.isApplied
            ? "font-semibold text-secondary-700"
            : "font-medium text-foreground"
        }`}
      >
        {group.label}
      </code>
      {/* Estrella en vez de chip `canonical`: cuando el worktree se llama
          `canonical` el nombre ya lo dijo. Sólo marca el caso en que el
          canonical del service tiene otro label. */}
      {group.isCanonical && group.label !== "canonical" && (
        <AppTooltip
          variant="action"
          title="Rama canónica del service"
          placement="top"
        >
          <Star
            size={12}
            className="text-primary flex-shrink-0 cursor-help"
            aria-label="canonical"
          />
        </AppTooltip>
      )}
      {showBranch && (
        <code className="text-[11px] font-mono text-default-500 truncate">
          {group.branch}
        </code>
      )}
      {/* El chip `Corriendo en Sandbox` se fue a la FILA del commit que corre
          (`GitCell`, pedido del user 2026-08-02): acá decía qué rama está
          aplicada, pero no cuál de sus N commits — y esa es la pregunta.
          La rama aplicada sigue señalada por tres canales de este header: el
          riel izquierdo `border-l-secondary`, el nombre en `secondary-700` y
          el ícono `GitBranch` en `text-secondary`. */}
      {group.dirty && (
        <AppTooltip
          variant="action"
          title="El worktree tiene cambios sin commitear en el host"
          placement="top"
        >
          <Chip size="sm" color="warning" variant="flat" className="cursor-help">
            dirty
          </Chip>
        </AppTooltip>
      )}
      {group.headShort && (
        <span className="inline-flex items-center gap-1 text-[11px] text-default-500">
          <span>HEAD</span>
          <ShaCode
            sha={group.headSha ?? group.headShort}
            size="xs"
            emphasis={group.isApplied ? "sbx" : "none"}
          />
        </span>
      )}
      {(group.ahead != null || group.behind != null) && (
        <AppTooltip
          variant="action"
          title="Ahead/behind contra el upstream de la rama"
          placement="top"
        >
          <span className="text-[11px] font-mono text-default-500 cursor-help">
            ↑{group.ahead ?? "?"} ↓{group.behind ?? "?"}
          </span>
        </AppTooltip>
      )}
      <span className="text-[11px] text-default-400">
        {group.rows.length === 0
          ? group.isLoadingCommits
            ? "enriquecimiento git en camino…"
            : "sin commits propios"
          : `${group.rows.length} commit${group.rows.length === 1 ? "" : "s"}`}
      </span>

      <span className="ml-auto inline-flex items-center gap-1.5 flex-shrink-0">
        {group.lease && (
          <LeaseInline
            lease={group.lease}
            devsById={devsById}
            serviceSlug={serviceSlug}
            canManageGrants={canManageGrants}
            onOpsCompleted={onOpsCompleted}
          />
        )}
        {/* La acción de cambiar de rama, pedida por el user. Va al final de la
            línea: es la única acción del header y el resto es estado.
            El worktree canónico no la lleva: "probar canonical" es lo que hace
            el sandbox por default cuando nadie tomó otra rama, así que ofrecer
            la acción explícita ahí confunde en vez de aclarar (pedido del
            user). Otras acciones sobre canonical (release del lease, etc.)
            siguen colgando de `LeaseOpsActions`. */}
        {!group.isCanonical && (
          <MountBranchButton
            serviceSlug={serviceSlug}
            label={group.label}
            branch={group.branch}
            isApplied={group.isApplied}
            onMounted={onOpsCompleted}
          />
        )}
      </span>
    </div>
  );
}

function LeaseInline({
  lease,
  devsById,
  serviceSlug,
  canManageGrants,
  onOpsCompleted,
}: {
  lease: NonNullable<MatrixGroup["lease"]>;
  devsById: Map<number, LocalDev>;
  serviceSlug: string;
  canManageGrants: boolean;
  onOpsCompleted?: () => void;
}) {
  const { label, isBot } = resolveDevLabel({
    devId: lease.heldByDevId,
    devsById,
    placeholder: lease.heldByKind,
  });
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-warning-200 bg-warning-50 px-1.5 py-0.5">
      <Lock size={11} className="text-warning-700" aria-hidden="true" />
      <span className="text-[10px] font-semibold text-warning-700 uppercase tracking-wide">
        Lease
      </span>
      <span className="text-[11px] text-warning-800 truncate max-w-[10rem]">
        {lease.expired ? "vencido" : isBot ? `🤖 ${label}` : label}
      </span>
      {!lease.expired && lease.expiresInSec != null && (
        <AppTooltip
          variant="action"
          title={`Vence en ${formatTtl(lease.expiresInSec)}`}
          placement="top"
        >
          <span className="inline-flex items-center gap-0.5 text-[11px] text-warning-700 cursor-help">
            <Clock size={10} aria-hidden="true" />
            {formatTtl(lease.expiresInSec)}
          </span>
        </AppTooltip>
      )}
      <LeaseOpsActions
        lease={lease}
        serviceSlug={serviceSlug}
        canManageGrants={canManageGrants}
        onOpsCompleted={onOpsCompleted}
      />
    </span>
  );
}

function TailGroupHeader({ group }: { group: MatrixGroup }) {
  const Icon = group.kind === "orphan-images" ? Container : Rocket;
  return (
    <div className="flex items-center gap-2 flex-wrap min-w-0">
      <Icon
        size={13}
        className="text-default-500 flex-shrink-0"
        aria-hidden="true"
      />
      <span className="text-xs font-semibold text-default-700">
        {group.label} ({group.rows.length})
      </span>
      <span className="text-[11px] text-default-500">
        {group.kind === "orphan-images"
          ? "el commit cayó fuera del log del worktree, o el worktree ya no existe — la imagen sigue siendo deployable"
          : "la version corriendo no matchea ninguna imagen del historial (deploy externo o build expirado)"}
      </span>
    </div>
  );
}

function formatTtl(sec: number): string {
  if (sec <= 0) return "vencido";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  const rem = min % 60;
  return rem === 0 ? `${hr}h` : `${hr}h ${rem}m`;
}

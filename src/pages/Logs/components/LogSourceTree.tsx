import { Chip } from "@heroui/chip";
import { Skeleton } from "@heroui/skeleton";
import {
  Check, ChevronDown, ChevronRight, CircleHelp, Globe, Minus, Server,
} from "lucide-react";
import { useMemo, useState } from "react";
import type {
  LogEnv, LogSource, ResponseFuentesLogs,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import type { SourceSelection } from "../types/filters";
import {
  buildSourceIndex,
  envState,
  isComponentSelected,
  kindState,
  slugState,
  staleLabel,
  toggleComponent,
  toggleEnv,
  toggleSlug,
  type NodeState,
  type SourceEnvNode,
  type SourceKindNode,
  type SourceSlugNode,
} from "../utils/sourceSelection";

export interface LogSourceTreeProps {
  data: ResponseFuentesLogs | undefined;
  isLoading: boolean;
  error: unknown;
  /** Entornos a mostrar, en orden. Lo fija el filtro `env` de la página. */
  envs: readonly LogEnv[];
  /** Selección del terminal ENFOCADO: es la que se edita. */
  selection: SourceSelection;
  /** Selección de cada terminal, para marcar en qué otros está activa una
   *  fuente. Ausente (o con uno solo) ⇒ no se dibujan badges. */
  paneSelections?: readonly SourceSelection[];
  onChange: (next: string[]) => void;
}

interface TreeUiState {
  /** Entornos plegados. Por defecto todos abiertos. */
  collapsedEnvs: string[];
  /** Slugs desplegados a nivel componente. Por defecto todos plegados. */
  expandedSlugs: string[];
}

const ENV_LABEL: Record<LogEnv, string> = {
  sandbox: "Sandbox",
  prod: "Producción",
};

const KIND_LABEL: Record<string, string> = {
  be: "Backends",
  fe: "Frontends",
  unknown: "Sin catalogar",
};

/** Árbol `entorno > kind > proyecto > componente` dibujado directo desde el
 *  `tree` de `GET /logs/sources`. La selección se guarda con los `log_key` /
 *  `log_key_pattern` del catálogo tal cual — el cliente nunca arma un topic
 *  a mano. */
export function LogSourceTree({
  data, isLoading, error, envs, selection, paneSelections, onChange,
}: LogSourceTreeProps) {
  const [ui, setUi] = useState<TreeUiState>({
    collapsedEnvs: [],
    expandedSlugs: [],
  });

  const envNodes = useMemo(
    () => buildSourceIndex(data?.tree, envs),
    [data?.tree, envs],
  );

  // `tree` trae `stale` pero no `last_seen_at`: el detalle de "hace cuánto"
  // sale de `by_env`, que es la misma respuesta.
  const byKey = useMemo(() => {
    const map = new Map<string, LogSource>();
    for (const env of envs) {
      for (const src of data?.by_env?.[env] ?? []) {
        if (src?.log_key) map.set(src.log_key, src);
      }
    }
    return map;
  }, [data?.by_env, envs]);

  if (error) return <ApiErrorMessage error={error} />;

  if (isLoading) {
    return (
      <div className="space-y-2" aria-label="Cargando fuentes de logs">
        <Skeleton className="h-8 w-full rounded-md" />
        <Skeleton className="h-8 w-5/6 rounded-md" />
        <Skeleton className="h-8 w-4/6 rounded-md" />
      </div>
    );
  }

  const totalSources = data?.count ?? 0;
  if (totalSources === 0) {
    return (
      <p className="text-sm text-default-500">
        Todavía no llegó ningún log. El catálogo se llena solo a medida que
        los containers reportan — un proyecto recién deployado aparece
        cuando alguien le pegue.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {envNodes.map((envNode) => {
        const collapsed = ui.collapsedEnvs.includes(envNode.env);
        const state = envState(selection, envNode);
        return (
          <section key={envNode.env} className="space-y-1">
            <SelectableRow
              state={state}
              label={`Seleccionar todo ${ENV_LABEL[envNode.env]}`}
              isDisabled={envNode.slugs.length === 0}
              onToggle={() => onChange(toggleEnv(selection, envNode))}
            >
              <DisclosureButton
                isOpen={!collapsed}
                label={`${collapsed ? "Desplegar" : "Plegar"} ${ENV_LABEL[envNode.env]}`}
                onToggle={() =>
                  setUi((prev) => ({
                    ...prev,
                    collapsedEnvs: collapsed
                      ? prev.collapsedEnvs.filter((e) => e !== envNode.env)
                      : [...prev.collapsedEnvs, envNode.env],
                  }))
                }
              />
              <span className="text-sm font-semibold text-foreground">
                {ENV_LABEL[envNode.env]}
              </span>
              <Chip size="sm" variant="flat" color="default">
                {envNode.slugs.length}
              </Chip>
            </SelectableRow>

            {envNode.slugs.length === 0 && (
              <p className="pl-8 text-xs text-default-500">
                {envNode.env === "prod"
                  ? "Producción todavía no ingesta logs — el selector queda listo para cuando arranque."
                  : "Sin fuentes reportando en este entorno."}
              </p>
            )}

            {!collapsed &&
              envNode.kinds.map((kind) => (
                <KindBlock
                  key={kind.kind}
                  envNode={envNode}
                  kind={kind}
                  selection={selection}
                  paneSelections={paneSelections}
                  byKey={byKey}
                  expandedSlugs={ui.expandedSlugs}
                  onToggleExpand={(slug) =>
                    setUi((prev) => ({
                      ...prev,
                      expandedSlugs: prev.expandedSlugs.includes(slug)
                        ? prev.expandedSlugs.filter((s) => s !== slug)
                        : [...prev.expandedSlugs, slug],
                    }))
                  }
                  onChange={onChange}
                />
              ))}
          </section>
        );
      })}
    </div>
  );
}

interface KindBlockProps {
  envNode: SourceEnvNode;
  kind: SourceKindNode;
  selection: SourceSelection;
  paneSelections?: readonly SourceSelection[];
  byKey: Map<string, LogSource>;
  expandedSlugs: string[];
  onToggleExpand: (slugId: string) => void;
  onChange: (next: string[]) => void;
}

function KindBlock({
  envNode, kind, selection, paneSelections, byKey, expandedSlugs,
  onToggleExpand, onChange,
}: KindBlockProps) {
  const Icon = kind.kind === "fe" ? Globe : kind.kind === "be" ? Server : CircleHelp;
  const state = kindState(selection, envNode, kind);

  return (
    <div className="pl-6 space-y-0.5">
      <div className="flex items-center gap-1.5 py-0.5">
        <Icon size={13} className="text-default-400 shrink-0" />
        <span className="text-xs font-medium text-default-500 uppercase tracking-wide">
          {KIND_LABEL[kind.kind] ?? kind.kind}
        </span>
        {state === "some" && (
          <Chip size="sm" variant="flat" color="primary">
            parcial
          </Chip>
        )}
        {kind.kind === "unknown" && (
          <AppTooltip
            variant="dense"
            title="Container fuera del catálogo"
            subtitle="Vector mira un container que no matchea ningún service ni frontend_project. Vale avisarle al dueño de la ingesta."
          >
            <span
              tabIndex={0}
              className="text-warning text-xs cursor-help rounded focus-visible:ring-2 focus-visible:ring-primary outline-none"
            >
              ⚠
            </span>
          </AppTooltip>
        )}
      </div>

      {kind.slugs.map((slug) => (
        <SlugRow
          key={`${envNode.env}:${slug.slug}`}
          envNode={envNode}
          slug={slug}
          selection={selection}
          paneSelections={paneSelections}
          byKey={byKey}
          isExpanded={expandedSlugs.includes(`${envNode.env}:${slug.slug}`)}
          onToggleExpand={() => onToggleExpand(`${envNode.env}:${slug.slug}`)}
          onChange={onChange}
        />
      ))}
    </div>
  );
}

interface SlugRowProps {
  envNode: SourceEnvNode;
  slug: SourceSlugNode;
  selection: SourceSelection;
  paneSelections?: readonly SourceSelection[];
  byKey: Map<string, LogSource>;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onChange: (next: string[]) => void;
}

function SlugRow({
  envNode, slug, selection, paneSelections, byKey, isExpanded, onToggleExpand,
  onChange,
}: SlugRowProps) {
  const state = slugState(selection, envNode, slug);
  const allStale =
    slug.components.length > 0 && slug.components.every((c) => c.stale);
  const lastSeen = slug.components
    .map((c) => byKey.get(c.log_key)?.last_seen_at)
    .filter((v): v is string => Boolean(v))
    .sort()
    .at(-1);

  return (
    <div className="pl-4">
      <SelectableRow
        state={state}
        label={`Seleccionar ${slug.slug}`}
        onToggle={() => onChange(toggleSlug(selection, envNode, slug))}
        className="min-h-11 md:min-h-0 md:py-0.5"
      >
        <DisclosureButton
          isOpen={isExpanded}
          label={`${isExpanded ? "Plegar" : "Desplegar"} componentes de ${slug.slug}`}
          isDisabled={slug.components.length === 0}
          onToggle={onToggleExpand}
        />
        <span className="text-sm text-foreground truncate min-w-0">
          {slug.slug}
        </span>
        <span className="text-xs text-default-400 shrink-0">
          {slug.components.length}
        </span>
        <PaneBadges
          paneSelections={paneSelections}
          isActive={(paneSel) => slugState(paneSel, envNode, slug) !== "none"}
        />
        {allStale && (
          <AppTooltip
            variant="dense"
            title={staleLabel(lastSeen)}
            subtitle="El histórico sigue consultable aunque el container esté apagado."
          >
            <Chip size="sm" variant="flat" color="warning">
              stale
            </Chip>
          </AppTooltip>
        )}
      </SelectableRow>

      {isExpanded && (
        <ul className="pl-8 space-y-0.5">
          {slug.components.map((c) => {
            const checked = isComponentSelected(
              selection, envNode.env, slug.pattern, c.log_key,
            );
            const src = byKey.get(c.log_key);
            return (
              <li key={c.log_key}>
                {/* El tooltip envuelve la FILA, no un `<span tabIndex>`
                    aparte: la fila ya es el único focusable, así que el
                    detalle del componente aparece al enfocarla en vez de
                    pedir un tab stop propio. */}
                <AppTooltip
                  variant="dense"
                  title={c.log_key}
                  subtitle={
                    c.stale
                      ? staleLabel(src?.last_seen_at)
                      : "Reportando dentro de la ventana de frescura."
                  }
                  rows={
                    src
                      ? [
                          { label: "Container", value: src.container_name },
                          {
                            label: "Primer log",
                            value: formatDateTime(src.first_seen_at),
                          },
                        ]
                      : undefined
                  }
                >
                  <SelectableRow
                    state={checked ? "all" : "none"}
                    label={`Seleccionar componente ${c.component} de ${slug.slug}`}
                    onToggle={() =>
                      onChange(
                        toggleComponent(selection, envNode, slug, c.log_key),
                      )
                    }
                    className="min-h-11 md:min-h-0 md:py-0.5"
                  >
                    <span
                      className={`text-xs truncate min-w-0 ${
                        c.stale ? "text-default-400" : "text-default-600"
                      }`}
                    >
                      {c.component}
                    </span>
                    {c.stale && (
                      <span className="text-[10px] text-warning shrink-0">
                        stale
                      </span>
                    )}
                  </SelectableRow>
                </AppTooltip>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

interface PaneBadgesProps {
  paneSelections?: readonly SourceSelection[];
  isActive: (selection: SourceSelection) => boolean;
}

/** En qué terminales está activa esta fuente. Con un solo terminal no se
 *  dibuja nada — el número sería ruido constante.
 *
 *  Va INLINE en la fila, no colgando del borde: un badge con voladizo
 *  negativo lo recortaría el `overflow-y-auto` de la columna (trampa K del
 *  CLAUDE.md §12), y para eso está `RowStatusBadge` de Infraestructura, que
 *  es otro problema. */
function PaneBadges({ paneSelections, isActive }: PaneBadgesProps) {
  if (!paneSelections || paneSelections.length < 2) return null;
  const active = paneSelections
    .map((sel, index) => (isActive(sel) ? index + 1 : 0))
    .filter((n) => n > 0);
  if (active.length === 0) return null;
  return (
    <span
      className="shrink-0 font-mono text-[10px] text-primary tabular-nums"
      aria-label={`Activa en ${active.length === 1 ? "el terminal" : "los terminales"} ${active.join(", ")}`}
    >
      {active.map((n) => `[${n}]`).join("")}
    </span>
  );
}

interface SelectableRowProps {
  state: NodeState;
  /** Qué se selecciona. Va al `aria-label` de la fila entera. */
  label: string;
  isDisabled?: boolean;
  onToggle: () => void;
  className?: string;
  children: React.ReactNode;
}

/** Fila seleccionable del árbol: **la fila entera es el checkbox**.
 *
 *  Antes cada fila tenía tres focusables anidados — el `<button
 *  role="checkbox">`, el disclosure y un `<span tabIndex={0}>` con el
 *  tooltip — y había que apuntarle a un cuadradito de 16px para elegir una
 *  fuente. Envolver todo en un `<button>` no era opción: daría botones
 *  anidados (HTML inválido) y el disclosure dejaría de funcionar.
 *
 *  Forma correcta: el rol va en el **contenedor**, el cuadradito pasa a ser
 *  decorativo (`aria-hidden`) y el disclosure queda como hermano que corta la
 *  propagación. Un solo tab stop por fila, y el área clickeable es toda la
 *  fila. */
function SelectableRow({
  state, label, isDisabled = false, onToggle, className = "", children,
}: SelectableRowProps) {
  const checkedAttr = state === "all" ? true : state === "some" ? "mixed" : false;
  return (
    <div
      role="checkbox"
      aria-checked={checkedAttr}
      aria-label={label}
      aria-disabled={isDisabled || undefined}
      tabIndex={isDisabled ? -1 : 0}
      onClick={isDisabled ? undefined : onToggle}
      onKeyDown={(e) => {
        // Sólo cuando el foco está en la fila: si no, `Space` sobre el
        // disclosure abriría el nodo Y cambiaría la selección.
        if (isDisabled || e.target !== e.currentTarget) return;
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          onToggle();
        }
      }}
      className={`flex items-center gap-1.5 rounded outline-none focus-visible:ring-2 focus-visible:ring-primary ${
        isDisabled ? "cursor-not-allowed" : "cursor-pointer hover:bg-default-100"
      } ${className}`}
    >
      <TriCheck state={state} isDisabled={isDisabled} />
      {children}
    </div>
  );
}

interface TriCheckProps {
  state: NodeState;
  isDisabled?: boolean;
}

/** El cuadradito tri-estado. **Decorativo**: el estado accesible lo lleva el
 *  `role="checkbox"` de la fila (`SelectableRow`), así que acá no hay ni rol
 *  ni foco — sólo el dibujo. No hay `@heroui/checkbox` en el proyecto. */
function TriCheck({ state, isDisabled = false }: TriCheckProps) {
  return (
    <span
      aria-hidden
      className={`shrink-0 h-4 w-4 rounded border flex items-center justify-center transition-colors ${
        isDisabled
          ? "border-default-200 opacity-50"
          : state === "none"
            ? "border-default-300"
            : "border-primary bg-primary text-primary-foreground"
      }`}
    >
      {state === "all" && <Check size={11} strokeWidth={3} />}
      {state === "some" && <Minus size={11} strokeWidth={3} />}
    </span>
  );
}

interface DisclosureButtonProps {
  isOpen: boolean;
  label: string;
  isDisabled?: boolean;
  onToggle: () => void;
}

/** Hermano del checkbox dentro de la fila. **Corta la propagación**: sin eso,
 *  desplegar un nodo lo seleccionaría de paso. */
function DisclosureButton({
  isOpen, label, isDisabled = false, onToggle,
}: DisclosureButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={isOpen}
      disabled={isDisabled}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className="shrink-0 h-8 w-8 md:h-4 md:w-4 flex items-center justify-center text-default-400 hover:text-foreground disabled:opacity-30 rounded outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
    </button>
  );
}

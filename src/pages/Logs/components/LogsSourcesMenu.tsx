import { useMemo } from "react";
import type { LogEnv, ResponseFuentesLogs } from "../../../api/types";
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
  toggleKind,
  toggleSlug,
  type NodeState,
  type SourceEnvNode,
  type SourceKindNode,
  type SourceSlugNode,
} from "../utils/sourceSelection";
import { MenuItem } from "./LogsMenuBar";

export interface LogsSourcesMenuProps {
  data: ResponseFuentesLogs | undefined;
  isLoading: boolean;
  error: unknown;
  /** Entornos que abarca el filtro del terminal, en orden. */
  envs: readonly LogEnv[];
  selection: SourceSelection;
  onChange: (next: string[]) => void;
}

const KIND_LABEL: Record<string, string> = {
  be: "Backends",
  fe: "Frontends",
  unknown: "Sin catalogar",
};

const ENV_LABEL: Record<LogEnv, string> = {
  sandbox: "Sandbox",
  prod: "Producción",
};

/** Contenido del menú **Contenedores**: el catálogo como cascada de
 *  submenús (`entorno > kind > proyecto > componente`).
 *
 *  **"Seleccionar todos" es el primer ítem de cada nivel**, y el doble click
 *  sobre él baja la selección a los descendientes uno por uno en vez de usar
 *  el comodín del nivel. El resultado visible es el mismo — un
 *  `logs.<env>.<slug>.*` ya cubre a sus componentes — pero deja la selección
 *  explícita, que es lo que se quiere cuando después vas a destildar dos
 *  componentes sueltos.
 *
 *  El click simple marca con **el comodín más alto que cubra el conjunto**:
 *  el techo del bus son 50 topics por conexión, así que la granularidad se
 *  paga en canales. De eso se encarga `utils/sourceSelection.ts`. */
export function LogsSourcesMenu({
  data, isLoading, error, envs, selection, onChange,
}: LogsSourcesMenuProps) {
  const envNodes = useMemo(
    () => buildSourceIndex(data?.tree, envs),
    [data?.tree, envs],
  );

  if (error) {
    return (
      <p className="px-2 py-1.5 text-xs text-danger max-w-[260px]">
        No se pudo leer el catálogo de fuentes. Reintentá desde el botón de
        recargar del terminal.
      </p>
    );
  }

  if (isLoading) {
    return (
      <p className="px-2 py-1.5 text-xs text-default-500">Buscando fuentes…</p>
    );
  }

  if ((data?.count ?? 0) === 0) {
    return (
      <p className="px-2 py-1.5 text-xs text-default-500 max-w-[260px]">
        Todavía no llegó ningún log. El catálogo se llena solo a medida que los
        containers reportan.
      </p>
    );
  }

  // Con un solo entorno el nivel de entorno no aporta un salto de cascada:
  // se muestran sus kinds directo y "Seleccionar todos" cubre el entorno.
  const single = envNodes.length === 1 ? envNodes[0] : null;

  if (single) {
    return (
      <>
        <SelectAllItem
          label={`Seleccionar todo ${ENV_LABEL[single.env]}`}
          state={envState(selection, single)}
          isDisabled={single.slugs.length === 0}
          onSelect={() => onChange(toggleEnv(selection, single))}
          onDoubleSelect={() => onChange(selectAllSlugs(selection, single))}
        />
        {single.slugs.length === 0 ? (
          <p className="px-2 py-1.5 text-xs text-default-500 max-w-[240px]">
            {single.env === "prod"
              ? "Producción todavía no ingesta logs."
              : "Sin fuentes reportando en este entorno."}
          </p>
        ) : (
          single.kinds.map((kind) => (
            <KindItem
              key={kind.kind}
              envNode={single}
              kind={kind}
              selection={selection}
              onChange={onChange}
            />
          ))
        )}
      </>
    );
  }

  return (
    <>
      {envNodes.map((envNode) => (
        <MenuItem
          key={envNode.env}
          label={ENV_LABEL[envNode.env]}
          checked={toAria(envState(selection, envNode))}
          hint={`${envNode.slugs.length}`}
          isDisabled={envNode.slugs.length === 0}
          onSelect={() => onChange(toggleEnv(selection, envNode))}
          onDoubleSelect={() => onChange(selectAllSlugs(selection, envNode))}
          submenu={
            <>
              <SelectAllItem
                label="Seleccionar todos"
                state={envState(selection, envNode)}
                onSelect={() => onChange(toggleEnv(selection, envNode))}
                onDoubleSelect={() =>
                  onChange(selectAllSlugs(selection, envNode))
                }
              />
              {envNode.kinds.map((kind) => (
                <KindItem
                  key={kind.kind}
                  envNode={envNode}
                  kind={kind}
                  selection={selection}
                  onChange={onChange}
                />
              ))}
            </>
          }
        />
      ))}
    </>
  );
}

interface KindItemProps {
  envNode: SourceEnvNode;
  kind: SourceKindNode;
  selection: SourceSelection;
  onChange: (next: string[]) => void;
}

function KindItem({ envNode, kind, selection, onChange }: KindItemProps) {
  return (
    <MenuItem
      label={KIND_LABEL[kind.kind] ?? kind.kind}
      checked={toAria(kindState(selection, envNode, kind))}
      hint={`${kind.slugs.length}`}
      onSelect={() => onChange(toggleKind(selection, envNode, kind))}
      onDoubleSelect={() => onChange(selectAllInKind(selection, envNode, kind))}
      submenuClass="min-w-[220px] max-h-[60vh] overflow-y-auto"
      submenu={
        <>
          <SelectAllItem
            label="Seleccionar todos"
            state={kindState(selection, envNode, kind)}
            onSelect={() => onChange(toggleKind(selection, envNode, kind))}
            onDoubleSelect={() =>
              onChange(selectAllInKind(selection, envNode, kind))
            }
          />
          {kind.slugs.map((slug) => (
            <SlugItem
              key={slug.slug}
              envNode={envNode}
              slug={slug}
              selection={selection}
              onChange={onChange}
            />
          ))}
        </>
      }
    />
  );
}

interface SlugItemProps {
  envNode: SourceEnvNode;
  slug: SourceSlugNode;
  selection: SourceSelection;
  onChange: (next: string[]) => void;
}

function SlugItem({ envNode, slug, selection, onChange }: SlugItemProps) {
  const hasComponents = slug.components.length > 0;
  return (
    <MenuItem
      label={slug.slug}
      checked={toAria(slugState(selection, envNode, slug))}
      hint={`${slug.components.length}`}
      onSelect={() => onChange(toggleSlug(selection, envNode, slug))}
      onDoubleSelect={
        hasComponents
          ? () => onChange(selectAllComponents(selection, envNode, slug))
          : undefined
      }
      submenuClass="min-w-[200px] max-h-[60vh] overflow-y-auto"
      submenu={
        hasComponents ? (
          <>
            <SelectAllItem
              label="Seleccionar todos"
              state={slugState(selection, envNode, slug)}
              onSelect={() => onChange(toggleSlug(selection, envNode, slug))}
              onDoubleSelect={() =>
                onChange(selectAllComponents(selection, envNode, slug))
              }
            />
            {slug.components.map((c) => (
              <MenuItem
                key={c.log_key}
                label={c.component}
                checked={isComponentSelected(
                  selection,
                  envNode.env,
                  slug.pattern,
                  c.log_key,
                )}
                hint={c.stale ? "inactivo" : undefined}
                className={c.stale ? "text-default-400" : undefined}
                onSelect={() =>
                  onChange(toggleComponent(selection, envNode, slug, c.log_key))
                }
              />
            ))}
          </>
        ) : undefined
      }
    />
  );
}

interface SelectAllItemProps {
  label: string;
  state: NodeState;
  isDisabled?: boolean;
  onSelect: () => void;
  onDoubleSelect?: () => void;
}

/** Primer ítem de todo menú y submenú del árbol. */
function SelectAllItem({
  label, state, isDisabled, onSelect, onDoubleSelect,
}: SelectAllItemProps) {
  return (
    <MenuItem
      label={label}
      checked={toAria(state)}
      isDisabled={isDisabled}
      onSelect={onSelect}
      onDoubleSelect={onDoubleSelect}
      dividerAfter
      strong
    />
  );
}

function toAria(state: NodeState): boolean | "mixed" {
  return state === "all" ? true : state === "some" ? "mixed" : false;
}

// ---- Selección recursiva (doble click) -----------------------------------
//
// Marcan lo mismo que el click simple pero **sin colapsar al comodín del
// nivel**: dejan un key por descendiente. Es la diferencia entre "quiero todo
// este proyecto" y "quiero estos cuatro componentes, de los que después voy a
// sacar uno".

function withoutEnv(selection: SourceSelection, env: LogEnv): string[] {
  return selection.filter((k) => !k.startsWith(`logs.${env}.`));
}

function selectAllSlugs(
  selection: SourceSelection,
  envNode: SourceEnvNode,
): string[] {
  return [
    ...withoutEnv(selection, envNode.env),
    ...envNode.slugs.map((s) => s.pattern),
  ];
}

function selectAllInKind(
  selection: SourceSelection,
  envNode: SourceEnvNode,
  kind: SourceKindNode,
): string[] {
  const others = selection.filter(
    (k) =>
      !kind.slugs.some(
        (s) => s.pattern === k || s.components.some((c) => c.log_key === k),
      ),
  );
  return [
    ...others,
    ...kind.slugs.flatMap((s) =>
      s.components.length > 0
        ? s.components.map((c) => c.log_key)
        : [s.pattern],
    ),
  ];
}

function selectAllComponents(
  selection: SourceSelection,
  envNode: SourceEnvNode,
  slug: SourceSlugNode,
): string[] {
  const others = selection.filter(
    (k) =>
      k !== slug.pattern &&
      !slug.components.some((c) => c.log_key === k) &&
      k !== `logs.${envNode.env}.*.*`,
  );
  return [...others, ...slug.components.map((c) => c.log_key)];
}

export { staleLabel };

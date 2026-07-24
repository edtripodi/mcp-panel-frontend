import { Button } from "@heroui/button";
import { useQuery } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { mcp } from "../../../api/managementClient";
import {
  SCOPE_TYPE_LABELS,
  SPRINT_STATUS_LABELS,
  scopeTypeLabel,
} from "../../../api/labels";
import type {
  FrontendProjectLite, ScopeType, ServiceLite, SprintStatus, Team,
} from "../../../api/types";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import {
  MenuBar, MenuBarItem, MenuItem,
} from "../../Logs/components/LogsMenuBar";
import {
  hasActiveSprintsFilters, SPRINTS_VIEW_STATUSES,
  type SprintsFiltersState, type SprintsView,
} from "../types/filters";

export interface SprintsMenuBarProps {
  filters: SprintsFiltersState;
  onPatch: (patch: Partial<SprintsFiltersState>) => void;
  onResetFilters: () => void;
}

const VIEW_OPTIONS: readonly { key: SprintsView; label: string }[] = [
  { key: "active", label: "Activos" },
  { key: "finalized", label: "Finalizados" },
];

/** Barra de menú tipo escritorio para los filtros de UN pane de sprints.
 *  Reusa los primitivos `MenuBar / MenuBarItem / MenuItem` de `/logs`, con la
 *  misma semántica: un solo menú abierto a la vez, hover cambia de menú
 *  cuando ya hay uno abierto, paneles portalizados al body para no chocar con
 *  `overflow-hidden` de la Card contenedora. */
export function SprintsMenuBar({
  filters, onPatch, onResetFilters,
}: SprintsMenuBarProps) {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const active = hasActiveSprintsFilters(filters);

  const viewLabel = VIEW_OPTIONS.find((o) => o.key === filters.view)?.label
    ?? filters.view;
  const statusLabel = filters.status
    ? (SPRINT_STATUS_LABELS[filters.status] ?? filters.status)
    : undefined;

  const allowedStatuses = SPRINTS_VIEW_STATUSES[filters.view];

  return (
    <div className="flex-shrink-0 flex items-center gap-1.5 min-w-0 overflow-hidden">
      <MenuBar open={openMenu} onOpenChange={setOpenMenu}>
        <MenuBarItem
          id="view"
          label="Vista"
          value={viewLabel}
          open={openMenu}
          onOpenChange={setOpenMenu}
          panelClass="min-w-[180px]"
        >
          {VIEW_OPTIONS.map((o) => (
            <MenuItem
              key={o.key}
              label={o.label}
              checked={filters.view === o.key}
              onSelect={() => {
                // Al cambiar de vista, si el status seleccionado ya no aplica,
                // se limpia (mismo tratamiento que la SprintsPage vieja).
                const nextAllowed =
                  SPRINTS_VIEW_STATUSES[o.key] as readonly string[];
                const nextStatus =
                  filters.status && nextAllowed.includes(filters.status)
                    ? filters.status : "";
                onPatch({ view: o.key, status: nextStatus });
                setOpenMenu(null);
              }}
            />
          ))}
        </MenuBarItem>

        <MenuBarItem
          id="status"
          label="Estado"
          value={statusLabel}
          open={openMenu}
          onOpenChange={setOpenMenu}
          panelClass="min-w-[200px]"
        >
          <MenuItem
            label="Todos"
            checked={filters.status === ""}
            onSelect={() => {
              onPatch({ status: "" });
              setOpenMenu(null);
            }}
            dividerAfter
            strong
          />
          {allowedStatuses.map((s) => (
            <MenuItem
              key={s}
              label={SPRINT_STATUS_LABELS[s] ?? s}
              checked={filters.status === s}
              onSelect={() => {
                onPatch({ status: s as SprintStatus });
                setOpenMenu(null);
              }}
            />
          ))}
        </MenuBarItem>

        <MenuBarItem
          id="scope"
          label="Scope"
          value={scopeValueLabel(filters)}
          open={openMenu}
          onOpenChange={setOpenMenu}
          panelClass="min-w-[240px]"
        >
          <ScopeMenu
            filters={filters}
            onPatch={(patch) => {
              onPatch(patch);
              setOpenMenu(null);
            }}
          />
        </MenuBarItem>

        <MenuBarItem
          id="owner"
          label="Owner team"
          value={filters.ownerTeamSlug || undefined}
          open={openMenu}
          onOpenChange={setOpenMenu}
          panelClass="min-w-[240px]"
        >
          <OwnerTeamPanel
            value={filters.ownerTeamSlug}
            onSelect={(slug) => {
              onPatch({ ownerTeamSlug: slug });
              setOpenMenu(null);
            }}
          />
        </MenuBarItem>

        <MenuBarItem
          id="prefs"
          label="Preferencias"
          open={openMenu}
          onOpenChange={setOpenMenu}
          panelClass="min-w-[240px]"
        >
          <MenuItem
            label="Solo míos"
            checked={filters.mineOnly}
            onSelect={() => onPatch({ mineOnly: !filters.mineOnly })}
          />
        </MenuBarItem>
      </MenuBar>

      {active && (
        // Sólo aparece cuando hay algo que limpiar. Icon-only para mantener la
        // barra compacta. El tooltip aclara qué toca.
        <AppTooltip
          variant="action"
          title="Limpiar filtros del pane (estado, scope, owner, solo míos)"
        >
          <span className="shrink-0 inline-flex">
            <Button
              isIconOnly
              size="sm"
              variant="light"
              color="danger"
              aria-label="Limpiar filtros del pane"
              onPress={onResetFilters}
            >
              <RotateCcw size={14} />
            </Button>
          </span>
        </AppTooltip>
      )}
    </div>
  );
}

/** Resumen del scope actual para mostrar al lado del título del menú. */
function scopeValueLabel(f: SprintsFiltersState): string | undefined {
  if (!f.scopeType) return undefined;
  const type = scopeTypeLabel(f.scopeType);
  if (!f.scopeId) return type;
  return `${type} · ${f.scopeId}`;
}

/** Menú Scope: submenús por scope_type. El padre (`Servicio`, `Proyecto
 *  frontend`) es a la vez seleccionable (aplica sólo el type, sin id) y
 *  entrada al submenu con el catálogo — el mismo patrón que "Contenedores"
 *  en `/logs` con `Seleccionar todos`. Los ids que necesitan input libre
 *  (cross-stack ad-hoc) no se ofrecen acá: seleccionar el type ya filtra a
 *  "todos los cross"; para un id puntual, URL params. */
function ScopeMenu({
  filters, onPatch,
}: {
  filters: SprintsFiltersState;
  onPatch: (patch: Partial<SprintsFiltersState>) => void;
}) {
  const isTypeSelected = (t: ScopeType): boolean =>
    filters.scopeType === t && filters.scopeId === "";

  return (
    <>
      <MenuItem
        label="Todos los scopes"
        checked={filters.scopeType === ""}
        onSelect={() => onPatch({ scopeType: "", scopeId: "" })}
        dividerAfter
        strong
      />

      <MenuItem
        label={SCOPE_TYPE_LABELS.service.label}
        checked={
          filters.scopeType === "service"
            ? (filters.scopeId === "" ? true : "mixed")
            : false
        }
        onSelect={() => onPatch({ scopeType: "service", scopeId: "" })}
        submenu={
          <ServicesSubmenu
            scopeId={filters.scopeType === "service" ? filters.scopeId : ""}
            onSelect={(slug) =>
              onPatch({ scopeType: "service", scopeId: slug })
            }
          />
        }
        submenuClass="min-w-[240px]"
      />

      <MenuItem
        label={SCOPE_TYPE_LABELS.frontend_project.label}
        checked={
          filters.scopeType === "frontend_project"
            ? (filters.scopeId === "" ? true : "mixed")
            : false
        }
        onSelect={() => onPatch({ scopeType: "frontend_project", scopeId: "" })}
        submenu={
          <FrontendsSubmenu
            scopeId={
              filters.scopeType === "frontend_project" ? filters.scopeId : ""
            }
            onSelect={(slug) =>
              onPatch({ scopeType: "frontend_project", scopeId: slug })
            }
          />
        }
        submenuClass="min-w-[240px]"
      />

      <MenuItem
        label={SCOPE_TYPE_LABELS.cross.label}
        checked={isTypeSelected("cross")}
        onSelect={() => onPatch({ scopeType: "cross", scopeId: "" })}
      />

      <MenuItem
        label={SCOPE_TYPE_LABELS.global.label}
        checked={filters.scopeType === "global"}
        // Global tiene un único scope_id fijo (`*`), mismo criterio que
        // `SelectScope` de forms.
        onSelect={() => onPatch({ scopeType: "global", scopeId: "*" })}
      />
    </>
  );
}

/** Submenu del catálogo de services (backends). Fetch inline con la misma
 *  key que `SelectScope` — dedupea si algún form abrió el picker antes. */
function ServicesSubmenu({
  scopeId, onSelect,
}: {
  scopeId: string;
  onSelect: (slug: string) => void;
}) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarServicesPicker"],
    queryFn: async () =>
      (await mcp.get<ServiceLite[]>("/api/management/services")).data,
    staleTime: 60_000,
  });
  return (
    <CatalogSubmenu
      items={data}
      isLoading={isLoading}
      error={error}
      allLabel="Todos los servicios"
      emptyLabel="No hay servicios en el catálogo."
      loadingLabel="Cargando servicios…"
      value={scopeId}
      onSelect={onSelect}
    />
  );
}

/** Submenu del catálogo de frontend_projects. */
function FrontendsSubmenu({
  scopeId, onSelect,
}: {
  scopeId: string;
  onSelect: (slug: string) => void;
}) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarFrontendProjectsPicker"],
    queryFn: async () =>
      (await mcp.get<FrontendProjectLite[]>(
        "/api/management/frontend_projects",
      )).data,
    staleTime: 60_000,
  });
  return (
    <CatalogSubmenu
      items={data}
      isLoading={isLoading}
      error={error}
      allLabel="Todos los proyectos frontend"
      emptyLabel="No hay proyectos frontend en el catálogo."
      loadingLabel="Cargando proyectos frontend…"
      value={scopeId}
      onSelect={onSelect}
    />
  );
}

interface CatalogItem {
  slug: string;
  name: string;
}

/** Cuerpo genérico de un submenu de catálogo: "Todos …" arriba, divider, y
 *  la lista scrolleable con `slug` como hint alineado a la derecha. */
function CatalogSubmenu({
  items, isLoading, error, allLabel, emptyLabel, loadingLabel, value, onSelect,
}: {
  items: readonly CatalogItem[] | undefined;
  isLoading: boolean;
  error: unknown;
  allLabel: string;
  emptyLabel: string;
  loadingLabel: string;
  value: string;
  onSelect: (slug: string) => void;
}) {
  return (
    <>
      <MenuItem
        label={allLabel}
        checked={value === ""}
        onSelect={() => onSelect("")}
        dividerAfter
        strong
      />
      {isLoading && (
        <p className="px-2 py-1.5 text-xs text-default-500">{loadingLabel}</p>
      )}
      {error != null && (
        <p className="px-2 py-1.5 text-xs text-danger">
          No se pudo cargar el catálogo.
        </p>
      )}
      {!isLoading && !error && (items ?? []).filter(Boolean).length === 0 && (
        <p className="px-2 py-1.5 text-xs text-default-500">{emptyLabel}</p>
      )}
      <div className="max-h-[50vh] overflow-y-auto">
        {(items ?? []).filter(Boolean).map((it) => (
          <MenuItem
            key={it.slug}
            label={it.name}
            hint={it.slug}
            checked={value === it.slug}
            onSelect={() => onSelect(it.slug)}
          />
        ))}
      </div>
    </>
  );
}

/** Panel del menú Owner team. Fetch inline: no hay tantos teams (≲30) como
 *  para justificar un buscador; se listan todos como radios con
 *  "Todos" arriba. */
function OwnerTeamPanel({
  value, onSelect,
}: {
  value: string;
  onSelect: (slug: string) => void;
}) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarTeamsPicker"],
    queryFn: async () => (await mcp.get<Team[]>("/api/management/teams")).data,
    staleTime: 60_000,
  });

  return (
    <>
      <MenuItem
        label="Todos los teams"
        checked={value === ""}
        onSelect={() => onSelect("")}
        dividerAfter
        strong
      />
      {isLoading && (
        <p className="px-2 py-1.5 text-xs text-default-500">
          Cargando teams…
        </p>
      )}
      {error && (
        <p className="px-2 py-1.5 text-xs text-danger">
          No se pudieron cargar los teams.
        </p>
      )}
      <div className="max-h-[50vh] overflow-y-auto">
        {(data ?? []).filter(Boolean).map((t) => (
          <MenuItem
            key={t.slug}
            label={t.name}
            hint={t.slug}
            checked={value === t.slug}
            onSelect={() => onSelect(t.slug)}
          />
        ))}
      </div>
    </>
  );
}


import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { Plus } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useWorkspace } from "../../contexts/WorkspaceContext";
import { TeamsFilters } from "./components/TeamsFilters";
import { TeamsModal } from "./components/TeamsModal";
import { TeamsTable } from "./components/TeamsTable";
import {
  EMPTY_TEAMS_FILTERS, type TeamsFiltersState,
} from "./types/filters";
import type { TeamsModalView } from "./types/modalView";
import { filtersFromUrl, filtersToUrl } from "./utils/serializeFilters";

interface PageState {
  modalView: TeamsModalView;
}

export function TeamsPage() {
  const [sp, setSp] = useSearchParams();
  const filters = useMemo<TeamsFiltersState>(() => filtersFromUrl(sp), [sp]);

  const [state, setState] = useState<PageState>({ modalView: null });
  const setKey = <K extends keyof PageState>(k: K, v: PageState[K]) =>
    setState((prev) => ({ ...prev, [k]: v }));

  const handlePatchFilters = useCallback(
    (patch: Partial<TeamsFiltersState>) => {
      setSp(
        (prev) => filtersToUrl({ ...filtersFromUrl(prev), ...patch }),
        { replace: true },
      );
    },
    [setSp],
  );

  const handleResetFilters = useCallback(() => {
    setSp(filtersToUrl(EMPTY_TEAMS_FILTERS), { replace: true });
  }, [setSp]);

  const { has } = useWorkspace();
  const canManageTeams = has("manage_teams");

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Teams</h1>
          <p className="text-sm text-default-500 mt-1">
            Roles del equipo + members por scope. Los tipos se administran
            en Configuración.
          </p>
        </div>
        {canManageTeams && (
          <Button
            size="sm"
            color="primary"
            variant="flat"
            startContent={<Plus size={16} />}
            onPress={() => setKey("modalView", { kind: "create" })}
          >
            Crear team
          </Button>
        )}
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-4 h-full overflow-hidden">
          <div className="flex-shrink-0">
            <TeamsFilters
              filters={filters}
              onPatch={handlePatchFilters}
              onReset={handleResetFilters}
            />
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto">
            <TeamsTable
              filters={filters}
              onSelectSlug={(slug) =>
                setKey("modalView", { kind: "detail", slug })}
            />
          </div>
        </CardBody>
      </Card>

      <TeamsModal
        view={state.modalView}
        onClose={() => setKey("modalView", null)}
      />
    </div>
  );
}

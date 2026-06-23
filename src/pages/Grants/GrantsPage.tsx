import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { mcp } from "../../api/managementClient";
import type { MeResponse } from "../../api/types";
import { GrantsFilters } from "./components/GrantsFilters";
import { GrantsModal } from "./components/GrantsModal";
import { GrantsTable } from "./components/GrantsTable";
import {
  EMPTY_GRANTS_FILTERS, type GrantsFiltersState,
} from "./types/filters";
import type { GrantsModalView } from "./types/modalView";
import { filtersFromUrl, filtersToUrl } from "./utils/serializeFilters";

interface PageState {
  modalView: GrantsModalView;
}

export function GrantsPage() {
  const [sp, setSp] = useSearchParams();
  const filters = useMemo<GrantsFiltersState>(() => filtersFromUrl(sp), [sp]);

  const [state, setState] = useState<PageState>({ modalView: null });
  const setKey = <K extends keyof PageState>(k: K, v: PageState[K]) =>
    setState((prev) => ({ ...prev, [k]: v }));

  const handlePatchFilters = useCallback(
    (patch: Partial<GrantsFiltersState>) => {
      setSp(filtersToUrl({ ...filtersFromUrl(sp), ...patch }),
        { replace: true });
    },
    [setSp, sp],
  );

  const handleResetFilters = useCallback(() => {
    setSp(filtersToUrl(EMPTY_GRANTS_FILTERS), { replace: true });
  }, [setSp]);

  // Para mostrar/ocultar el botón "Otorgar". El backend hard-gatea por
  // MANAGE_GRANTS — esto es solo UX.
  const { data: me } = useQuery({
    queryKey: ["getWhoami"],
    queryFn: async () => (
      await mcp.get<MeResponse>("/api/management/me")
    ).data,
    staleTime: 60_000,
  });
  const canCreate = Boolean(me?.is_admin || me?.can_manage);

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Grants</h1>
          <p className="text-sm text-default-500 mt-1">
            DevAccess overrides: capabilities directas con TTL opcional.
            Sin filtros, este listado muestra solo tus propios grants.
          </p>
        </div>
        {canCreate && (
          <Button
            size="sm"
            color="primary"
            variant="flat"
            startContent={<Plus size={16} />}
            onPress={() => setKey("modalView", { kind: "create" })}
          >
            Otorgar grant
          </Button>
        )}
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-4 h-full overflow-hidden">
          <div className="flex-shrink-0">
            <GrantsFilters
              filters={filters}
              onPatch={handlePatchFilters}
              onReset={handleResetFilters}
            />
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto">
            <GrantsTable
              filters={filters}
              onRevoke={(g) =>
                setKey("modalView", { kind: "revoke", grant: g })}
            />
          </div>
        </CardBody>
      </Card>

      <GrantsModal
        view={state.modalView}
        onClose={() => setKey("modalView", null)}
      />
    </div>
  );
}

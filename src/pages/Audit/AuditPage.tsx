import { Card, CardBody } from "@heroui/card";
import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { AuditEntry } from "../../api/types";
import { AuditFilters } from "./components/AuditFilters";
import { AuditPayloadModal } from "./components/AuditPayloadModal";
import { AuditTable } from "./components/AuditTable";
import {
  EMPTY_AUDIT_FILTERS, type AuditFiltersState,
} from "./types/filters";
import { filtersFromUrl, filtersToUrl } from "./utils/serializeFilters";

interface PageState {
  payloadEntry: AuditEntry | null;
}

export function AuditPage() {
  const [sp, setSp] = useSearchParams();
  const filters = useMemo<AuditFiltersState>(() => filtersFromUrl(sp), [sp]);

  const [state, setState] = useState<PageState>({ payloadEntry: null });
  const setKey = <K extends keyof PageState>(k: K, v: PageState[K]) =>
    setState((prev) => ({ ...prev, [k]: v }));

  const handlePatchFilters = useCallback(
    (patch: Partial<AuditFiltersState>) => {
      setSp(
        (prev) => filtersToUrl({ ...filtersFromUrl(prev), ...patch }),
        { replace: true },
      );
    },
    [setSp],
  );

  const handleResetFilters = useCallback(() => {
    setSp(filtersToUrl(EMPTY_AUDIT_FILTERS), { replace: true });
  }, [setSp]);

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex-shrink-0">
        <h1 className="text-2xl font-bold text-foreground">Audit</h1>
        <p className="text-sm text-default-500 mt-1">
          Log de acciones administrativas (memberships, team_roles, grants,
          claims). Independiente de los events de plans.
        </p>
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-4 h-full overflow-hidden">
          <div className="flex-shrink-0">
            <AuditFilters
              filters={filters}
              onPatch={handlePatchFilters}
              onReset={handleResetFilters}
            />
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto">
            <AuditTable
              filters={filters}
              onShowPayload={(e) => setKey("payloadEntry", e)}
            />
          </div>
        </CardBody>
      </Card>

      <AuditPayloadModal
        entry={state.payloadEntry}
        onClose={() => setKey("payloadEntry", null)}
      />
    </div>
  );
}

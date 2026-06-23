import { Button } from "@heroui/button";
import { Select, SelectItem } from "@heroui/select";
import { RotateCcw } from "lucide-react";
import { AUDIT_ACTION_LABELS } from "../../../api/labels";
import type { AuditAction } from "../../../api/types";
import { AUDIT_ACTION_VALUES } from "../../../api/types";
import { SelectAssignee } from "../../../components/SelectAssignee";
import { SelectTargetId } from "../../../components/SelectTargetId";
import { SelectTargetType } from "../../../components/SelectTargetType";
import {
  hasActiveAuditFilters, type AuditFiltersState,
} from "../types/filters";

export interface AuditFiltersProps {
  filters: AuditFiltersState;
  onPatch: (patch: Partial<AuditFiltersState>) => void;
  onReset: () => void;
}

export function AuditFilters({
  filters, onPatch, onReset,
}: AuditFiltersProps) {
  const active = hasActiveAuditFilters(filters);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4">
        <div className="col-span-4 md:col-span-4 xl:col-span-3">
          <SelectAssignee
            value={filters.actorEmail}
            onChange={(email) => onPatch({ actorEmail: email })}
            label="Actor"
            description="Dev que ejecutó la acción."
          />
        </div>
        <div className="col-span-4 md:col-span-4 xl:col-span-3">
          <Select
            size="sm"
            variant="bordered"
            label="Acción"
            selectedKeys={filters.action
              ? new Set([filters.action]) : new Set()}
            onSelectionChange={(keys) => {
              const k = Array.from(keys)[0] as AuditAction | "" | undefined;
              onPatch({ action: (k ?? "") as AuditAction | "" });
            }}
            aria-label="Acción"
          >
            <>
              <SelectItem key="">Todas</SelectItem>
              {AUDIT_ACTION_VALUES.map((a) => (
                <SelectItem key={a} textValue={AUDIT_ACTION_LABELS[a]}>
                  {AUDIT_ACTION_LABELS[a]}
                </SelectItem>
              ))}
            </>
          </Select>
        </div>
        <div className="col-span-4 md:col-span-4 xl:col-span-3">
          <SelectTargetType
            value={filters.targetType}
            onChange={(v) => onPatch({ targetType: v, targetId: "" })}
            includeNone
            noneLabel="Todos"
            label="Tipo de target"
          />
        </div>
        <div className="col-span-4 md:col-span-4 xl:col-span-3">
          <SelectTargetId
            targetType={filters.targetType}
            value={filters.targetId}
            onChange={(v) => onPatch({ targetId: v })}
            label="Target"
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button
          size="sm"
          variant="light"
          startContent={<RotateCcw size={14} />}
          isDisabled={!active}
          onPress={onReset}
        >
          Limpiar filtros
        </Button>
      </div>
    </div>
  );
}

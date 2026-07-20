import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Copy } from "lucide-react";
import type { BuildComponentResult } from "../../../../api/types";

export interface BuildComponentsListProps {
  components: BuildComponentResult[];
}

const COMPONENT_STATUS_COLOR: Record<
  BuildComponentResult["status"],
  "success" | "danger" | "default"
> = {
  pushed:  "success",
  failed:  "danger",
  skipped: "default",
};

const COMPONENT_STATUS_LABEL: Record<
  BuildComponentResult["status"],
  string
> = {
  pushed:  "pusheado",
  failed:  "falló",
  skipped: "omitido",
};

/** Lista de componentes de UN BuildResult. Cada item es una tarjeta liviana
 *  con nombre + chip status + tag copiable + `PrunedTagsDetails` inline
 *  (`<details>` nativo, semántica de "info adicional opcional"). */
export function BuildComponentsList({ components }: BuildComponentsListProps) {
  if (components.length === 0) {
    return (
      <p className="text-default-500 text-xs italic">
        Sin componentes registrados en el resultado.
      </p>
    );
  }
  return (
    <ul className="space-y-1">
      {components.map((c) => (
        <li
          key={c.service}
          className="border border-default-200 rounded-md p-2 flex flex-wrap items-center gap-2"
        >
          <code className="text-xs text-default-500">{c.service}</code>
          <Chip
            size="sm"
            variant="flat"
            color={COMPONENT_STATUS_COLOR[c.status]}
          >
            {COMPONENT_STATUS_LABEL[c.status]}
          </Chip>
          {c.tag && (
            <span className="inline-flex items-center gap-1 min-w-0">
              <code className="text-xs text-foreground bg-default-100 rounded px-1.5 py-0.5 truncate max-w-[240px]">
                {c.tag}
              </code>
              <Button
                isIconOnly
                size="sm"
                variant="light"
                aria-label={`Copiar tag de ${c.service}`}
                onPress={() => navigator.clipboard.writeText(c.tag!)}
                className="h-6 min-h-0 w-6"
              >
                <Copy size={12} />
              </Button>
            </span>
          )}
          {c.error && (
            <span className="text-xs text-danger-600 break-words basis-full">
              {c.error}
            </span>
          )}
          <PrunedTagsDetails pruned={c.pruned} />
        </li>
      ))}
    </ul>
  );
}

interface PrunedTagsDetailsProps {
  pruned: string[] | undefined;
}

function PrunedTagsDetails({ pruned }: PrunedTagsDetailsProps) {
  if (!pruned || pruned.length === 0) return null;
  const n = pruned.length;
  const plural = n === 1 ? "" : "es";
  const feminine = n === 1 ? "" : "s";
  return (
    <details className="text-xs text-default-500 basis-full">
      <summary className="cursor-pointer select-none hover:text-default-700 focus:outline-none focus-visible:underline">
        {n} imagen{plural} local{plural} limpiada{feminine} (housekeeping)
      </summary>
      <ul className="mt-1 space-y-0.5 pl-3">
        {pruned.map((tag) => (
          <li key={tag}>
            <code className="text-[11px]">{tag}</code>
          </li>
        ))}
      </ul>
    </details>
  );
}

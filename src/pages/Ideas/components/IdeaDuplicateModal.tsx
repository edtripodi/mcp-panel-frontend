import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Input } from "@heroui/input";
import { Spinner } from "@heroui/spinner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Layers } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { IdeaDuplicatePayload, IdeaLite } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { normalizePaged } from "../../../lib/pagination";
import { STATUS_COLOR, STATUS_LABEL } from "../utils/ideaChipColors";

export interface IdeaDuplicateModalProps {
  ideaId: number;
  onClose: () => void;
}

/** Modal `size="md"` para marcar una idea como duplicada. Búsqueda de la
 *  canónica por título/id con debounce ligero. Valida
 *  `duplicate_of_id !== ideaId` en cliente (backend igual valida). */
export function IdeaDuplicateModal({
  ideaId, onClose,
}: IdeaDuplicateModalProps) {
  const [inputText, setInputText] = useState("");
  const [debounced, setDebounced] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const qc = useQueryClient();

  // Debounce 250ms — evita spam de queries mientras el user tipea.
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(inputText.trim()), 250);
    return () => window.clearTimeout(t);
  }, [inputText]);

  // Buscamos solo si hay al menos 2 chars, o si el input es puro numérico
  // (id exacto).
  const shouldSearch = debounced.length >= 2;
  const isNumeric = /^\d+$/.test(debounced);

  const search = useQuery({
    queryKey: ["getListarIdeasSearch", debounced],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        page: 1, page_size: 10,
      };
      if (isNumeric) params.id = Number(debounced);
      else params.q = debounced;
      const raw = (
        await mcp.get("/api/management/ideas", { params })
      ).data;
      return normalizePaged<IdeaLite>(raw).items;
    },
    enabled: shouldSearch,
    staleTime: 30_000,
  });

  const results = useMemo(
    () => (search.data ?? []).filter((r) => r.id !== ideaId),
    [search.data, ideaId],
  );

  const selected = useMemo(
    () => (search.data ?? []).find((r) => r.id === selectedId) ?? null,
    [search.data, selectedId],
  );

  const duplicate = useMutation({
    mutationFn: async () => {
      if (selectedId == null) throw new Error("no_canonical_selected");
      const body: IdeaDuplicatePayload = { duplicate_of_id: selectedId };
      return (
        await mcp.post(`/api/management/ideas/${ideaId}/duplicate`, body)
      ).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarIdeas"] });
      qc.invalidateQueries({ queryKey: ["getIdeaDetalle", ideaId] });
      qc.invalidateQueries({ queryKey: ["getIdeasCountByStatus"] });
      onClose();
    },
  });

  const canSubmit =
    selectedId != null && selectedId !== ideaId && !duplicate.isPending;

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg md:text-xl font-semibold text-foreground">
          Marcar #{ideaId} como duplicada
        </h2>
        <p className="text-xs text-default-500 mt-1">
          Elegí la idea canónica que esta duplica. La idea #{ideaId} pasa a
          estado <code>duplicate</code> con back-pointer a la canónica.
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-3">
        <Input
          size="sm"
          variant="bordered"
          label="Buscar idea canónica"
          placeholder="Título o ID"
          value={inputText}
          onValueChange={setInputText}
          description="Escribí al menos 2 caracteres. Filtramos por título; si tipeás solo dígitos, salto directo por ID."
        />

        {shouldSearch && search.isFetching && (
          <Spinner size="sm" label="Buscando…" />
        )}

        {shouldSearch && !search.isFetching && results.length === 0 && (
          <p className="text-xs text-default-500">
            No hay ideas que matcheen esa búsqueda.
          </p>
        )}

        {results.length > 0 && (
          <ul className="border border-divider rounded-md divide-y divide-divider max-h-64 overflow-y-auto">
            {results.map((r) => {
              const isActive = r.id === selectedId;
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(r.id)}
                    className={
                      "w-full text-left px-3 py-2 flex items-start gap-2 " + (
                        isActive
                          ? "bg-primary-50"
                          : "hover:bg-default-100"
                      )
                    }
                    aria-pressed={isActive}
                  >
                    <code className="text-xs text-default-600 mt-0.5">
                      #{r.id}
                    </code>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm truncate">{r.title}</p>
                      <p className="text-xs text-default-500 truncate">
                        {r.fe_project_slug}
                      </p>
                    </div>
                    <Chip
                      size="sm"
                      variant="flat"
                      color={STATUS_COLOR[r.status]}
                    >
                      {STATUS_LABEL[r.status]}
                    </Chip>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {selected && (
          <div className="border border-primary-200 bg-primary-50 rounded-md p-3 space-y-1">
            <p className="text-xs text-default-600">Vas a marcar #{ideaId} como duplicada de:</p>
            <p className="text-sm font-medium">
              #{selected.id} · {selected.title}
            </p>
          </div>
        )}

        {duplicate.isError && <ApiErrorMessage error={duplicate.error} />}
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onClose}>Cancelar</Button>
        <Button
          size="sm"
          color="warning"
          startContent={<Layers size={16} />}
          isDisabled={!canSubmit}
          isLoading={duplicate.isPending}
          onPress={() => duplicate.mutate()}
        >
          Confirmar duplicada
        </Button>
      </footer>
    </div>
  );
}

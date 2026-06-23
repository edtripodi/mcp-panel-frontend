import { Chip } from "@heroui/chip";
import { Input } from "@heroui/input";
import { Modal, ModalBody, ModalContent, ModalHeader } from "@heroui/modal";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import {
  Boxes,
  FileText,
  GitBranch,
  Layout as LayoutIcon,
  Search,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { mcp } from "../api/managementClient";
import type { SearchHit } from "../api/types";
import { ApiErrorMessage } from "./ApiErrorMessage";

export interface SearchPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

type DestKind = "service" | "frontend_project" | "plan" | null;

interface KindMeta {
  label: string;
  Icon: LucideIcon;
  dest: DestKind;
}

// El backend devuelve dos familias de kinds para el mismo nodo: la entity
// "bare" (`service`, `endpoint`, ...) y su doc (`service_doc`, ...). Las
// agrupamos por categoría — para el user no aporta diferenciarlas en el
// palette, y ambas saltan al mismo destino del panel.
const KIND_META: Record<string, KindMeta> = {
  service: { label: "Service", Icon: Boxes, dest: "service" },
  app: { label: "App", Icon: FileText, dest: "service" },
  view_container: { label: "ViewContainer", Icon: FileText, dest: "service" },
  endpoint: { label: "Endpoint", Icon: FileText, dest: "service" },
  frontend_project: {
    label: "Frontend project", Icon: LayoutIcon, dest: "frontend_project",
  },
  workflow: { label: "Workflow", Icon: GitBranch, dest: null },
  plan: { label: "Plan", Icon: FileText, dest: "plan" },
  progress: { label: "Progress", Icon: FileText, dest: null },
};

const FALLBACK_META: KindMeta = {
  label: "Item", Icon: FileText, dest: null,
};

function categoryKey(kind: string): string {
  return kind.endsWith("_doc") ? kind.slice(0, -4) : kind;
}

function metaFor(kind: string): KindMeta {
  return KIND_META[categoryKey(kind)] ?? FALLBACK_META;
}

/** Strip <b>…</b> tags del snippet del backend para mostrarlos como texto
 *  plano. Si en el futuro queremos resaltar, los re-parseamos a JSX. */
function plainSnippet(raw: string): string {
  return raw.replace(/<\/?b>/g, "");
}

const MIN_QUERY = 2;

export function SearchPalette({ isOpen, onClose }: SearchPaletteProps) {
  const navigate = useNavigate();
  const [raw, setRaw] = useState("");
  const [debounced, setDebounced] = useState("");

  // Reset al abrir/cerrar — el palette es ephemeral, cada apertura empieza
  // limpia.
  useEffect(() => {
    if (!isOpen) {
      setRaw("");
      setDebounced("");
    }
  }, [isOpen]);

  // Debounce 200ms del input → query efectiva.
  useEffect(() => {
    const t = setTimeout(() => setDebounced(raw.trim()), 200);
    return () => clearTimeout(t);
  }, [raw]);

  const enabled = isOpen && debounced.length >= MIN_QUERY;
  const { data, isFetching, error } = useQuery({
    queryKey: ["getCatalogSearch", debounced],
    queryFn: async () => {
      const res = await mcp.get<unknown>("/api/management/search", {
        params: { q: debounced, limit: 30 },
      });
      // Shape no documentado: el backend puede devolver el array directo
      // o envolverlo en `{results}` / `{hits}`. Tomamos lo que aparezca.
      const raw = res.data;
      if (Array.isArray(raw)) return raw as SearchHit[];
      if (raw && typeof raw === "object") {
        const obj = raw as Record<string, unknown>;
        if (Array.isArray(obj.results)) return obj.results as SearchHit[];
        if (Array.isArray(obj.hits)) return obj.hits as SearchHit[];
      }
      return [] as SearchHit[];
    },
    enabled,
    staleTime: 30_000,
  });

  const hits = Array.isArray(data) ? data.filter(Boolean) : [];
  const grouped = groupByKind(hits);

  const handleSelect = (hit: SearchHit) => {
    const meta = metaFor(hit.kind);
    if (meta.dest === "service") {
      navigate(`/catalog?kind=service&open=${encodeURIComponent(hit.scope_id)}`);
      onClose();
      return;
    }
    if (meta.dest === "frontend_project") {
      navigate(
        `/catalog?kind=frontend_project&open=${encodeURIComponent(hit.scope_id)}`,
      );
      onClose();
      return;
    }
    if (meta.dest === "plan") {
      navigate(`/plans?q=${encodeURIComponent(hit.title)}`);
      onClose();
      return;
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="2xl"
      scrollBehavior="inside"
      placement="top"
      backdrop="blur"
    >
      <ModalContent className="max-h-[80vh] flex flex-col overflow-hidden">
        <ModalHeader className="flex-shrink-0 px-4 pt-4 pb-2">
          <Input
            autoFocus
            size="sm"
            variant="bordered"
            placeholder="Buscar en el catálogo (services, FEs, workflows…)"
            startContent={<Search size={16} className="text-default-400" />}
            value={raw}
            onValueChange={setRaw}
            aria-label="Búsqueda en el catálogo"
          />
        </ModalHeader>
        <ModalBody className="overflow-y-auto pt-2 pb-4">
          {!enabled ? (
            <p className="text-default-500 text-sm">
              Escribí al menos {MIN_QUERY} caracteres para buscar.
            </p>
          ) : isFetching ? (
            <Spinner size="sm" label="Buscando…" />
          ) : error ? (
            <ApiErrorMessage error={error} />
          ) : hits.length === 0 ? (
            <p className="text-default-500 text-sm">
              Sin resultados para <code>{debounced}</code>.
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              {grouped.map(({ category, items }) => {
                const meta = metaFor(category);
                return (
                  <section key={category} className="flex flex-col gap-2">
                    <h3 className="text-xs font-semibold text-default-500 uppercase tracking-wide flex items-center gap-2">
                      <meta.Icon size={14} />
                      <span>{meta.label}</span>
                      <span className="text-default-400 normal-case font-normal">
                        ({items.length})
                      </span>
                    </h3>
                    <ul className="flex flex-col gap-1">
                      {items.map((h, i) => (
                        <HitRow
                          key={`${h.kind}:${h.ref}:${i}`}
                          hit={h}
                          onSelect={handleSelect}
                        />
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}

interface HitRowProps {
  hit: SearchHit;
  onSelect: (hit: SearchHit) => void;
}

function HitRow({ hit, onSelect }: HitRowProps) {
  const meta = metaFor(hit.kind);
  const navigable = meta.dest !== null;
  return (
    <li>
      <button
        type="button"
        disabled={!navigable}
        onClick={() => onSelect(hit)}
        title={navigable
          ? undefined
          : `Sin destino en el panel. Tool MCP: ${hit.target_url_hint}`}
        className={
          "w-full text-left flex items-start gap-3 px-3 py-2 rounded-md border border-divider min-h-11 transition " + (
            navigable
              ? "hover:bg-default-50 cursor-pointer"
              : "opacity-60 cursor-not-allowed"
          )
        }
      >
        <span className="flex-1 min-w-0 flex flex-col gap-1">
          <span className="flex items-center gap-2 flex-wrap">
            <span className="text-sm text-foreground font-medium truncate">
              {hit.title}
            </span>
            <Chip size="sm" variant="flat">
              <code className="text-xs">{hit.ref}</code>
            </Chip>
          </span>
          {hit.snippet && (
            <span className="text-xs text-default-500 line-clamp-2">
              {plainSnippet(hit.snippet)}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

interface KindGroup {
  /** Categoría (kind sin sufijo `_doc`) — usada como key del KIND_META. */
  category: string;
  items: SearchHit[];
}

/** Agrupa hits por categoría preservando el orden de aparición (el backend
 *  ya entrega por score desc). */
function groupByKind(hits: SearchHit[]): KindGroup[] {
  const seen = new Map<string, SearchHit[]>();
  for (const h of hits) {
    const key = categoryKey(h.kind);
    const bucket = seen.get(key);
    if (bucket) bucket.push(h);
    else seen.set(key, [h]);
  }
  return Array.from(seen.entries()).map(([category, items]) => ({
    category, items,
  }));
}

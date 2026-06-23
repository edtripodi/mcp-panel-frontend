import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { MarkdownView } from "../../../components/MarkdownView";

export interface BriefViewProps {
  /** "service" | "frontend_project". */
  kind: "service" | "frontend_project";
  slug: string;
}

/** Renderiza el brief markdown del MCP (`/brief/<kind>/<slug>`). El brief
 *  se sirve como text/plain wrapped en `<mcp_session_brief>...</mcp_session_brief>`.
 *  Lo desempaquetamos antes de pasarlo al renderer para que no aparezca el
 *  tag literal en la UI. */
function unwrapBrief(raw: string): string {
  const open = "<mcp_session_brief>";
  const close = "</mcp_session_brief>";
  let s = raw;
  if (s.startsWith(open)) s = s.slice(open.length);
  const endIdx = s.lastIndexOf(close);
  if (endIdx !== -1) s = s.slice(0, endIdx);
  return s.trim();
}

export function BriefView({ kind, slug }: BriefViewProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["getBrief", kind, slug],
    queryFn: async () => {
      const res = await mcp.get<string>(
        `/brief/${kind}/${encodeURIComponent(slug)}`,
        { responseType: "text", transformResponse: (v) => v },
      );
      return typeof res.data === "string" ? res.data : String(res.data);
    },
    staleTime: 30_000,
  });

  if (isLoading) return <Spinner size="sm" label="Cargando brief…" />;
  if (error) return <ApiErrorMessage error={error} />;

  const raw = data ?? "";
  // Si el nginx público no proxyea `/brief/*` al MCP, devuelve el
  // index.html del SPA. Detectamos ese caso para no renderizar el HTML
  // crudo y avisar de la limitación.
  const looksLikeHtmlFallback = /^\s*<!doctype html/i.test(raw)
    || /^\s*<html/i.test(raw);
  if (looksLikeHtmlFallback) {
    return (
      <div className="rounded-md border border-warning-200 bg-warning-50 p-3 space-y-1">
        <p className="text-sm text-warning-700 font-medium">
          Brief no accesible desde el panel.
        </p>
        <p className="text-xs text-default-600">
          El endpoint <code>/brief/{kind}/{"{slug}"}</code> del MCP no está
          expuesto por el proxy público (solo <code>/api/management/*</code>
          {" "}está). Pedile al admin del MCP que lo proxyee para habilitar
          esta vista.
        </p>
      </div>
    );
  }

  const body = unwrapBrief(raw);
  if (!body) {
    return (
      <p className="text-default-500 text-sm">
        El brief de este {kind === "service" ? "service" : "frontend project"} está vacío.
      </p>
    );
  }
  return <MarkdownView source={body} />;
}

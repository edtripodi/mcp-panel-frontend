import { Card, CardBody, CardHeader } from "@heroui/card";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useCallback, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { getRegistryDownloads } from "../../../../api/managementClient";
import type { RegistryDownloadItem } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { DownloadDetailPanel } from "./DownloadDetailPanel";

/** Tab "Descargas" del `/profile`. Catálogo de imágenes descargables (dev
 *  tools tipo `rpimaker`) + minteo de credencial efímera para
 *  `docker pull`. Es la contraparte de la tab "Tokens", que gestiona
 *  credenciales long-lived del docker push.
 *
 *  Layout 2 columnas (`xl:grid-cols-[280px_1fr]`): sidebar con la lista
 *  de tarjetas + panel derecho con la ficha del seleccionado y su guía.
 *  Mobile / tablet apilan.
 *
 *  URL param `?clave=<X>` persiste la selección (bookmarkeable). Sin
 *  match en el catálogo → cae al primer ítem. El panel de detalle vive
 *  su propio estado del token — al cambiar de `clave` la mutation
 *  interna se resetea. */
export function DownloadsSection() {
  const [sp, setSp] = useSearchParams();
  const claveFromUrl = sp.get("clave");

  const catalog = useQuery({
    queryKey: ["getRegistryDownloads"],
    queryFn: getRegistryDownloads,
    staleTime: 60_000,
  });

  const items: RegistryDownloadItem[] = catalog.data?.items ?? [];
  const validClaveFromUrl =
    claveFromUrl && items.some((i) => i.clave === claveFromUrl)
      ? claveFromUrl
      : null;
  const selectedClave = validClaveFromUrl ?? items[0]?.clave ?? null;
  const selected =
    items.find((i) => i.clave === selectedClave) ?? null;

  const setSelected = useCallback(
    (clave: string) => {
      setSp(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("clave", clave);
          return next;
        },
        { replace: true },
      );
    },
    [setSp],
  );

  useEffect(() => {
    if (!claveFromUrl && selectedClave) {
      setSp(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!next.get("clave")) next.set("clave", selectedClave);
          return next;
        },
        { replace: true },
      );
    }
  }, [claveFromUrl, selectedClave, setSp]);

  return (
    <Card shadow="sm">
      <CardHeader className="flex flex-col items-start gap-1">
        <div className="flex items-center gap-2">
          <Download size={18} className="text-default-500" />
          <h2 className="text-base font-semibold text-foreground">
            Descargas del registry
          </h2>
        </div>
        <p className="text-xs text-default-500">
          Herramientas de la workstation (builders, utilidades) publicadas en
          el registry compartido. Elegí una para generar la credencial
          efímera y ver los tres comandos que la bajan.
        </p>
      </CardHeader>
      <CardBody className="gap-4">
        {catalog.isLoading ? (
          <div className="py-6 flex items-center justify-center">
            <Spinner size="sm" label="Cargando descargables…" />
          </div>
        ) : catalog.isError ? (
          <ApiErrorMessage error={catalog.error} />
        ) : items.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-[280px_1fr] gap-4">
            <DownloadsList
              items={items}
              selectedClave={selectedClave}
              onSelect={setSelected}
            />
            {selected ? (
              <DownloadDetailPanel key={selected.clave} item={selected} />
            ) : (
              <div className="text-sm text-default-500">
                Elegí un descargable de la lista.
              </div>
            )}
          </div>
        )}
      </CardBody>
    </Card>
  );
}

interface DownloadsListProps {
  items: RegistryDownloadItem[];
  selectedClave: string | null;
  onSelect: (clave: string) => void;
}

function DownloadsList({ items, selectedClave, onSelect }: DownloadsListProps) {
  return (
    <nav
      aria-label="Descargables disponibles"
      className="flex flex-col gap-2"
    >
      {items.map((item) => {
        const active = item.clave === selectedClave;
        return (
          <button
            key={item.clave}
            type="button"
            onClick={() => onSelect(item.clave)}
            aria-current={active ? "true" : undefined}
            className={
              "text-left rounded-md border p-3 transition min-w-0 " +
              (active
                ? "border-primary bg-primary-50"
                : "border-divider hover:border-default-400 hover:bg-default-100")
            }
          >
            <div className="text-sm font-semibold text-foreground truncate">
              {item.nombre}
            </div>
            <div className="text-xs text-default-500 truncate font-mono mt-0.5">
              {item.imagen}
            </div>
          </button>
        );
      })}
    </nav>
  );
}

function EmptyState() {
  return (
    <div className="rounded-md border border-dashed border-divider p-4 text-center">
      <p className="text-sm text-default-500">
        No hay descargables publicados todavía.
      </p>
      <p className="text-xs text-default-400 mt-1">
        Cuando el catálogo tenga ítems, van a aparecer acá.
      </p>
    </div>
  );
}

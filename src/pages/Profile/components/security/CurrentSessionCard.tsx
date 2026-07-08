import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, MonitorSmartphone, ShieldCheck } from "lucide-react";
import { useAuthApi } from "../../../../auth/useAuthApi";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";

// Shape parcial de `getInformacionSesion`. Los campos `security.*_level` e
// `issued_at` vienen del back del SSO (mismo patrón usado en Boxito).
interface SecurityBlock {
  user_level?: number;
  session_level?: number;
  effective_level?: number;
  session_label?: string;
  session_source?: string;
  issued_at?: string;
}
interface InformacionSesion {
  security?: SecurityBlock;
  device?: {
    friendly_name?: string;
    plataforma?: string;
    estado?: string;
    ultimo_uso?: string;
  };
  fs?: {
    fsid?: string;
    hard_expires_at?: string;
    last_seen?: string;
    session_assurance?: string;
  };
}

export function CurrentSessionCard() {
  const authApi = useAuthApi();
  const sesionQ = useQuery({
    queryKey: ["auth", "getInformacionSesion"],
    queryFn: () => authApi.getInformacionSesion() as Promise<InformacionSesion>,
    staleTime: 60 * 1000,
  });

  const data = sesionQ.data;
  const sec = data?.security;
  const dev = data?.device;
  const fs = data?.fs;

  return (
    <Card shadow="sm">
      <CardHeader className="flex flex-col items-start gap-1">
        <div className="flex items-center gap-2">
          <MonitorSmartphone size={16} className="text-default-500" />
          <h2 className="text-base font-semibold text-foreground">
            Sesión actual
          </h2>
        </div>
        <p className="text-xs text-default-500">
          Datos del token con el que estás autenticado ahora mismo. Útil para
          debuggear el bootstrap SSO cuando algo falla.
        </p>
      </CardHeader>
      <CardBody className="gap-3">
        {sesionQ.isLoading && (
          <div className="flex items-center gap-2 text-default-500">
            <Spinner size="sm" />
            <span className="text-sm">Cargando sesión…</span>
          </div>
        )}
        {sesionQ.error && <ApiErrorMessage error={sesionQ.error} />}

        {data && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {sec?.session_label && (
              <StatRow
                icon={<ShieldCheck size={14} />}
                label="Nivel de sesión"
                value={sec.session_label}
                sub={
                  sec.effective_level !== undefined
                    ? `effective=${sec.effective_level} · session=${sec.session_level ?? "?"} · user=${sec.user_level ?? "?"}`
                    : undefined
                }
              />
            )}
            {sec?.session_source && (
              <StatRow
                icon={<ShieldCheck size={14} />}
                label="Origen"
                value={sec.session_source}
                sub={fs?.session_assurance ? `assurance ${fs.session_assurance}` : undefined}
              />
            )}
            {sec?.issued_at && (
              <StatRow
                icon={<CalendarClock size={14} />}
                label="Emitido"
                value={formatDT(sec.issued_at)}
                sub={fs?.last_seen ? `last seen ${formatDT(fs.last_seen)}` : undefined}
              />
            )}
            {fs?.hard_expires_at && (
              <StatRow
                icon={<CalendarClock size={14} />}
                label="Expira"
                value={formatDT(fs.hard_expires_at)}
              />
            )}
            {dev?.friendly_name && (
              <StatRow
                icon={<MonitorSmartphone size={14} />}
                label="Dispositivo"
                value={dev.friendly_name}
                sub={
                  dev.plataforma || dev.estado
                    ? [dev.plataforma, dev.estado].filter(Boolean).join(" · ")
                    : undefined
                }
                trailing={
                  dev.estado ? (
                    <Chip
                      size="sm"
                      variant="flat"
                      color={dev.estado === "trusted" ? "success" : "default"}
                    >
                      {dev.estado}
                    </Chip>
                  ) : undefined
                }
              />
            )}
          </div>
        )}
      </CardBody>
    </Card>
  );
}

function StatRow({
  icon,
  label,
  value,
  sub,
  trailing,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  trailing?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-2 rounded-md border border-divider p-3">
      <div className="min-w-0 flex-1 flex items-start gap-2">
        <span className="text-default-500 mt-0.5">{icon}</span>
        <div className="min-w-0">
          <p className="text-xs text-default-500">{label}</p>
          <p className="text-sm text-foreground truncate">{value}</p>
          {sub && (
            <p className="text-[11px] text-default-400 truncate">{sub}</p>
          )}
        </div>
      </div>
      {trailing}
    </div>
  );
}

function formatDT(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Argentina/Buenos_Aires",
  });
}

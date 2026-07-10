import { Avatar } from "@heroui/avatar";
import { Button } from "@heroui/button";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Input } from "@heroui/input";
import { Spinner } from "@heroui/spinner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AtSign,
  Check,
  CircleUser,
  Fingerprint,
  Pencil,
  Phone,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { PatchPerfilBody, PerfilUsuario } from "../../../auth/perfilTypes";
import { useAuthApi } from "../../../auth/useAuthApi";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { useWorkspace } from "../../../contexts/WorkspaceContext";

const PERFIL_QK = ["auth", "getPerfilUsuario"] as const;

export function IdentityCard() {
  const authApi = useAuthApi();
  const qc = useQueryClient();
  const { me, isAdmin } = useWorkspace();

  const perfilQ = useQuery({
    queryKey: PERFIL_QK,
    queryFn: () => authApi.getPerfilUsuario() as Promise<PerfilUsuario>,
    staleTime: 5 * 60 * 1000,
  });

  const [editing, setEditing] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");

  useEffect(() => {
    if (!editing && perfilQ.data) {
      setFirstName(perfilQ.data.first_name ?? "");
      setLastName(perfilQ.data.last_name ?? "");
    }
  }, [perfilQ.data, editing]);

  const updateM = useMutation({
    mutationFn: (body: PatchPerfilBody) =>
      authApi.patchActualizarPerfilUsuario(body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: PERFIL_QK });
      setEditing(false);
    },
  });

  const perfil = perfilQ.data;
  const fullName = perfil?.first_name || perfil?.last_name
    ? `${perfil?.first_name ?? ""} ${perfil?.last_name ?? ""}`.trim()
    : me.name ?? "Sin nombre";

  const canSave =
    firstName.trim().length > 0 &&
    lastName.trim().length > 0 &&
    (firstName !== (perfil?.first_name ?? "") ||
      lastName !== (perfil?.last_name ?? ""));

  return (
    <Card shadow="sm">
      <CardHeader className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold text-foreground">
            Identidad
          </h2>
          <p className="text-xs text-default-500">
            Datos personales. El email y teléfono se cambian desde{" "}
            <span className="text-foreground font-medium">Seguridad</span>.
          </p>
        </div>
        {!editing && perfil && (
          <Button
            size="sm"
            variant="flat"
            startContent={<Pencil size={14} />}
            onPress={() => {
              setFirstName(perfil.first_name ?? "");
              setLastName(perfil.last_name ?? "");
              setEditing(true);
            }}
          >
            Editar nombre
          </Button>
        )}
      </CardHeader>

      <CardBody className="gap-4">
        {perfilQ.isLoading && (
          <div className="flex items-center gap-2 text-default-500">
            <Spinner size="sm" />
            <span className="text-sm">Cargando datos del SSO…</span>
          </div>
        )}

        {perfilQ.error && (
          <ApiErrorMessage error={perfilQ.error} />
        )}

        {perfil && (
          <>
            <div className="flex flex-col xl:flex-row xl:items-center gap-4">
              <div className="flex items-center gap-3 xl:shrink-0 xl:max-w-[280px]">
                <Avatar name={fullName} size="lg" />
                <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                  {editing ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <Input
                        label="Nombre"
                        size="sm"
                        value={firstName}
                        onValueChange={setFirstName}
                        isDisabled={updateM.isPending}
                      />
                      <Input
                        label="Apellido"
                        size="sm"
                        value={lastName}
                        onValueChange={setLastName}
                        isDisabled={updateM.isPending}
                      />
                    </div>
                  ) : (
                    <>
                      <p className="text-lg font-semibold text-foreground truncate">
                        {fullName}
                      </p>
                      <p className="text-sm text-default-500 truncate">
                        @{perfil.username}
                      </p>
                    </>
                  )}
                  <div className="flex flex-wrap items-center gap-1 mt-1">
                    {isAdmin && (
                      <Chip size="sm" color="warning" variant="flat">
                        admin
                      </Chip>
                    )}
                    <Chip
                      size="sm"
                      color={me.is_enabled ? "success" : "danger"}
                      variant="flat"
                    >
                      {me.is_enabled ? "Habilitada" : "Deshabilitada"}
                    </Chip>
                    {me.auth_provider && (
                      <Chip size="sm" variant="flat">
                        {me.auth_provider}
                      </Chip>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2 flex-1 min-w-0">
                <InfoRow
                  icon={<Fingerprint size={14} />}
                  label="Username"
                  value={perfil.username || "—"}
                />
                <InfoRow
                  icon={<CircleUser size={14} />}
                  label="Email (MCP)"
                  value={me.email || "—"}
                />
                <InfoRow
                  icon={<AtSign size={14} />}
                  label="Email (SSO)"
                  value={perfil.email_masked || "Sin configurar"}
                  verified={perfil.has_email}
                />
                <InfoRow
                  icon={<Phone size={14} />}
                  label="Teléfono"
                  value={perfil.phone_masked || "Sin configurar"}
                  verified={perfil.has_phone}
                />
              </div>
            </div>

            {editing && (
              <div className="flex flex-col gap-2">
                {updateM.error && (
                  <ApiErrorMessage error={updateM.error} />
                )}
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    size="sm"
                    variant="flat"
                    startContent={<X size={14} />}
                    isDisabled={updateM.isPending}
                    onPress={() => {
                      setFirstName(perfil.first_name ?? "");
                      setLastName(perfil.last_name ?? "");
                      setEditing(false);
                    }}
                  >
                    Cancelar
                  </Button>
                  <Button
                    size="sm"
                    color="primary"
                    startContent={<Check size={14} />}
                    isLoading={updateM.isPending}
                    isDisabled={!canSave}
                    onPress={() =>
                      updateM.mutate({
                        first_name: firstName.trim(),
                        last_name: lastName.trim(),
                      })
                    }
                  >
                    Guardar
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </CardBody>
    </Card>
  );
}

function InfoRow({
  icon,
  label,
  value,
  hint,
  verified,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
  verified?: boolean;
}) {
  return (
    <div className="flex items-start gap-2 rounded-md border border-divider px-2.5 py-2">
      <span className="text-default-500 mt-0.5 shrink-0">{icon}</span>
      <div className="flex flex-col gap-0.5 min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="text-[11px] text-default-500 truncate">{label}</p>
          {verified === true && (
            <span
              className="inline-flex items-center text-success shrink-0"
              title="Verificado"
            >
              <ShieldCheck size={10} />
            </span>
          )}
          {verified === false && (
            <span
              className="text-[10px] text-warning shrink-0"
              title="Sin verificar"
            >
              !
            </span>
          )}
        </div>
        <p className="text-sm text-foreground truncate">{value}</p>
        {hint && <p className="text-[11px] text-default-400 truncate">{hint}</p>}
      </div>
    </div>
  );
}

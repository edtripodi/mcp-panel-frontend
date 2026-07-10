import { Button } from "@heroui/button";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Divider } from "@heroui/divider";
import { Input } from "@heroui/input";
import { Spinner } from "@heroui/spinner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  KeyRound,
  Mail,
  MessageCircle,
  Pencil,
  ShieldCheck,
  X,
} from "lucide-react";
import { useState } from "react";
import type { PerfilUsuario } from "../../../../auth/perfilTypes";
import { useAuthApi } from "../../../../auth/useAuthApi";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { PasswordChangeModal } from "./PasswordChangeModal";

type Channel = "email" | "whatsapp";
type WizardPhase = "idle" | "entering" | "verifying" | "success";

interface StepupTicket {
  ticket_id: string;
  challenge?: { sent_to?: string };
}

const PERFIL_QK = ["auth", "getPerfilUsuario"] as const;

export function ContactVerificationCard() {
  const authApi = useAuthApi();
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const perfilQ = useQuery({
    queryKey: PERFIL_QK,
    queryFn: () => authApi.getPerfilUsuario() as Promise<PerfilUsuario>,
    staleTime: 5 * 60 * 1000,
  });

  return (
    <Card shadow="sm">
      <CardHeader className="flex flex-col items-start gap-2">
        <div className="w-full flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck size={16} className="text-default-500" />
            <h2 className="text-base font-semibold text-foreground">
              Contacto verificado
            </h2>
          </div>
          <Button
            size="sm"
            variant="flat"
            startContent={<KeyRound size={14} />}
            onPress={() => setPwModalOpen(true)}
          >
            Cambiar contraseña
          </Button>
        </div>
        <p className="text-xs text-default-500">
          Verificar tu email y WhatsApp activa 2FA por esos canales.
        </p>
      </CardHeader>
      <CardBody className="gap-4">
        {perfilQ.isLoading && (
          <div className="flex items-center gap-2 text-default-500">
            <Spinner size="sm" />
            <span className="text-sm">Cargando…</span>
          </div>
        )}
        {perfilQ.error && <ApiErrorMessage error={perfilQ.error} />}
        {perfilQ.data && (
          <>
            <ChannelWizard
              channel="email"
              current={perfilQ.data.email_masked}
              verified={perfilQ.data.has_email}
            />
            <Divider />
            <ChannelWizard
              channel="whatsapp"
              current={perfilQ.data.phone_masked}
              verified={perfilQ.data.has_phone}
            />
          </>
        )}
      </CardBody>
      <PasswordChangeModal
        isOpen={pwModalOpen}
        onClose={() => setPwModalOpen(false)}
      />
    </Card>
  );
}

function ChannelWizard({
  channel,
  current,
  verified,
}: {
  channel: Channel;
  current: string;
  verified: boolean;
}) {
  const authApi = useAuthApi();
  const qc = useQueryClient();

  const [phase, setPhase] = useState<WizardPhase>("idle");
  const [destination, setDestination] = useState("");
  const [confirmDestination, setConfirmDestination] = useState("");
  const [code, setCode] = useState("");
  const [ticket, setTicket] = useState<StepupTicket | null>(null);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const sendM = useMutation({
    mutationFn: (dest: string) =>
      authApi.postEnviarCodigoStepup({
        channel,
        destination: dest,
        replace: true,
      }) as Promise<StepupTicket>,
    onSuccess: (data) => {
      setTicket(data);
      setPhase("verifying");
      setCode("");
    },
  });

  const verifyM = useMutation({
    mutationFn: (payload: { ticket_id: string; code: string }) =>
      authApi.postConfigurar2FA(payload) as Promise<{ need_refresh_token?: boolean }>,
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: PERFIL_QK });
      setNeedsRefresh(!!data?.need_refresh_token);
      setPhase("success");
      setDestination("");
      setConfirmDestination("");
      setCode("");
      setTicket(null);
    },
  });

  const reset = () => {
    setPhase("idle");
    setDestination("");
    setConfirmDestination("");
    setCode("");
    setTicket(null);
    setNeedsRefresh(false);
    setLocalError(null);
    sendM.reset();
    verifyM.reset();
  };

  const backToEditing = () => {
    setPhase("entering");
    setCode("");
    setTicket(null);
    sendM.reset();
    verifyM.reset();
  };

  const isEmail = channel === "email";
  const Icon = isEmail ? Mail : MessageCircle;
  const title = isEmail ? "Email" : "WhatsApp";
  const inputType = isEmail ? "email" : "tel";
  const placeholder = isEmail ? "usuario@dominio.com" : "+54 9 11 1234-5678";

  const validate = (value: string): string | null => {
    if (!value) return `Ingresá tu ${title.toLowerCase()}.`;
    if (isEmail) {
      const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
      if (!ok) return "Formato de email inválido.";
    } else {
      const digits = value.replace(/[^\d]/g, "");
      if (digits.length < 8) return "Número demasiado corto.";
    }
    return null;
  };

  const handleSendCode = () => {
    const errDest = validate(destination);
    if (errDest) {
      sendM.reset();
      setLocalError(errDest);
      return;
    }
    if (destination !== confirmDestination) {
      setLocalError(`Los ${title.toLowerCase()}s no coinciden.`);
      return;
    }
    setLocalError(null);
    sendM.mutate(destination);
  };

  const busy = sendM.isPending || verifyM.isPending;

  return (
    <section className="flex flex-col gap-2">
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          <Icon size={16} className="text-default-500 mt-0.5 shrink-0" />
          <div className="min-w-0 flex-1">
            {phase === "idle" && (
              <>
                <p className="text-sm font-medium text-foreground">{title}</p>
                <p className="text-xs text-default-500 truncate">
                  {current || "Sin configurar"}
                </p>
              </>
            )}
            {phase === "entering" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Input
                  size="sm"
                  label={`Nuevo ${title.toLowerCase()}`}
                  type={inputType}
                  value={destination}
                  onValueChange={(v) => {
                    setDestination(v);
                    setLocalError(null);
                  }}
                  placeholder={placeholder}
                  isDisabled={busy}
                />
                <Input
                  size="sm"
                  label={`Confirmar ${title.toLowerCase()}`}
                  type={inputType}
                  value={confirmDestination}
                  onValueChange={(v) => {
                    setConfirmDestination(v);
                    setLocalError(null);
                  }}
                  placeholder={placeholder}
                  isDisabled={busy}
                />
              </div>
            )}
            {phase === "verifying" && ticket && (
              <Input
                size="sm"
                label="Código"
                value={code}
                onValueChange={(v) => setCode(v.replace(/[^\d]/g, "").slice(0, 6))}
                placeholder="123456"
                inputMode="numeric"
                maxLength={6}
                isDisabled={busy}
                classNames={{ input: "tracking-widest text-center" }}
              />
            )}
            {phase === "success" && (
              <>
                <p className="text-sm font-medium text-foreground">{title}</p>
                <p className="text-xs text-success-600 truncate flex items-center gap-1">
                  <Check size={12} />
                  Verificado correctamente
                </p>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {phase === "idle" && (
            <Chip
              size="sm"
              color={verified ? "success" : "warning"}
              variant="flat"
            >
              {verified ? "Verificado" : "Sin verificar"}
            </Chip>
          )}
          {phase === "idle" && (
            <Button
              isIconOnly
              size="sm"
              variant="flat"
              onPress={() => setPhase("entering")}
              aria-label={`Editar ${title.toLowerCase()}`}
              title="Editar"
            >
              <Pencil size={14} />
            </Button>
          )}
          {phase === "entering" && (
            <>
              <Button
                isIconOnly
                size="sm"
                variant="light"
                onPress={reset}
                isDisabled={sendM.isPending}
                aria-label="Cancelar edición"
                title="Cancelar"
              >
                <X size={16} />
              </Button>
              <Button
                size="sm"
                color="primary"
                isLoading={sendM.isPending}
                isDisabled={!destination || !confirmDestination}
                onPress={handleSendCode}
              >
                Enviar código
              </Button>
            </>
          )}
          {phase === "verifying" && (
            <>
              <Button
                isIconOnly
                size="sm"
                variant="light"
                onPress={backToEditing}
                isDisabled={busy}
                aria-label="Volver a editar"
                title="Volver"
              >
                <X size={16} />
              </Button>
              <Button
                size="sm"
                color="primary"
                isLoading={verifyM.isPending}
                isDisabled={code.length !== 6}
                onPress={() =>
                  ticket &&
                  verifyM.mutate({ ticket_id: ticket.ticket_id, code })
                }
              >
                Verificar
              </Button>
            </>
          )}
          {phase === "success" && (
            <Button size="sm" variant="flat" onPress={reset}>
              Listo
            </Button>
          )}
        </div>
      </header>

      {phase === "entering" && (localError || sendM.error) && (
        <div className="flex flex-col gap-1">
          {localError && (
            <div className="text-xs text-danger">{localError}</div>
          )}
          {sendM.error && <ApiErrorMessage error={sendM.error} />}
        </div>
      )}

      {phase === "verifying" && ticket && (
        <div className="flex flex-col gap-1">
          <p className="text-[11px] text-default-500">
            Código de 6 dígitos enviado a{" "}
            <span className="text-foreground font-medium">
              {ticket.challenge?.sent_to ?? destination}
            </span>
            .
          </p>
          {verifyM.error && <ApiErrorMessage error={verifyM.error} />}
        </div>
      )}

      {phase === "success" && needsRefresh && (
        <div className="rounded-md bg-warning-50 border border-warning-200 p-2 text-xs text-warning-700">
          El servidor pidió refrescar tu sesión. Cerrá sesión y volvé a
          entrar para que se apliquen los cambios de tokens.
        </div>
      )}
    </section>
  );
}

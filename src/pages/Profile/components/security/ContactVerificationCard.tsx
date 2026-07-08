import { Button } from "@heroui/button";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Divider } from "@heroui/divider";
import { Input } from "@heroui/input";
import { Spinner } from "@heroui/spinner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  Mail,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import type { PerfilUsuario } from "../../../../auth/perfilTypes";
import { useAuthApi } from "../../../../auth/useAuthApi";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";

type Channel = "email" | "whatsapp";
type WizardPhase = "idle" | "entering" | "verifying" | "success";

interface StepupTicket {
  ticket_id: string;
  challenge?: { sent_to?: string };
}

const PERFIL_QK = ["auth", "getPerfilUsuario"] as const;

export function ContactVerificationCard() {
  const authApi = useAuthApi();
  const perfilQ = useQuery({
    queryKey: PERFIL_QK,
    queryFn: () => authApi.getPerfilUsuario() as Promise<PerfilUsuario>,
    staleTime: 5 * 60 * 1000,
  });

  return (
    <Card shadow="sm">
      <CardHeader className="flex flex-col items-start gap-1">
        <div className="flex items-center gap-2">
          <ShieldCheck size={16} className="text-default-500" />
          <h2 className="text-base font-semibold text-foreground">
            Contacto verificado
          </h2>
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
    sendM.reset();
    verifyM.reset();
  };

  const isEmail = channel === "email";
  const Icon = isEmail ? Mail : MessageCircle;
  const title = isEmail ? "Email" : "WhatsApp";
  const inputType = isEmail ? "email" : "tel";
  const placeholder = isEmail ? "usuario@dominio.com" : "+54 9 11 1234-5678";
  const hint = isEmail
    ? "Te enviamos un código al email."
    : "Te enviamos un código por WhatsApp al número.";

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
    <section className="flex flex-col gap-3">
      <header className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <Icon size={16} className="text-default-500 mt-0.5" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">{title}</p>
            <p className="text-xs text-default-500 truncate">
              {current || "Sin configurar"}
            </p>
          </div>
        </div>
        <Chip
          size="sm"
          color={verified ? "success" : "warning"}
          variant="flat"
        >
          {verified ? "Verificado" : "Sin verificar"}
        </Chip>
      </header>

      {phase === "idle" && (
        <div className="flex justify-end">
          <Button size="sm" variant="flat" onPress={() => setPhase("entering")}>
            {verified ? `Cambiar ${title.toLowerCase()}` : `Configurar ${title.toLowerCase()}`}
          </Button>
        </div>
      )}

      {phase === "entering" && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-default-500">{hint}</p>
          <Input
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
          {localError && (
            <div className="text-xs text-danger">{localError}</div>
          )}
          {sendM.error && <ApiErrorMessage error={sendM.error} />}
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              variant="flat"
              startContent={<ArrowLeft size={14} />}
              onPress={reset}
              isDisabled={busy}
            >
              Cancelar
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
          </div>
        </div>
      )}

      {phase === "verifying" && ticket && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-default-500">
            Ingresá el código de 6 dígitos enviado a{" "}
            <span className="text-foreground font-medium">
              {ticket.challenge?.sent_to ?? destination}
            </span>
            .
          </p>
          <Input
            label="Código"
            value={code}
            onValueChange={(v) => setCode(v.replace(/[^\d]/g, "").slice(0, 6))}
            placeholder="123456"
            inputMode="numeric"
            maxLength={6}
            isDisabled={busy}
            classNames={{ input: "tracking-widest text-center" }}
          />
          {verifyM.error && <ApiErrorMessage error={verifyM.error} />}
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              variant="flat"
              startContent={<ArrowLeft size={14} />}
              onPress={reset}
              isDisabled={busy}
            >
              Cancelar
            </Button>
            <Button
              size="sm"
              color="primary"
              isLoading={verifyM.isPending}
              isDisabled={code.length !== 6}
              onPress={() => verifyM.mutate({ ticket_id: ticket.ticket_id, code })}
            >
              Verificar
            </Button>
          </div>
        </div>
      )}

      {phase === "success" && (
        <div className="flex flex-col gap-2">
          <div className="rounded-md bg-success-50 border border-success-200 p-2 text-xs text-success-700 flex items-center gap-2">
            <Check size={14} />
            {title} verificado correctamente.
          </div>
          {needsRefresh && (
            <div className="rounded-md bg-warning-50 border border-warning-200 p-2 text-xs text-warning-700">
              El servidor pidió refrescar tu sesión. Cerrá sesión y volvé a
              entrar para que se apliquen los cambios de tokens.
            </div>
          )}
          <div className="flex justify-end">
            <Button size="sm" variant="flat" onPress={reset}>
              Listo
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

import { Button } from "@heroui/button";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Input } from "@heroui/input";
import { useMutation } from "@tanstack/react-query";
import { Check, Eye, EyeOff, KeyRound, RefreshCw } from "lucide-react";
import { useState } from "react";
import { useAuthApi } from "../../../../auth/useAuthApi";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";

const PW_MIN_LENGTH = 12;

function validatePassword(pw: string): string | null {
  if (pw.length < PW_MIN_LENGTH) {
    return `Mínimo ${PW_MIN_LENGTH} caracteres.`;
  }
  if (!/[A-Z]/.test(pw)) return "Al menos una mayúscula.";
  if (!/[a-z]/.test(pw)) return "Al menos una minúscula.";
  if (!/\d/.test(pw)) return "Al menos un número.";
  if (!/[!@#$%^&*]/.test(pw)) return "Al menos un caracter especial (!@#$%^&*).";
  return null;
}

function generatePassword(length = 16): string {
  const lower = "abcdefghijklmnopqrstuvwxyz";
  const upper = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const nums = "0123456789";
  const special = "!@#$%^&*";
  const pick = (s: string) => s[Math.floor(Math.random() * s.length)];
  let pw =
    pick(lower) + pick(upper) + pick(nums) + pick(special);
  const all = lower + upper + nums + special;
  for (let i = pw.length; i < length; i++) pw += pick(all);
  return pw.split("").sort(() => Math.random() - 0.5).join("");
}

export function PasswordCard() {
  const authApi = useAuthApi();
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const changeM = useMutation({
    mutationFn: (password: string) => authApi.patchCambiarPassword({ password }),
    onSuccess: () => {
      setPw("");
      setConfirm("");
      setSuccess(true);
    },
  });

  const handleGenerate = async () => {
    const generated = generatePassword(16);
    setPw(generated);
    setConfirm(generated);
    setLocalError(null);
    setShow(true);
    setShowConfirm(true);
    try {
      await navigator.clipboard.writeText(generated);
    } catch {
      // silencioso — el user puede copiar manualmente.
    }
  };

  const handleSubmit = () => {
    setSuccess(false);
    const err = validatePassword(pw);
    if (err) {
      setLocalError(err);
      return;
    }
    if (pw !== confirm) {
      setLocalError("Las contraseñas no coinciden.");
      return;
    }
    setLocalError(null);
    changeM.mutate(pw);
  };

  return (
    <Card shadow="sm">
      <CardHeader className="flex flex-col items-start gap-1">
        <div className="flex items-center gap-2">
          <KeyRound size={16} className="text-default-500" />
          <h2 className="text-base font-semibold text-foreground">Contraseña</h2>
        </div>
        <p className="text-xs text-default-500">
          Mínimo {PW_MIN_LENGTH} caracteres con mayúscula, minúscula, número y
          especial (!@#$%^&*).
        </p>
      </CardHeader>
      <CardBody className="gap-3">
        <div className="rounded-md bg-warning-50 border border-warning-200 p-3 text-xs text-warning-700">
          Cambiar la contraseña puede invalidar tus otras sesiones activas.
        </div>

        <Input
          label="Nueva contraseña"
          type={show ? "text" : "password"}
          value={pw}
          onValueChange={(v) => {
            setPw(v);
            setLocalError(null);
            setSuccess(false);
          }}
          isDisabled={changeM.isPending}
          endContent={
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleGenerate}
                className="text-default-500 hover:text-primary transition-colors"
                title="Generar y copiar"
              >
                <RefreshCw size={16} />
              </button>
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                className="text-default-500 hover:text-default-700 transition-colors"
                title={show ? "Ocultar" : "Mostrar"}
              >
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          }
        />

        <Input
          label="Confirmar nueva contraseña"
          type={showConfirm ? "text" : "password"}
          value={confirm}
          onValueChange={(v) => {
            setConfirm(v);
            setLocalError(null);
            setSuccess(false);
          }}
          isDisabled={changeM.isPending}
          endContent={
            <button
              type="button"
              onClick={() => setShowConfirm((s) => !s)}
              className="text-default-500 hover:text-default-700 transition-colors"
            >
              {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          }
        />

        {localError && (
          <div className="text-xs text-danger">{localError}</div>
        )}
        {changeM.error && <ApiErrorMessage error={changeM.error} />}

        {success && (
          <div className="rounded-md bg-success-50 border border-success-200 p-2 text-xs text-success-700 flex items-center gap-2">
            <Check size={14} />
            Contraseña actualizada.
          </div>
        )}

        <div className="flex justify-end">
          <Button
            color="primary"
            size="sm"
            isLoading={changeM.isPending}
            isDisabled={!pw || !confirm}
            onPress={handleSubmit}
          >
            Guardar contraseña
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}

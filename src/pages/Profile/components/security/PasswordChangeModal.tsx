import { Button } from "@heroui/button";
import { Input } from "@heroui/input";
import {
  Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
} from "@heroui/modal";
import { useMutation } from "@tanstack/react-query";
import { Check, Eye, EyeOff, RefreshCw } from "lucide-react";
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

export interface PasswordChangeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function PasswordChangeModal({
  isOpen, onClose,
}: PasswordChangeModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      scrollBehavior="inside"
    >
      <ModalContent className="max-h-[90vh] flex flex-col overflow-hidden">
        {isOpen && <PasswordChangeForm onClose={onClose} />}
      </ModalContent>
    </Modal>
  );
}

function PasswordChangeForm({ onClose }: { onClose: () => void }) {
  const authApi = useAuthApi();
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [copied, setCopied] = useState(false);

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
    setCopied(false);
    try {
      await navigator.clipboard.writeText(generated);
      setCopied(true);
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
    <>
      <ModalHeader className="flex flex-col gap-1">
        <span>Cambiar contraseña</span>
        <span className="text-xs text-default-500 font-normal">
          Mínimo {PW_MIN_LENGTH} caracteres con mayúscula, minúscula, número y
          especial (!@#$%^&*). Podés usar el botón{" "}
          <RefreshCw size={12} className="inline align-text-bottom" /> para
          generar una segura y copiarla al portapapeles.
        </span>
      </ModalHeader>
      <ModalBody className="gap-3">
        <div className="rounded-md bg-warning-50 border border-warning-200 p-3 text-xs text-warning-700">
          Al cambiar la contraseña se pueden invalidar tus otras sesiones
          activas. Vas a tener que volver a iniciar sesión en los otros
          dispositivos.
        </div>

        <Input
          label="Nueva contraseña"
          type={show ? "text" : "password"}
          value={pw}
          onValueChange={(v) => {
            setPw(v);
            setLocalError(null);
            setSuccess(false);
            setCopied(false);
          }}
          isDisabled={changeM.isPending}
          description="Recomendado: usá un password manager. Si generás automática, queda copiada al portapapeles."
          endContent={
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleGenerate}
                className="text-default-500 hover:text-primary transition-colors"
                title="Generar segura y copiar"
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
          description="Repetí exactamente la misma contraseña para evitar quedar sin acceso."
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

        {copied && !success && (
          <div className="text-xs text-primary-600 flex items-center gap-1">
            <Check size={12} /> Contraseña copiada al portapapeles.
          </div>
        )}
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
      </ModalBody>
      <ModalFooter>
        <Button
          size="sm"
          variant="light"
          onPress={onClose}
          isDisabled={changeM.isPending}
        >
          {success ? "Cerrar" : "Cancelar"}
        </Button>
        {!success && (
          <Button
            color="primary"
            size="sm"
            isLoading={changeM.isPending}
            isDisabled={!pw || !confirm}
            onPress={handleSubmit}
          >
            Guardar contraseña
          </Button>
        )}
      </ModalFooter>
    </>
  );
}

import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Eye, EyeOff, ShieldAlert } from "lucide-react";
import { useState } from "react";
import type { RegistryDownloadStep } from "../../../../api/types";
import { CodeBlockWithCopy } from "../../../../components/CodeBlockWithCopy";
import { CopyButton } from "../../../../components/CopyButton";

export interface StepListProps {
  pasos: RegistryDownloadStep[];
}

/** Render de la secuencia de comandos que devuelve el mint. Los pasos con
 *  `sensible: true` van con `<SensitiveCodeBlock>` — enmascarado por default
 *  y con toggle "revelar". El resto va con el `<CodeBlockWithCopy>` estándar
 *  (mismo componente que usa la guía de push). */
export function StepList({ pasos }: StepListProps) {
  return (
    <ol className="flex flex-col gap-4 list-none pl-0">
      {pasos.map((paso, i) => (
        <StepItem key={i} n={i + 1} paso={paso} />
      ))}
    </ol>
  );
}

function StepItem({ n, paso }: { n: number; paso: RegistryDownloadStep }) {
  const title = paso.titulo ?? deriveTitle(paso.comando, n);
  return (
    <li className="space-y-2">
      <div className="flex items-center gap-2">
        <span
          className="flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-semibold flex-shrink-0 bg-primary-100 text-primary-700 border border-primary-200"
          aria-label={`Paso ${n}`}
        >
          {n}
        </span>
        <h4 className="text-sm font-semibold text-foreground">{title}</h4>
        {paso.sensible && (
          <Chip
            size="sm"
            variant="flat"
            color="warning"
            startContent={<ShieldAlert size={11} className="ml-0.5" />}
            classNames={{ content: "text-[10px] font-medium" }}
          >
            sensible
          </Chip>
        )}
      </div>
      <div className="pl-7">
        {paso.sensible ? (
          <SensitiveCodeBlock cmd={paso.comando} />
        ) : (
          <CodeBlockWithCopy
            cmd={paso.comando}
            ariaLabel={`Copiar comando del paso ${n}`}
          />
        )}
      </div>
    </li>
  );
}

/** Bloque `<pre>` para un comando con token embebido. El comando visible
 *  aparece enmascarado por default (el token entre comillas simples se
 *  reemplaza por bullets); un botón "revelar" lo muestra en claro. El
 *  clipboard SIEMPRE recibe el comando real, revelado o no. */
function SensitiveCodeBlock({ cmd }: { cmd: string }) {
  const [revealed, setRevealed] = useState(false);
  const displayed = revealed ? cmd : maskCommand(cmd);
  return (
    <div className="relative rounded-md border border-warning-200 bg-warning-50/50">
      <pre className="text-xs text-foreground font-mono px-3 py-2.5 pr-24 overflow-x-auto whitespace-pre-wrap break-all">
        {displayed}
      </pre>
      <div className="absolute top-1 right-1 flex gap-1">
        <Button
          size="sm"
          variant="light"
          isIconOnly
          aria-label={revealed ? "Ocultar el token" : "Revelar el token"}
          onPress={() => setRevealed((v) => !v)}
        >
          {revealed ? <EyeOff size={14} /> : <Eye size={14} />}
        </Button>
        <CopyButton
          text={cmd}
          ariaLabel="Copiar comando con el token en claro"
          variant="light"
        />
      </div>
    </div>
  );
}

const MASK = "•".repeat(24);

/** Enmascara el token dentro del comando. Regla: si hay contenido entre
 *  comillas simples (`echo '<token>' | ...`), reemplaza el interior por
 *  bullets. Si no matchea, fallback: deja sólo la primera palabra visible
 *  y enmascara el resto — más seguro tener un display roto que filtrar
 *  el token. */
function maskCommand(cmd: string): string {
  const quoted = cmd.replace(/'[^']+'/g, `'${MASK}'`);
  if (quoted !== cmd) return quoted;
  return cmd.replace(/^(\S+)(\s+)(.+)$/s, `$1$2${MASK}`);
}

const TITLE_HINTS: Array<[RegExp, string]> = [
  [/docker\s+login/i, "Entrar al registry"],
  [/docker\s+pull/i, "Bajar la imagen"],
  [/docker\s+run/i, "Levantar el contenedor"],
];

function deriveTitle(cmd: string, n: number): string {
  for (const [rx, hint] of TITLE_HINTS) {
    if (rx.test(cmd)) return hint;
  }
  return `Paso ${n}`;
}

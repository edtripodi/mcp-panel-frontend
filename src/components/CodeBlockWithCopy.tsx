import { CopyButton } from "./CopyButton";

export interface CodeBlockWithCopyProps {
  cmd: string;
  ariaLabel?: string;
}

/** Bloque `<pre>` para comandos shell con botón "copy" en la esquina.
 *  Feedback visual de "copiado" delegado en `CopyButton`. Se reusa entre
 *  la guía de push (`FeRegistryPushGuide` de infra) y la de descargas
 *  (`DownloadDetailPanel` de profile). */
export function CodeBlockWithCopy({ cmd, ariaLabel }: CodeBlockWithCopyProps) {
  return (
    <div className="relative rounded-md border border-divider bg-content2">
      <pre className="text-xs text-foreground font-mono px-3 py-2.5 pr-12 overflow-x-auto whitespace-pre-wrap break-all">
        {cmd}
      </pre>
      <div className="absolute top-1 right-1">
        <CopyButton
          text={cmd}
          ariaLabel={ariaLabel ?? "Copiar comando"}
          variant="light"
        />
      </div>
    </div>
  );
}

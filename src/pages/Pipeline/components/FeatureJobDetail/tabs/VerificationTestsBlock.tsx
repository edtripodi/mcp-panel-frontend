export interface VerificationTestsBlockProps {
  tests: string[];
}

/** Bloque de comandos de test ejecutados por el validator — solo lectura,
 *  monospace, útil para replicar localmente. */
export function VerificationTestsBlock({ tests }: VerificationTestsBlockProps) {
  if (tests.length === 0) return null;
  return (
    <div className="space-y-1">
      <div className="text-xs font-semibold text-default-500 uppercase">
        Tests ejecutados ({tests.length})
      </div>
      <div className="rounded-md border border-divider bg-default-50 p-2 space-y-1 font-mono text-xs text-default-700">
        {tests.map((t, i) => (
          <div key={i} className="whitespace-pre-wrap break-all">{t}</div>
        ))}
      </div>
    </div>
  );
}

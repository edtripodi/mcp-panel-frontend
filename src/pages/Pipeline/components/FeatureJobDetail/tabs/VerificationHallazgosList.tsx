export interface VerificationHallazgosListProps {
  hallazgos: string[];
}

/** Lista simple de findings — el validator los emite como strings de una
 *  línea con contexto. Los renderizamos como bullets planos. */
export function VerificationHallazgosList({
  hallazgos,
}: VerificationHallazgosListProps) {
  if (hallazgos.length === 0) return null;
  return (
    <div className="space-y-1">
      <div className="text-xs font-semibold text-default-500 uppercase">
        Hallazgos ({hallazgos.length})
      </div>
      <ul className="list-disc list-inside space-y-1 text-xs text-default-700 pl-1">
        {hallazgos.map((h, i) => (
          <li key={i} className="leading-relaxed">{h}</li>
        ))}
      </ul>
    </div>
  );
}

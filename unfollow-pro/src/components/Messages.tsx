"use client";

interface Props {
  errors: string[];
  warnings: string[];
  onDismiss: () => void;
}

export function Messages({ errors, warnings, onDismiss }: Props) {
  if (!errors.length && !warnings.length) return null;
  return (
    <div className="space-y-2 [overflow-wrap:anywhere]" role="status" aria-live="polite">
      {errors.length > 0 && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">
          <ul className="list-inside list-disc space-y-1">
            {errors.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      {warnings.length > 0 && (
        <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-100">
          <ul className="list-inside list-disc space-y-1">
            {warnings.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      <button type="button" onClick={onDismiss} className="text-xs text-muted hover:text-white">
        Limpar mensagens
      </button>
    </div>
  );
}

export function HowToExport() {
  const steps = [
    "No app do Instagram, abra Configurações → Central de Contas → Suas informações e permissões.",
    "Toque em Baixar suas informações e escolha a conta.",
    "Selecione apenas “Seguidores e seguindo”, formato JSON (HTML também funciona).",
    "Quando o Instagram avisar que o arquivo está pronto, baixe o .zip e envie aqui.",
  ];
  return (
    <details className="group rounded-2xl border border-line bg-panel p-4 sm:p-5">
      <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium">
        Como obter os arquivos oficiais do Instagram
        <span className="text-muted transition group-open:rotate-45">+</span>
      </summary>
      <ol className="mt-4 space-y-2 text-sm text-muted">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs text-accent">
              {i + 1}
            </span>
            {s}
          </li>
        ))}
      </ol>
      <p className="mt-4 text-xs text-muted">
        Os nomes dos menus podem variar conforme a versão do app. O UNFOLLOW PRO nunca pede sua senha.
      </p>
    </details>
  );
}

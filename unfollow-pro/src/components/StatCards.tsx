const nf = new Intl.NumberFormat("pt-BR");

interface Props {
  followers: number;
  following: number;
  notFollowingBack: number;
}

export function StatCards({ followers, following, notFollowingBack }: Props) {
  const items = [
    { label: "Seguidores", value: followers, highlight: false },
    { label: "Seguindo", value: following, highlight: false },
    { label: "Não seguem de volta", value: notFollowingBack, highlight: true },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {items.map((it) => (
        <div
          key={it.label}
          className={`rounded-2xl border p-5 ${
            it.highlight ? "border-accent/40 bg-accent-soft" : "border-line bg-panel"
          }`}
        >
          <p className={`text-sm ${it.highlight ? "text-accent" : "text-muted"}`}>{it.label}</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums sm:text-4xl">{nf.format(it.value)}</p>
        </div>
      ))}
    </div>
  );
}

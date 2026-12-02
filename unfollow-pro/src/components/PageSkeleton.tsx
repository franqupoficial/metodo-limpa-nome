export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando" className="animate-pulse space-y-4">
      <div className="h-8 w-64 rounded-lg bg-white/5" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-28 rounded-2xl bg-white/5" />)}
      </div>
      <div className="h-64 rounded-2xl bg-white/5" />
    </div>
  );
}

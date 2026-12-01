export default function Loading() {
  return (
    <div className="container-koma py-14" role="status" aria-label="Cargando">
      <div className="h-10 w-2/3 animate-pulse rounded-full bg-koma-line" />
      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="aspect-[4/3] animate-pulse rounded-card bg-koma-line" />
        ))}
      </div>
      <span className="sr-only">Cargando…</span>
    </div>
  );
}

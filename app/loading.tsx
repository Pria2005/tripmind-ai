export default function Loading() {
  return (
    <div className="container-page py-24" aria-busy="true" aria-label="Loading">
      <div className="h-4 w-24 animate-pulse rounded bg-paper-300/70" />
      <div className="mt-4 h-14 w-2/3 max-w-xl animate-pulse rounded-xl bg-paper-300/60" />
      <div className="mt-10 grid gap-6 sm:grid-cols-3">
        {[0, 1, 2].map((i) => <div key={i} className="h-56 animate-pulse rounded-3xl bg-paper-200/70" />)}
      </div>
    </div>
  );
}

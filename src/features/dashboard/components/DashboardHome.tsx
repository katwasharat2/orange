export function DashboardHome({ name }: { name: string }) {
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
      <p className="mt-2 text-muted">Welcome, {name}.</p>

      <section
        aria-labelledby="workspace-heading"
        className="mt-7 rounded-xl border border-border bg-card p-6 sm:p-8"
      >
        <h2 id="workspace-heading" className="text-lg font-semibold">
          Candidate workspace
        </h2>
        <p className="mt-2 max-w-prose text-sm leading-6 text-muted">
          Candidate processing will be available in a future release.
        </p>
      </section>
    </>
  );
}

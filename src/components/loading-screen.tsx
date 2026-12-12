export function LoadingScreen({ label }: { label: string }) {
  return <main className="mingle-loading-screen">
    <div className="mingle-loading-card" role="status">
      <strong className="mingle-loading-brand">mingle<span aria-hidden="true" /></strong>
      <span>{label}</span>
      <span className="mingle-loading-dots" aria-hidden="true"><i /><i /><i /></span>
    </div>
  </main>
}

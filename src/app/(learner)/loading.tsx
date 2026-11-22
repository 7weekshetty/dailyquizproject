export default function Loading() {
  return (
    <div role="status" aria-label="Loading">
      <div className="skeleton title" style={{ marginBottom: 24 }} />
      <div className="skeleton" style={{ minHeight: 150, marginBottom: 24 }} />
      <div className="grid cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="skeleton" />
        ))}
      </div>
    </div>
  );
}

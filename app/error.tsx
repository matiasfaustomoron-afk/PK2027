'use client'

export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <main style={{ display: 'grid', placeItems: 'center', minHeight: '60vh' }}>
      <div style={{ textAlign: 'center' }}>
        <h2 style={{ fontSize: 18, fontWeight: 600 }}>Algo salió mal</h2>
        <p style={{ opacity: 0.7, fontSize: 14, margin: '8px 0' }}>{error.message}</p>
        <button onClick={reset} style={{ border: '1px solid #555', borderRadius: 6, padding: '6px 14px' }}>Reintentar</button>
      </div>
    </main>
  )
}

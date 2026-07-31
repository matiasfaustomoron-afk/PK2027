'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

export default function SelectorComparar({ opciones }: { opciones: { id: string; nombre: string }[] }) {
  const router = useRouter()
  const [sel, setSel] = useState<string[]>([])
  return (
    <div className="space-y-3 text-sm">
      <div className="grid gap-1 sm:grid-cols-2">
        {opciones.map(o => (
          <label key={o.id} className="flex items-center gap-2 rounded border border-zinc-800 px-2 py-1 hover:bg-zinc-900">
            <input type="checkbox" checked={sel.includes(o.id)}
              onChange={e => setSel(e.target.checked ? [...sel, o.id] : sel.filter(x => x !== o.id))} />
            {o.nombre}
          </label>
        ))}
      </div>
      <button disabled={sel.length < 2} onClick={() => router.push(`/comparador?ids=${sel.join(',')}`)}
        className="rounded bg-amber-500 px-3 py-1.5 font-medium text-zinc-950 hover:bg-amber-400 disabled:opacity-40">
        Comparar {sel.length >= 2 ? `(${sel.length})` : ''}
      </button>
    </div>
  )
}

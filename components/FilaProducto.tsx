'use client'

import { useActionState, useState } from 'react'
import { guardarProducto, borrarProducto, type EstadoProducto } from '@/app/(app)/productos/actions'

export interface ProductoRow { id: string; nombre: string; stxPPK1: number | null; stxPPK2: number | null; precioARS: number; fleteUSD: number; esMaple: boolean }

export default function FilaProducto({ p, nuevo }: { p: ProductoRow | null; nuevo?: boolean }) {
  const [estado, dispatch, pendiente] = useActionState<EstadoProducto | undefined, FormData>(guardarProducto, undefined)
  const [errBorrar, setErrBorrar] = useState<string | null>(null)
  const cls = 'w-full rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5 text-right tabular-nums'
  return (
    <tr className="align-top">
      <td colSpan={8} className="py-1">
        <form action={dispatch} className="grid grid-cols-8 items-center gap-2 text-xs">
          <input name="id" defaultValue={p?.id ?? ''} readOnly={!nuevo} placeholder="código" className={`${cls} text-left ${!nuevo ? 'opacity-60' : ''}`} />
          <input name="nombre" defaultValue={p?.nombre ?? ''} placeholder="nombre" className={`${cls} text-left`} />
          <input name="stxPPK1" defaultValue={p?.stxPPK1 ?? ''} placeholder="STX PPK1" className={cls} />
          <input name="stxPPK2" defaultValue={p?.stxPPK2 ?? ''} placeholder="STX PPK2" className={cls} />
          <input name="precioARS" defaultValue={p?.precioARS ?? ''} placeholder="precio ARS" className={cls} />
          <input name="fleteUSD" defaultValue={p?.fleteUSD ?? ''} placeholder="flete USD" className={cls} />
          <label className="flex items-center gap-1"><input type="checkbox" name="esMaple" defaultChecked={p?.esMaple} /> maple</label>
          <span className="flex gap-1">
            <button disabled={pendiente} className="rounded bg-zinc-800 px-2 py-1 hover:bg-zinc-700 disabled:opacity-50">{nuevo ? 'Crear' : 'Guardar'}</button>
            {!nuevo && p && (
              <button type="button" onClick={async () => {
                if (!confirm(`¿Borrar producto ${p.id}?`)) return
                const r = await borrarProducto(p.id)
                setErrBorrar(r.error ?? null)
              }} className="rounded border border-red-900 px-2 py-1 text-red-400 hover:bg-red-950">✕</button>
            )}
          </span>
          {(estado?.error || errBorrar) && <span className="col-span-8 text-red-300">{estado?.error ?? errBorrar}</span>}
          {estado?.ok && !pendiente && <span className="col-span-8 text-emerald-400">Guardado ✓</span>}
        </form>
      </td>
    </tr>
  )
}

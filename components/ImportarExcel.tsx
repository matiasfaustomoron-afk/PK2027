'use client'

import { useActionState, useState } from 'react'
import { read } from 'xlsx'
import type { Assumptions } from '@/lib/engine'
import { parseCorregido, diffAssumptions } from '@/lib/excel/parseCorregido'
import { guardarSupuestos, type EstadoSupuestos } from '@/app/(app)/supuestos/actions'

export default function ImportarExcel({ actual }: { actual: Assumptions | null }) {
  const [propuesto, setPropuesto] = useState<Assumptions | null>(null)
  const [nombreArchivo, setNombreArchivo] = useState('')
  const [errorParse, setErrorParse] = useState<string | null>(null)
  const [estado, dispatch, pendiente] = useActionState<EstadoSupuestos | undefined, FormData>(guardarSupuestos, undefined)

  async function onFile(f: File) {
    setErrorParse(null); setPropuesto(null); setNombreArchivo(f.name)
    try {
      const wb = read(await f.arrayBuffer(), { type: 'array' })
      setPropuesto(parseCorregido(wb))
    } catch (e) {
      setErrorParse(e instanceof Error ? e.message : 'No se pudo leer el archivo')
    }
  }

  const diff = propuesto && actual ? diffAssumptions(actual, propuesto) : []
  return (
    <section className="rounded border border-zinc-800 p-4 text-sm">
      <h2 className="mb-2 text-sm font-semibold uppercase text-zinc-500">Importar desde Excel</h2>
      <p className="mb-2 text-xs text-zinc-500">Formato esperado: &ldquo;hs-cuota-stx-ppk-1-2 CORREGIDO.xlsx&rdquo; (pestañas MODELO / Escenarios / base-0). El archivo se lee en tu navegador, no se sube a ningún lado.</p>
      <input type="file" accept=".xlsx" onChange={e => e.target.files?.[0] && onFile(e.target.files[0])}
        className="text-xs file:mr-3 file:rounded file:border-0 file:bg-zinc-800 file:px-3 file:py-1.5 file:text-zinc-200" />
      {errorParse && <p className="mt-2 rounded border border-red-900 bg-red-950/40 p-2 text-red-300">{errorParse}</p>}
      {propuesto && (
        <div className="mt-3 space-y-3">
          {diff.length === 0 ? (
            <p className="text-xs text-emerald-400">El archivo coincide con la versión activa — no hay nada para importar.</p>
          ) : (
            <>
              <table className="w-full text-xs">
                <thead className="text-left uppercase text-zinc-500"><tr><th className="py-1">Campo</th><th className="text-right">Activo</th><th className="text-right">Excel</th></tr></thead>
                <tbody className="divide-y divide-zinc-800/60 tabular-nums">
                  {diff.map(d => (
                    <tr key={d.campo}><td className="py-1">{d.campo}</td>
                      <td className="text-right text-zinc-400">{d.antes.toLocaleString('es-AR')}</td>
                      <td className="text-right text-amber-300">{d.despues.toLocaleString('es-AR')}</td></tr>
                  ))}
                </tbody>
              </table>
              <form action={dispatch} className="flex items-center gap-3">
                <input type="hidden" name="data" value={JSON.stringify(propuesto)} />
                <input type="hidden" name="nombre" value={`Import ${nombreArchivo}`} />
                <button disabled={pendiente} className="rounded bg-amber-500 px-3 py-1.5 font-medium text-zinc-950 hover:bg-amber-400 disabled:opacity-50">
                  {pendiente ? 'Aplicando…' : `Aplicar ${diff.length} cambio(s) como nueva versión`}
                </button>
                {estado?.error && <span className="text-red-300">{estado.error}</span>}
                {estado?.ok && <span className="text-emerald-400">Importado ✓</span>}
              </form>
            </>
          )}
        </div>
      )}
    </section>
  )
}

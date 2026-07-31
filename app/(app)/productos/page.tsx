import { prisma } from '@/lib/db/prisma'
import { getSession } from '@/lib/auth/server'
import FilaProducto from '@/components/FilaProducto'

export const dynamic = 'force-dynamic'

export default async function ProductosPage() {
  const [rows, session] = await Promise.all([
    prisma.product.findMany({ orderBy: { id: 'asc' } }),
    getSession(),
  ])
  const esAdmin = session?.role === 'ADMIN'
  if (!esAdmin) {
    return (
      <div>
        <h1 className="mb-4 text-xl font-semibold">Productos</h1>
        <table className="w-full text-sm"><thead className="text-left text-xs uppercase text-zinc-500">
          <tr><th className="py-2">Código</th><th>Nombre</th><th className="text-right">STX PPK1</th><th className="text-right">STX PPK2</th><th className="text-right">Precio ARS</th><th className="text-right">Flete USD</th><th>Maple</th></tr></thead>
          <tbody className="divide-y divide-zinc-800/60 tabular-nums">
            {rows.map(p => (
              <tr key={p.id}><td className="py-1.5">{p.id}</td><td>{p.nombre}</td>
                <td className="text-right">{p.stxPPK1 ?? '—'}</td><td className="text-right">{p.stxPPK2 ?? '—'}</td>
                <td className="text-right">{p.precioARS.toLocaleString('es-AR')}</td><td className="text-right">{p.fleteUSD}</td>
                <td>{p.esMaple ? '✓' : ''}</td></tr>
            ))}
          </tbody></table>
      </div>
    )
  }
  return (
    <div>
      <h1 className="mb-4 text-xl font-semibold">Productos</h1>
      <table className="w-full">
        <tbody>
          {rows.map(p => <FilaProducto key={p.id} p={p} />)}
          <FilaProducto p={null} nuevo />
        </tbody>
      </table>
      <p className="mt-3 text-xs text-zinc-500">STX en horas estándar por unidad (ej. 0,0126). Dejá vacío el STX de una máquina que no produce el producto. Un solo producto puede ser &quot;maple&quot; (relleno).</p>
    </div>
  )
}

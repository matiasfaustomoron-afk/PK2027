export const usd2 = (v: number) => v.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const usd3 = (v: number) => v.toLocaleString('es-AR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
export const miles = (v: number) => Math.round(v).toLocaleString('es-AR')

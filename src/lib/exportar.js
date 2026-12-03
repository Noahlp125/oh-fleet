// Exportación a CSV y Excel para administración
function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function exportarCSV(filas, nombre) {
  if (!filas.length) return
  const cols = Object.keys(filas[0])
  const esc = (v) => {
    const s = v == null ? '' : String(v)
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  // Punto y coma + BOM: se abre bien en Excel en español
  const csv = [cols.join(';'), ...filas.map((f) => cols.map((c) => esc(f[c])).join(';'))].join('\n')
  descargar(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), `${nombre}.csv`)
}

export async function exportarExcel(filas, nombre, hoja = 'Datos') {
  if (!filas.length) return
  const XLSX = await import('xlsx')
  const ws = XLSX.utils.json_to_sheet(filas)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, hoja)
  XLSX.writeFile(wb, `${nombre}.xlsx`)
}

const TZ = 'Europe/Madrid'

// Fecha de hoy en Madrid como "AAAA-MM-DD"
export const hoyISO = () => new Date().toLocaleDateString('sv-SE', { timeZone: TZ })

export function sumarDias(iso, n) {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return d.toLocaleDateString('sv-SE')
}

const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1)

export const fechaLargaISO = (iso) =>
  mayuscula(new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))

export const fechaCortaISO = (iso) =>
  new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: '2-digit', month: '2-digit', year: '2-digit' })

export const horaCorta = (t) => (t ? t.slice(0, 5) : '')

const TZ = 'Europe/Madrid'

export const fechaHora = (iso) =>
  iso ? new Date(iso).toLocaleString('es-ES', { timeZone: TZ, day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'

export const hora = (iso) =>
  iso ? new Date(iso).toLocaleTimeString('es-ES', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }) : '—'

export const fechaLarga = (d = new Date()) =>
  d.toLocaleDateString('es-ES', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' })

export const km = (n) => (n == null ? '—' : Number(n).toLocaleString('es-ES'))

export const euros = (n) =>
  n == null ? '—' : Number(n).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' })

export function duracion(desdeIso, hastaIso) {
  const ms = (hastaIso ? new Date(hastaIso) : new Date()) - new Date(desdeIso)
  const min = Math.max(0, Math.floor(ms / 60000))
  const h = Math.floor(min / 60)
  return h ? `${h} h ${min % 60} min` : `${min} min`
}

export const iniciales = (nombre = '') =>
  nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('')

// Para <input type="datetime-local"> → ISO con la zona del navegador
export const localAIso = (valor) => (valor ? new Date(valor).toISOString() : null)

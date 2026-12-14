import { useEffect, useState } from 'react'
import { supabase, mensajeError } from './lib/supabase'
import { fechaLargaISO, sumarDias } from './lib/fechas'
import { IcoCoche, IcoFlecha } from './components/Iconos.jsx'

// Parte del día que rellena el encargado desde su enlace personal (sin usuario ni PIN)
const VACIO = { personas: [], otras_personas: [], vehiculo_id: '', conductor_id: '', hora_salida: '', hora_vuelta: '', sitios: [''], actividad: '', incidencias: '' }

function etiquetaDia(fecha, hoy) {
  if (fecha === hoy) return 'Hoy'
  if (fecha === sumarDias(hoy, -1)) return 'Ayer'
  return fechaLargaISO(fecha).replace(/ de \d{4}$/, '')
}

export default function Parte({ token }) {
  const [datos, setDatos] = useState(null)
  const [errorCarga, setErrorCarga] = useState('')
  const [fecha, setFecha] = useState(null)
  const [form, setForm] = useState(VACIO)
  const [extra, setExtra] = useState('')
  const [escrito, setEscrito] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [enviado, setEnviado] = useState(false)

  async function cargar() {
    const { data, error } = await supabase.rpc('parte_datos', { p_token: token })
    if (error) {
      try { localStorage.removeItem('oh_parte_token') } catch { /* sin almacenamiento */ }
      return setErrorCarga(mensajeError(error))
    }
    setDatos(data)
    setFecha((f) => f || data.hoy)
  }
  useEffect(() => {
    try { localStorage.setItem('oh_parte_token', token) } catch { /* sin almacenamiento */ }
    cargar()
  }, [token])

  const parteDe = (f) => datos?.partes.find((p) => p.fecha === f)
  const parte = fecha && parteDe(fecha)
  const bloqueado = parte?.revisado

  // Al cambiar de día: cargar lo enviado o empezar con su equipo
  useEffect(() => {
    if (!datos || !fecha) return
    setError('')
    setEnviado(false)
    if (parte) {
      setForm({
        personas: parte.personas.filter((id) => id !== datos.encargado.id),
        otras_personas: parte.otras_personas || [],
        vehiculo_id: parte.vehiculo_id || '',
        conductor_id: parte.conductor_id || '',
        hora_salida: parte.hora_salida || '',
        hora_vuelta: parte.hora_vuelta || '',
        sitios: parte.sitios.length ? parte.sitios : [''],
        actividad: parte.actividad || '',
        incidencias: parte.incidencias || '',
      })
    } else {
      setForm({ ...VACIO, personas: datos.equipo.map((p) => p.id) })
    }
  }, [datos, fecha])

  if (errorCarga) {
    return (
      <div className="login"><div className="login-caja">
        <div className="error" role="alert">{errorCarga}</div>
      </div></div>
    )
  }
  if (!datos) return <div className="cargando">Cargando…</div>

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const todos = [...datos.equipo, ...datos.personal.filter((p) => !datos.equipo.some((e) => e.id === p.id))]
  const nombre = (id) => (id === datos.encargado.id ? datos.encargado.nombre : todos.find((p) => p.id === id)?.nombre ?? '—')
  const conductores = [datos.encargado.id, ...form.personas]
  const fuera = datos.personal.filter((p) => !form.personas.includes(p.id) && !datos.equipo.some((e) => e.id === p.id))
  const dias = Array.from({ length: 8 }, (_, i) => sumarDias(datos.hoy, -i))

  function alternar(id) {
    setForm((f) => {
      const personas = f.personas.includes(id) ? f.personas.filter((x) => x !== id) : [...f.personas, id]
      return { ...f, personas, conductor_id: personas.includes(f.conductor_id) || f.conductor_id === datos.encargado.id ? f.conductor_id : '' }
    })
  }

  function anadirEscrito() {
    const n = escrito.trim().replace(/\s+/g, ' ')
    if (!n) return
    if (!form.otras_personas.some((x) => x.toLowerCase() === n.toLowerCase())) set('otras_personas', [...form.otras_personas, n])
    setEscrito('')
  }

  async function enviar(e) {
    e.preventDefault()
    setError('')
    const sitios = form.sitios.map((s) => s.trim()).filter(Boolean)
    if (escrito.trim()) return setError('Pulsa «Añadir» para guardar el nombre que has escrito.')
    if (form.vehiculo_id && !form.conductor_id) return setError('Indica quién conducía.')
    if (!sitios.length) return setError('Pon al menos un sitio donde habéis estado.')
    if (!form.actividad.trim()) return setError('Cuenta brevemente qué habéis hecho.')
    if (form.hora_salida && form.hora_vuelta && form.hora_vuelta < form.hora_salida) return setError('La hora de dejar el coche es anterior a la de cogerlo.')
    setEnviando(true)
    const { error } = await supabase.rpc('parte_enviar', { p_token: token, p: { ...form, sitios, fecha } })
    setEnviando(false)
    if (error) return setError(mensajeError(error))
    setEnviado(true)
    window.scrollTo(0, 0)
    cargar()
  }

  return (
    <form className="movil con-cabecera sin-barra" onSubmit={enviar}>
      <header className="cabecera" style={{ position: 'relative', overflow: 'hidden', paddingTop: 30 }}>
        <IcoCoche size={150} strokeWidth={1.1} style={{ position: 'absolute', right: -18, bottom: -28, color: 'rgba(255,255,255,.08)' }} />
        <p className="marca" style={{ margin: 0, fontSize: 16, color: '#C3D0EA' }}>OH FLEET</p>
        <h1>Parte del día<br /><span>{datos.encargado.nombre}</span></h1>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: '#C3D0EA', fontWeight: 600, position: 'relative' }}>
          Día
          <select className="campo" value={fecha} onChange={(e) => setFecha(e.target.value)} style={{ background: '#fff', color: 'var(--texto)', fontWeight: 600 }}>
            {dias.map((f) => {
              const p = parteDe(f)
              return <option key={f} value={f}>{etiquetaDia(f, datos.hoy)}{p ? (p.revisado ? ' · revisado' : ' · enviado') : ''}</option>
            })}
          </select>
        </label>
      </header>

      {enviado && <div className="exito" role="status">Parte enviado. ¡Gracias! Puedes corregirlo mientras administración no lo revise.</div>}
      {bloqueado && <div className="info">Administración ya ha revisado este día. Si hay que cambiar algo, avísales.</div>}
      {!bloqueado && parte && !enviado && <div className="info">Ya enviaste este día. Si cambias algo y vuelves a enviar, se actualiza.</div>}

      <fieldset disabled={bloqueado} style={{ border: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="seccion-movil">
          <h2>¿A quién has tenido a cargo hoy?</h2>
          <p className="ayuda" style={{ margin: 0, fontSize: 13 }}>Marca a quien ha estado contigo. Puedes quitar a alguien de tu equipo o añadir a otra persona.</p>
          {todos.filter((p) => datos.equipo.some((e) => e.id === p.id) || form.personas.includes(p.id)).map((p) => (
            <label key={p.id} className="check" style={{ padding: '10px 14px' }}>
              <input type="checkbox" checked={form.personas.includes(p.id)} onChange={() => alternar(p.id)} />
              <span style={{ fontSize: 15 }}>{p.nombre}</span>
            </label>
          ))}
          {form.otras_personas.map((n) => (
            <div key={n} className="acomp">
              <span>{n} <span className="ayuda">· escrito a mano</span></span>
              <button type="button" className="x" aria-label={`Quitar a ${n}`} onClick={() => set('otras_personas', form.otras_personas.filter((x) => x !== n))}>×</button>
            </div>
          ))}
          {fuera.length > 0 && (
            <select className="campo" aria-label="Añadir a otra persona de la lista" value={extra} onChange={(e) => { if (e.target.value) alternar(e.target.value); setExtra('') }}>
              <option value="">+ Elegir a otra persona de la lista</option>
              {fuera.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="campo" value={escrito} onChange={(e) => setEscrito(e.target.value)} placeholder="¿No está en la lista? Escribe su nombre" aria-label="Escribir el nombre de otra persona"
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); anadirEscrito() } }} style={{ minWidth: 0 }} />
            <button type="button" className="btn btn-primario" style={{ height: 50 }} onClick={anadirEscrito} disabled={!escrito.trim()}>Añadir</button>
          </div>
          {form.personas.length === 0 && form.otras_personas.length === 0 && <p className="ayuda" style={{ margin: 0 }}>Si has ido solo, no marques a nadie.</p>}
        </div>

        <div className="seccion-movil">
          <h2>Vehículo</h2>
          <select className="campo" aria-label="Vehículo" value={form.vehiculo_id} onChange={(e) => setForm((f) => ({ ...f, vehiculo_id: e.target.value, conductor_id: e.target.value ? f.conductor_id : '' }))}>
            <option value="">Sin vehículo de empresa</option>
            {datos.vehiculos.map((v) => <option key={v.id} value={v.id}>{v.nombre} · {v.matricula}</option>)}
          </select>
          {form.vehiculo_id && (
            <>
              <label className="etiqueta">¿Quién conducía?
                <select className="campo" value={form.conductor_id} onChange={(e) => set('conductor_id', e.target.value)}>
                  <option value="">Elige…</option>
                  {conductores.map((id) => <option key={id} value={id}>{nombre(id)}</option>)}
                </select>
              </label>
              <div className="rejilla-2">
                <label className="etiqueta">Cogisteis el coche<input className="campo" type="time" value={form.hora_salida} onChange={(e) => set('hora_salida', e.target.value)} /></label>
                <label className="etiqueta">Lo dejasteis<input className="campo" type="time" value={form.hora_vuelta} onChange={(e) => set('hora_vuelta', e.target.value)} /></label>
              </div>
            </>
          )}
        </div>

        <div className="seccion-movil">
          <h2>¿Dónde habéis estado?</h2>
          <datalist id="obras-guardadas">{datos.obras.map((o) => <option key={o} value={o} />)}</datalist>
          {form.sitios.map((s, i) => (
            <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span className="marcador" style={{ width: 28, height: 28, borderWidth: 2, flex: 'none' }}>{i + 1}</span>
              <input className="campo" list="obras-guardadas" aria-label={`Sitio ${i + 1}`} value={s} placeholder="Obra, pueblo o dirección"
                onChange={(e) => { const x = [...form.sitios]; x[i] = e.target.value; set('sitios', x) }} />
              {form.sitios.length > 1 && <button type="button" className="x" aria-label={`Quitar sitio ${i + 1}`} onClick={() => set('sitios', form.sitios.filter((_, j) => j !== i))}>×</button>}
            </div>
          ))}
          <button type="button" className="btn btn-suave" onClick={() => set('sitios', [...form.sitios, ''])}>+ Añadir otro sitio</button>
          <span className="ayuda">En el orden en que habéis ido.</span>
        </div>

        <div className="seccion-movil">
          <label className="etiqueta" style={{ fontSize: 15, color: 'var(--texto)' }}>¿Qué habéis hecho?
            <textarea className="campo" rows={3} value={form.actividad} onChange={(e) => set('actividad', e.target.value)} placeholder="Ej. Montaje de módulos en la obra" />
          </label>
          <label className="etiqueta" style={{ fontSize: 15, color: 'var(--texto)' }}>Incidencias
            <textarea className="campo" rows={2} value={form.incidencias} onChange={(e) => set('incidencias', e.target.value)} placeholder="Golpes, averías, multas… (si no hay, déjalo vacío)" />
          </label>
        </div>

        {error && <div className="error" role="alert">{error}</div>}
        {!bloqueado && (
          <button className="btn btn-primario btn-grande" disabled={enviando}>
            {enviando ? 'Enviando…' : parte ? 'Actualizar parte' : 'Enviar parte'}
            <span className="flecha"><IcoFlecha size={20} /></span>
          </button>
        )}
      </fieldset>
      <p className="ayuda" style={{ textAlign: 'center', margin: '4px 0 0' }}>Este enlace es personal: no lo compartas.</p>
    </form>
  )
}

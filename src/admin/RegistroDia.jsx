import { useEffect, useMemo, useState } from 'react'
import { supabase, mensajeError } from '../lib/supabase'
import { cargarCatalogo, ordenarSitios, SELECT_REGISTRO } from '../lib/registros'
import { buscarDireccion } from '../lib/geocodificar'
import { fechaLargaISO, hoyISO, horaCorta, sumarDias } from '../lib/fechas'
import MapaLeaflet from '../components/MapaLeaflet.jsx'
import { IcoAviso, IcoFlecha } from '../components/Iconos.jsx'

const VACIO = { personas: [], otras_personas: [], vehiculo_id: '', conductor_id: '', hora_salida: '', hora_vuelta: '', sitios: [], actividad: '', incidencias: '' }

// Sin registro: el equipo fijo del encargado aparece ya puesto
function formDesde(r, encargadoId, personal = []) {
  if (!r) {
    const equipo = personal.filter((p) => p.activo && !p.encargado && p.equipo_de === encargadoId).map((p) => p.id)
    return { ...VACIO, personas: encargadoId ? [encargadoId, ...equipo] : [] }
  }
  return {
    personas: (r.registro_personas || []).map((p) => p.persona_id),
    otras_personas: r.otras_personas || [],
    vehiculo_id: r.vehiculo_id || '',
    conductor_id: r.conductor_id || '',
    hora_salida: horaCorta(r.hora_salida),
    hora_vuelta: horaCorta(r.hora_vuelta),
    sitios: ordenarSitios(r).map((s) => ({ obra_id: s.obra_id, nombre: s.nombre, lat: s.lat, lng: s.lng, hora: horaCorta(s.hora) })),
    actividad: r.actividad || '',
    incidencias: r.incidencias || '',
  }
}

export default function RegistroDia({ irA, fechaInicial }) {
  const [fecha, setFecha] = useState(fechaInicial || hoyISO())
  const [cat, setCat] = useState({ personal: [], vehiculos: [], obras: [] })
  const [registros, setRegistros] = useState([])
  const [sel, setSel] = useState(null)
  const [form, setForm] = useState(VACIO)
  const [busca, setBusca] = useState('')
  const [resultados, setResultados] = useState([])
  const [buscando, setBuscando] = useState(false)
  const [alertas, setAlertas] = useState([])
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [situando, setSituando] = useState(null) // índice del sitio que se va a situar con un clic

  const encargados = cat.personal.filter((p) => p.encargado && p.activo)
  const regDe = (id) => registros.find((r) => r.encargado_id === id)

  async function cargarCat() { setCat(await cargarCatalogo()) }
  async function cargarRegistros(f = fecha) {
    const { data } = await supabase.from('registros').select(SELECT_REGISTRO).eq('fecha', f)
    setRegistros(data || [])
    return data || []
  }

  useEffect(() => {
    cargarCat()
    supabase.rpc('alertas').then(({ data }) => setAlertas(data || []))
  }, [])
  useEffect(() => { setAviso(''); cargarRegistros(fecha) }, [fecha])

  // Elegir encargado por defecto: el primero sin registrar
  useEffect(() => {
    if (!encargados.length) return
    if (!sel || !encargados.some((e) => e.id === sel)) {
      setSel((encargados.find((e) => !regDe(e.id)) || encargados[0]).id)
    }
  }, [encargados.length, registros])

  useEffect(() => {
    setForm(formDesde(regDe(sel), sel, cat.personal))
    setError('')
    setResultados([])
    setBusca('')
  }, [sel, registros, cat.personal])

  const set = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }))
  const nombre = (id) => cat.personal.find((p) => p.id === id)?.nombre ?? '—'
  const vehiculosActivos = cat.vehiculos.filter((v) => v.activo || v.id === form.vehiculo_id)

  // ----- Equipo -----
  function anadirPersona(id) {
    if (id && !form.personas.includes(id)) set('personas', [...form.personas, id])
  }
  function quitarPersona(id) {
    setForm((f) => ({ ...f, personas: f.personas.filter((p) => p !== id), conductor_id: f.conductor_id === id ? '' : f.conductor_id }))
  }

  // ----- Sitios -----
  const sugerencias = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (!q) return []
    return cat.obras.filter((o) => o.nombre.toLowerCase().includes(q) || (o.direccion || '').toLowerCase().includes(q)).slice(0, 5)
  }, [busca, cat.obras])

  function anadirSitio(s) {
    set('sitios', [...form.sitios, { obra_id: s.obra_id || null, nombre: s.nombre, lat: s.lat ?? null, lng: s.lng ?? null, hora: '' }])
    setBusca('')
    setResultados([])
  }
  async function buscar() {
    setError('')
    setBuscando(true)
    try {
      const r = await buscarDireccion(busca)
      setResultados(r)
      if (!r.length) setError('No se ha encontrado esa dirección. Prueba con otra forma o haz clic en el mapa.')
    } catch (e) {
      setError(e.message)
    }
    setBuscando(false)
  }
  function clicMapa(lat, lng) {
    if (situando != null) {
      const x = [...form.sitios]
      x[situando] = { ...x[situando], lat, lng }
      set('sitios', x)
      setSituando(null)
      return
    }
    const n = prompt('¿Cómo se llama este sitio?', busca.trim() || 'Punto en el mapa')
    if (n === null) return
    anadirSitio({ nombre: n.trim() || 'Punto en el mapa', lat, lng })
  }
  function moverSitio(i, d) {
    const s = [...form.sitios]
    const j = i + d
    if (j < 0 || j >= s.length) return
    ;[s[i], s[j]] = [s[j], s[i]]
    set('sitios', s)
  }
  async function guardarComoObra(i) {
    const s = form.sitios[i]
    const { data, error } = await supabase.from('obras').insert({ nombre: s.nombre, lat: s.lat, lng: s.lng }).select().single()
    if (error) return setError(mensajeError(error))
    const sitios = [...form.sitios]
    sitios[i] = { ...s, obra_id: data.id }
    set('sitios', sitios)
    setCat((c) => ({ ...c, obras: [...c.obras, data] })) // sin recargar el personal, para no perder lo que estás apuntando
  }

  async function copiarDeAyer() {
    const { data } = await supabase.from('registros').select(SELECT_REGISTRO)
      .eq('encargado_id', sel).lt('fecha', fecha).order('fecha', { ascending: false }).limit(1).maybeSingle()
    if (!data) return setError('No hay ningún registro anterior de este encargado.')
    const f = formDesde(data, sel, cat.personal)
    setForm({ ...f, incidencias: '' })
    setAviso(`Copiado del ${new Date(data.fecha + 'T12:00').toLocaleDateString('es-ES')}. Revisa y cambia lo que sea distinto.`)
  }

  async function guardar(e) {
    e.preventDefault()
    setError('')
    if (form.vehiculo_id && !form.conductor_id) return setError('Indica quién conducía el vehículo.')
    if (form.hora_salida && form.hora_vuelta && form.hora_vuelta < form.hora_salida) return setError('La hora de vuelta es anterior a la de salida.')
    setGuardando(true)
    const { error } = await supabase.rpc('guardar_registro', {
      p: { fecha, encargado_id: sel, ...form, personas: form.personas.includes(sel) ? form.personas : [sel, ...form.personas] },
    })
    setGuardando(false)
    if (error) return setError(mensajeError(error))
    const nuevos = await cargarRegistros()
    const siguiente = encargados.find((x) => x.id !== sel && !nuevos.some((r) => r.encargado_id === x.id))
    setAviso(`Guardado el registro de ${nombre(sel)}.${siguiente ? ` Siguiente: ${siguiente.nombre}.` : ' ¡Ya están todos!'}`)
    if (siguiente) setSel(siguiente.id)
  }

  const siguienteNombre = encargados.find((x) => x.id !== sel && !regDe(x.id))?.nombre
  const disponibles = cat.personal.filter((p) => p.activo && !form.personas.includes(p.id))

  return (
    <>
      <div className="admin-cab">
        <div>
          <h1>Registro del día</h1>
          <p>Llama a cada encargado al final de la jornada y apunta qué ha hecho su equipo.</p>
        </div>
        <div className="acciones" style={{ alignItems: 'center' }}>
          <button className="circulo-btn" aria-label="Día anterior" onClick={() => setFecha(sumarDias(fecha, -1))}>‹</button>
          <input className="campo" type="date" aria-label="Día" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} style={{ width: 170, background: '#fff' }} />
          <button className="circulo-btn" aria-label="Día siguiente" onClick={() => setFecha(sumarDias(fecha, 1))}>›</button>
          {fecha !== hoyISO() && <button className="btn btn-suave btn-peq" onClick={() => setFecha(hoyISO())}>Hoy</button>}
        </div>
      </div>
      <p style={{ margin: '-10px 0 0', fontWeight: 600 }}>{fechaLargaISO(fecha)}</p>

      {alertas.length > 0 && (
        <details className="card" style={{ padding: '14px 18px' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}><IcoAviso size={18} /> Avisos ({alertas.length})</summary>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
            {alertas.map((a) => <div className="alerta" key={a.tipo + a.referencia}>{a.descripcion}</div>)}
          </div>
        </details>
      )}

      {encargados.length === 0 ? (
        <section className="card seccion">
          <h2>Primero, da de alta a los encargados</h2>
          <p>En «Personal y obras» añade a tus encargados (marcando la casilla de encargado) y al resto del personal.</p>
          <button className="btn btn-primario" style={{ alignSelf: 'flex-start' }} onClick={() => irA('personal')}>Ir a Personal y obras</button>
        </section>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            {encargados.map((e) => {
              const r = regDe(e.id)
              const activo = e.id === sel
              return (
                <button key={e.id} onClick={() => setSel(e.id)} aria-pressed={activo}
                  className={activo ? 'hero' : 'card'}
                  style={{ padding: '14px 16px', display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 12, textAlign: 'left', borderRadius: 22 }}>
                  <span className="circulo" style={activo ? { background: 'rgba(255,255,255,.14)', color: '#fff' } : undefined}>
                    {e.nombre.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase()}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ display: 'block' }}>{e.nombre}</b>
                    <span style={{ fontSize: 13, color: activo ? '#C3D0EA' : 'var(--gris)' }}>
                      {r ? `${r.vehiculo?.nombre ?? 'Sin vehículo'} · ${(r.registro_sitios || []).length} sitios` : 'Sin registrar'}
                    </span>
                  </span>
                  <span className="pill" style={activo ? { background: '#fff', color: 'var(--marino)' } : r ? { background: 'var(--celeste)', color: 'var(--marino)' } : { background: '#EEF0F4', color: 'var(--texto-2)' }}>
                    {activo ? 'Editando' : r ? (r.revisado ? 'Registrado' : 'Por revisar') : 'Llamar'}
                  </span>
                </button>
              )
            })}
          </div>

          {aviso && <div className="exito" role="status">{aviso}</div>}
          {regDe(sel)?.origen === 'encargado' && !regDe(sel)?.revisado && (
            <div className="info" style={{ background: '#FDF0E4', color: '#8A4B0F' }}>
              <b>Parte enviado por {nombre(sel)}, pendiente de revisar.</b> Comprueba los datos, sitúa en el mapa los sitios que falten y pulsa guardar para darlo por revisado.
            </div>
          )}

          <div className="columnas" style={{ alignItems: 'flex-start' }}>
            <form className="card seccion" onSubmit={guardar} style={{ flexBasis: 460 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h2>Equipo de {nombre(sel)}</h2>
                {!regDe(sel) && <button type="button" className="btn btn-suave btn-peq" onClick={copiarDeAyer}>Copiar del último día</button>}
              </div>

              <div className="etiqueta">
                Quién ha ido
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {form.personas.map((id) => (
                    <span key={id} className="acomp" style={{ borderRadius: 20, padding: '4px 4px 4px 12px', gap: 4 }}>
                      {nombre(id)}
                      {id !== sel && <button type="button" className="x" style={{ width: 28, height: 28 }} aria-label={`Quitar a ${nombre(id)}`} onClick={() => quitarPersona(id)}>×</button>}
                    </span>
                  ))}
                  {form.otras_personas.map((n) => (
                    <span key={n} className="acomp" style={{ borderRadius: 20, padding: '4px 4px 4px 12px', gap: 4, background: '#FDF0E4' }} title="Escrito a mano, no está en la lista de personal">
                      {n}
                      <button type="button" className="x" style={{ width: 28, height: 28 }} aria-label={`Quitar a ${n}`} onClick={() => set('otras_personas', form.otras_personas.filter((x) => x !== n))}>×</button>
                    </span>
                  ))}
                  <button type="button" className="btn btn-suave btn-peq" style={{ height: 40 }} onClick={() => {
                    const n = (prompt('Nombre de la persona (si no está en la lista):') || '').trim()
                    if (n && !form.otras_personas.includes(n)) set('otras_personas', [...form.otras_personas, n])
                  }}>+ Escribir nombre</button>
                  <select className="campo" aria-label="Añadir persona" value="" onChange={(e) => anadirPersona(e.target.value)} style={{ width: 200, height: 40 }}>
                    <option value="">+ Añadir persona</option>
                    {disponibles.some((p) => p.equipo_de === sel) && (
                      <optgroup label="Su equipo">
                        {disponibles.filter((p) => p.equipo_de === sel).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                      </optgroup>
                    )}
                    <optgroup label="Resto del personal">
                      {disponibles.filter((p) => p.equipo_de !== sel).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                    </optgroup>
                  </select>
                </div>
              </div>

              <div className="rejilla-2">
                <label className="etiqueta">Vehículo
                  <select className="campo" value={form.vehiculo_id} onChange={(e) => setForm((f) => ({ ...f, vehiculo_id: e.target.value, conductor_id: e.target.value ? f.conductor_id : '' }))}>
                    <option value="">Sin vehículo</option>
                    {vehiculosActivos.map((v) => <option key={v.id} value={v.id}>{v.nombre} · {v.matricula}</option>)}
                  </select>
                </label>
                <label className="etiqueta">¿Quién conducía?
                  <select className="campo" value={form.conductor_id} disabled={!form.vehiculo_id} onChange={(e) => set('conductor_id', e.target.value)}>
                    <option value="">{form.vehiculo_id ? 'Elige…' : '—'}</option>
                    {form.personas.map((id) => <option key={id} value={id}>{nombre(id)}</option>)}
                  </select>
                </label>
                <label className="etiqueta">{form.vehiculo_id ? 'Cogió el coche a las' : 'Empezó a las'}<input className="campo" type="time" value={form.hora_salida} onChange={(e) => set('hora_salida', e.target.value)} /></label>
                <label className="etiqueta">{form.vehiculo_id ? 'Lo dejó a las' : 'Terminó a las'}<input className="campo" type="time" value={form.hora_vuelta} onChange={(e) => set('hora_vuelta', e.target.value)} /></label>
              </div>

              <div className="etiqueta">
                Dónde han estado
                {form.sitios.map((s, i) => (
                  <div key={i} className="dato" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="marcador" style={{ width: 28, height: 28, borderWidth: 2, flex: 'none' }}>{i + 1}</span>
                    <span style={{ flex: 1, minWidth: 0, fontWeight: 500, color: 'var(--texto)' }}>
                      {s.nombre}
                      {s.lat == null && (
                        <button type="button" onClick={() => setSituando(situando === i ? null : i)}
                          style={{ display: 'block', background: 'none', border: 'none', padding: 0, color: situando === i ? 'var(--error)' : 'var(--azul)', fontSize: 12, fontWeight: 600 }}>
                          {situando === i ? 'Haz clic en el mapa… (cancelar)' : 'Sin situar · Situar en el mapa'}
                        </button>
                      )}
                      {s.lat != null && !s.obra_id && <button type="button" onClick={() => guardarComoObra(i)} style={{ display: 'block', background: 'none', border: 'none', padding: 0, color: 'var(--azul)', fontSize: 12, fontWeight: 600 }}>Guardar en obras</button>}
                    </span>
                    <input className="campo" type="time" aria-label={`Hora en ${s.nombre}`} value={s.hora} style={{ width: 110, height: 38 }}
                      onChange={(e) => { const x = [...form.sitios]; x[i] = { ...s, hora: e.target.value }; set('sitios', x) }} />
                    <button type="button" className="x" aria-label="Subir" onClick={() => moverSitio(i, -1)} disabled={i === 0}>↑</button>
                    <button type="button" className="x" aria-label={`Quitar ${s.nombre}`} onClick={() => set('sitios', form.sitios.filter((_, j) => j !== i))}>×</button>
                  </div>
                ))}
                <div style={{ display: 'flex', gap: 8 }}>
                  <input className="campo" value={busca} onChange={(e) => { setBusca(e.target.value); setResultados([]) }} placeholder="Escribe una obra o dirección…" aria-label="Buscar sitio"
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); sugerencias[0] ? anadirSitio({ ...sugerencias[0], obra_id: sugerencias[0].id }) : buscar() } }} />
                  <button type="button" className="btn btn-primario" disabled={!busca.trim() || buscando} onClick={buscar}>{buscando ? 'Buscando…' : 'Buscar'}</button>
                </div>
                {(sugerencias.length > 0 || resultados.length > 0) && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {sugerencias.map((o) => (
                      <button type="button" key={o.id} className="alerta" style={{ border: 'none', textAlign: 'left' }} onClick={() => anadirSitio({ ...o, obra_id: o.id })}>
                        <span><b>{o.nombre}</b> <span className="pill pill-azul" style={{ marginLeft: 6 }}>Obra guardada</span>{o.direccion && <span className="ayuda" style={{ display: 'block' }}>{o.direccion}</span>}</span>
                      </button>
                    ))}
                    {resultados.map((r, i) => (
                      <button type="button" key={i} className="alerta" style={{ border: 'none', textAlign: 'left', background: '#fff', outline: '1px solid var(--borde)' }} onClick={() => anadirSitio({ nombre: busca.trim() || r.nombre, lat: r.lat, lng: r.lng })}>
                        <span><b>{r.nombre}</b><span className="ayuda" style={{ display: 'block' }}>{r.direccion}</span></span>
                      </button>
                    ))}
                  </div>
                )}
                <span className="ayuda">Elige una obra guardada, busca la dirección o haz clic en el mapa.</span>
              </div>

              <label className="etiqueta">Qué han hecho
                <textarea className="campo" rows={3} value={form.actividad} onChange={(e) => set('actividad', e.target.value)} placeholder="Ej. Montaje de módulos en la obra de Hellín" />
              </label>
              <label className="etiqueta">Incidencias
                <textarea className="campo" rows={2} value={form.incidencias} onChange={(e) => set('incidencias', e.target.value)} placeholder="Golpes, averías, multas que comenten… (opcional)" />
              </label>

              {error && <div className="error" role="alert">{error}</div>}
              <button className="btn btn-primario btn-grande" disabled={guardando}>
                {guardando ? 'Guardando…' : siguienteNombre ? `Guardar y pasar a ${siguienteNombre}` : 'Guardar registro'}
                <span className="flecha"><IcoFlecha size={20} /></span>
              </button>
            </form>

            <section className="card seccion" style={{ padding: 12, position: 'sticky', top: 16 }}>
              <MapaLeaflet
                etiqueta="Mapa de los sitios del equipo"
                onClickMapa={clicMapa}
                grupos={[{ id: 'equipo', color: '#3A64B8', sitios: form.sitios.map((s, i) => ({ ...s, num: i + 1, titulo: s.nombre, detalle: s.hora ? `A las ${s.hora}` : '' })) }]}
              />
              <p className="ayuda" style={{ margin: '0 6px 4px', fontSize: 13 }}>
                {situando != null ? `Haz clic en el mapa para situar «${form.sitios[situando]?.nombre}».` : 'Haz clic en el mapa para añadir un sitio.'} La ruta une los sitios en el orden apuntado (es aproximada).
              </p>
            </section>
          </div>
        </>
      )}
    </>
  )
}

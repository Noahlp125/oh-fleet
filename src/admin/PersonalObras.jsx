import { useEffect, useState } from 'react'
import { supabase, mensajeError } from '../lib/supabase'
import { buscarDireccion } from '../lib/geocodificar'
import { enlaceMapa } from '../lib/geo'
import MapaLeaflet from '../components/MapaLeaflet.jsx'

export default function PersonalObras() {
  const [personal, setPersonal] = useState([])
  const [obras, setObras] = useState([])
  const [nueva, setNueva] = useState({ nombre: '', encargado: false, equipo_de: '' })
  const [obra, setObra] = useState({ nombre: '', direccion: '', lat: null, lng: null })
  const [resultados, setResultados] = useState([])
  const [errorP, setErrorP] = useState('')
  const [errorO, setErrorO] = useState('')
  const [enlace, setEnlace] = useState(null) // { persona, url }

  async function cargar() {
    const [{ data: p }, { data: o }] = await Promise.all([
      supabase.from('personal').select('*').order('encargado', { ascending: false }).order('nombre'),
      supabase.from('obras').select('*').order('activo', { ascending: false }).order('nombre'),
    ])
    setPersonal(p || [])
    setObras(o || [])
  }
  useEffect(() => { cargar() }, [])

  async function anadirPersona(e) {
    e.preventDefault()
    setErrorP('')
    if (!nueva.nombre.trim()) return setErrorP('Escribe el nombre.')
    const { error } = await supabase.from('personal').insert({
      nombre: nueva.nombre.trim(),
      encargado: nueva.encargado,
      equipo_de: nueva.encargado ? null : nueva.equipo_de || null,
    })
    if (error) return setErrorP(mensajeError(error))
    setNueva({ nombre: '', encargado: false, equipo_de: nueva.equipo_de })
    cargar()
  }
  async function actualizarPersona(p, cambios) {
    setErrorP('')
    const { error } = await supabase.from('personal').update(cambios).eq('id', p.id)
    if (error) setErrorP(mensajeError(error))
    cargar()
  }
  async function borrarPersona(p) {
    if (!confirm(`¿Borrar a ${p.nombre}? Esto no se puede deshacer.`)) return
    setErrorP('')
    const { error } = await supabase.from('personal').delete().eq('id', p.id)
    if (error) {
      // 23503: tiene registros diarios asociados; se conserva para no perder el historial
      if (error.code === '23503') {
        if (confirm(`${p.nombre} aparece en registros anteriores, así que no se puede borrar sin perder ese historial.\n\n¿Lo damos de baja? Dejará de salir en las listas, pero su historial se conserva.`)) {
          actualizarPersona(p, { activo: false })
        }
        return
      }
      return setErrorP(mensajeError(error))
    }
    cargar()
  }
  // Dirección pública fija (VITE_APP_URL en Vercel); si no está, la del navegador
  const urlParte = (token) => `${(import.meta.env.VITE_APP_URL || window.location.origin).replace(/\/$/, '')}/parte/${token}`
  async function verEnlace(p) {
    setErrorP('')
    let token = p.parte_token
    if (!token) {
      const { data, error } = await supabase.rpc('generar_enlace_parte', { p_persona: p.id })
      if (error) return setErrorP(mensajeError(error))
      token = data
      cargar()
    }
    setEnlace({ persona: p, url: urlParte(token) })
  }
  async function regenerarEnlace() {
    if (!confirm('El enlace anterior dejará de funcionar. ¿Crear uno nuevo?')) return
    const { data, error } = await supabase.rpc('generar_enlace_parte', { p_persona: enlace.persona.id })
    if (error) return setErrorP(mensajeError(error))
    setEnlace({ ...enlace, url: urlParte(data) })
    cargar()
  }
  async function quitarEnlace() {
    if (!confirm('El enlace dejará de funcionar. ¿Desactivarlo?')) return
    await supabase.rpc('quitar_enlace_parte', { p_persona: enlace.persona.id })
    setEnlace(null)
    cargar()
  }
  async function copiar() {
    try { await navigator.clipboard.writeText(enlace.url); alert('Enlace copiado') } catch { prompt('Copia el enlace:', enlace.url) }
  }
  const textoWhatsApp = () => encodeURIComponent(
    `Hola ${enlace.persona.nombre.split(' ')[0]}, este es tu enlace para el parte del día de OH FLEET:\n${enlace.url}\n\n` +
    'Ábrelo al terminar la jornada y rellena quién ha ido, el vehículo, dónde habéis estado y qué habéis hecho. ' +
    'Guárdalo en la pantalla de inicio del móvil para tenerlo a mano. Es personal, no lo compartas.')

  async function borrarObra(o) {
    if (!confirm(`¿Borrar la obra ${o.nombre}? Los registros antiguos conservan el nombre del sitio.`)) return
    const { error } = await supabase.from('obras').delete().eq('id', o.id)
    if (error) return setErrorO(mensajeError(error))
    cargar()
  }
  function renombrar(p) {
    const n = prompt('Nombre y apellidos:', p.nombre)
    if (n && n.trim() && n.trim() !== p.nombre) actualizarPersona(p, { nombre: n.trim() })
  }

  async function buscar() {
    setErrorO('')
    try {
      const r = await buscarDireccion(obra.direccion || obra.nombre)
      setResultados(r)
      if (!r.length) setErrorO('No se ha encontrado. Haz clic en el mapa para situarla.')
    } catch (e) { setErrorO(e.message) }
  }
  async function anadirObra(e) {
    e.preventDefault()
    setErrorO('')
    if (!obra.nombre.trim()) return setErrorO('Pon el nombre de la obra.')
    const { error } = await supabase.from('obras').insert({ nombre: obra.nombre.trim(), direccion: obra.direccion.trim() || null, lat: obra.lat, lng: obra.lng })
    if (error) return setErrorO(mensajeError(error))
    setObra({ nombre: '', direccion: '', lat: null, lng: null })
    setResultados([])
    cargar()
  }
  async function alternarObra(o) {
    await supabase.from('obras').update({ activo: !o.activo }).eq('id', o.id)
    cargar()
  }

  const encargados = personal.filter((p) => p.encargado && p.activo)
  const grupos = [
    ...personal.filter((p) => p.encargado).map((e) => ({ id: e.id, encargado: e, miembros: personal.filter((p) => !p.encargado && p.equipo_de === e.id) })),
    { id: 'sin', encargado: null, miembros: personal.filter((p) => !p.encargado && !p.equipo_de) },
  ].filter((g) => g.encargado || g.miembros.length)

  const FilaAcciones = ({ p }) => (
    <div className="acciones">
      <button type="button" className="btn btn-suave btn-peq" onClick={() => renombrar(p)}>Renombrar</button>
      <button type="button" className="btn btn-suave btn-peq" onClick={() => actualizarPersona(p, p.encargado ? { encargado: false } : { encargado: true, equipo_de: null })}>{p.encargado ? 'Quitar encargado' : 'Hacer encargado'}</button>
      <button type="button" className="btn btn-suave btn-peq" onClick={() => actualizarPersona(p, { activo: !p.activo })}>{p.activo ? 'Dar de baja' : 'Reactivar'}</button>
      <button type="button" className="btn btn-suave btn-peq" style={{ color: 'var(--error)' }} onClick={() => borrarPersona(p)}>Borrar</button>
    </div>
  )

  const mapaObras = [
    { id: 'obras', color: '#0F2140', ruta: false, sitios: obras.filter((o) => o.activo).map((o) => ({ lat: o.lat, lng: o.lng, num: '', titulo: o.nombre, detalle: o.direccion })) },
    ...(obra.lat != null ? [{ id: 'nueva', color: '#D9822B', sitios: [{ lat: obra.lat, lng: obra.lng, num: '+', titulo: obra.nombre || 'Nueva obra' }] }] : []),
  ]

  return (
    <>
      <div className="admin-cab"><div><h1>Personal y obras</h1><p>Las listas que usas al apuntar el registro del día.</p></div></div>

      <div className="columnas" style={{ alignItems: 'flex-start' }}>
        <section className="card seccion">
          <h2>Personal y equipos</h2>
          <p>Asigna cada trabajador a su encargado: al apuntar el día, su equipo aparecerá ya puesto.</p>
          <form className="fila" onSubmit={anadirPersona}>
            <label className="etiqueta" style={{ flexGrow: 2 }}>Nombre y apellidos<input className="campo" value={nueva.nombre} onChange={(e) => setNueva({ ...nueva, nombre: e.target.value })} placeholder="Ej. Juan Martínez" /></label>
            <label className="check" style={{ flex: '0 0 auto', height: 50, padding: '0 14px' }}>
              <input type="checkbox" checked={nueva.encargado} onChange={(e) => setNueva({ ...nueva, encargado: e.target.checked })} />
              <span style={{ fontSize: 14, fontWeight: 600 }}>Es encargado</span>
            </label>
            {!nueva.encargado && (
              <label className="etiqueta">Equipo de
                <select className="campo" value={nueva.equipo_de} onChange={(e) => setNueva({ ...nueva, equipo_de: e.target.value })}>
                  <option value="">Sin equipo fijo</option>
                  {encargados.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
                </select>
              </label>
            )}
            <button className="btn btn-primario">Añadir</button>
          </form>
          {errorP && <div className="error">{errorP}</div>}
          {personal.length === 0 && <p className="vacio">Añade primero a los encargados y después a sus trabajadores.</p>}
          {grupos.map((g) => (
            <div key={g.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="cab-equipo" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 14, background: g.encargado ? 'var(--celeste)' : '#EEF0F4' }}>
                <b style={{ flex: '1 1 180px' }}>{g.encargado ? `Equipo de ${g.encargado.nombre}` : 'Sin equipo fijo'}</b>
                <span className="ayuda">{g.miembros.length} {g.miembros.length === 1 ? 'persona' : 'personas'}</span>
                {g.encargado && (
                  <button type="button" className="btn btn-primario btn-peq" onClick={() => verEnlace(g.encargado)}>
                    {g.encargado.parte_token ? 'Enlace del parte' : 'Crear enlace del parte'}
                  </button>
                )}
                {g.encargado && <FilaAcciones p={g.encargado} />}
              </div>
              {g.miembros.map((p) => (
                <div key={p.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: '6px 4px 6px 24px', borderBottom: '1px solid #F0F3F8', opacity: p.activo ? 1 : 0.55 }}>
                  <span style={{ flex: '1 1 160px', fontWeight: 500 }}>{p.nombre}{!p.activo && <span className="ayuda"> · de baja</span>}</span>
                  <select className="campo" aria-label={`Equipo de ${p.nombre}`} value={p.equipo_de || ''} style={{ width: 200, height: 36, fontSize: 14 }}
                    onChange={(e) => actualizarPersona(p, { equipo_de: e.target.value || null })}>
                    <option value="">Sin equipo fijo</option>
                    {encargados.map((e) => <option key={e.id} value={e.id}>Equipo de {e.nombre}</option>)}
                  </select>
                  <FilaAcciones p={p} />
                </div>
              ))}
            </div>
          ))}
        </section>

        <section className="card seccion">
          <h2>Obras y sitios habituales</h2>
          <form onSubmit={anadirObra} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="fila">
              <label className="etiqueta">Nombre<input className="campo" value={obra.nombre} onChange={(e) => setObra({ ...obra, nombre: e.target.value })} placeholder="Ej. Obra Hellín" /></label>
              <label className="etiqueta" style={{ flexGrow: 2 }}>Dirección<input className="campo" value={obra.direccion} onChange={(e) => setObra({ ...obra, direccion: e.target.value })} placeholder="Calle, número, pueblo" /></label>
              <button type="button" className="btn btn-borde" onClick={buscar} disabled={!obra.direccion.trim() && !obra.nombre.trim()}>Buscar</button>
            </div>
            {resultados.map((r, i) => (
              <button type="button" key={i} className="alerta" style={{ border: 'none', textAlign: 'left' }}
                onClick={() => { setObra({ ...obra, direccion: obra.direccion || r.direccion, lat: r.lat, lng: r.lng }); setResultados([]) }}>
                <span><b>{r.nombre}</b><span className="ayuda" style={{ display: 'block' }}>{r.direccion}</span></span>
              </button>
            ))}
            <MapaLeaflet etiqueta="Mapa de obras" altura={320} grupos={mapaObras} onClickMapa={(lat, lng) => setObra((o) => ({ ...o, lat, lng }))} />
            <div className="fila" style={{ justifyContent: 'space-between' }}>
              <span className="ayuda" style={{ fontSize: 13 }}>{obra.lat != null ? 'Situada en el mapa (punto naranja).' : 'Busca la dirección o haz clic en el mapa para situarla.'}</span>
              <button className="btn btn-primario">Guardar obra</button>
            </div>
            {errorO && <div className="error">{errorO}</div>}
          </form>
          <div className="tabla-caja">
            <table>
              <thead><tr><th>Obra</th><th>Dirección</th><th>Mapa</th><th></th></tr></thead>
              <tbody>
                {obras.map((o) => (
                  <tr key={o.id} style={{ opacity: o.activo ? 1 : 0.55 }}>
                    <td style={{ fontWeight: 600 }}>{o.nombre}</td>
                    <td className="envolver">{o.direccion || '—'}</td>
                    <td>{enlaceMapa(o.lat, o.lng) ? <a href={enlaceMapa(o.lat, o.lng)} target="_blank" rel="noreferrer">Ver</a> : 'Sin situar'}</td>
                    <td><div className="acciones">
                      <button className="btn btn-suave btn-peq" onClick={() => alternarObra(o)}>{o.activo ? 'Archivar' : 'Recuperar'}</button>
                      <button className="btn btn-suave btn-peq" style={{ color: 'var(--error)' }} onClick={() => borrarObra(o)}>Borrar</button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {obras.length === 0 && <p className="vacio">Las obras que guardes aparecerán al escribir en el registro del día.</p>}
          </div>
        </section>
      </div>
      {enlace && (
        <div className="modal-fondo" role="dialog" aria-modal="true" aria-labelledby="titulo-enlace">
          <div className="modal" style={{ maxWidth: 520 }}>
            <h2 id="titulo-enlace" style={{ fontSize: 22 }}>Enlace del parte · {enlace.persona.nombre}</h2>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--texto-2)', lineHeight: 1.45 }}>
              Con este enlace rellena el parte del día desde el móvil, sin usuario ni PIN. Lo que envíe entra en el panel como «pendiente de revisar».
            </p>
            <input className="campo" readOnly value={enlace.url} onFocus={(e) => e.target.select()} aria-label="Enlace" style={{ fontSize: 13 }} />
            <div className="acciones">
              <button className="btn btn-primario" onClick={copiar}>Copiar enlace</button>
              <a className="btn btn-borde" href={`https://wa.me/?text=${textoWhatsApp()}`} target="_blank" rel="noreferrer">Enviar por WhatsApp</a>
            </div>
            <div className="acciones">
              <button className="btn btn-suave btn-peq" onClick={regenerarEnlace}>Crear uno nuevo</button>
              <button className="btn btn-suave btn-peq" onClick={quitarEnlace}>Desactivar</button>
            </div>
            <button className="btn btn-suave" onClick={() => setEnlace(null)}>Cerrar</button>
          </div>
        </div>
      )}
    </>
  )
}

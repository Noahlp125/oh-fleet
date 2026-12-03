import { useEffect, useState } from 'react'
import { supabase, mensajeError } from '../lib/supabase'
import { buscarDireccion } from '../lib/geocodificar'
import { enlaceMapa } from '../lib/geo'
import MapaLeaflet from '../components/MapaLeaflet.jsx'

export default function PersonalObras() {
  const [personal, setPersonal] = useState([])
  const [obras, setObras] = useState([])
  const [nueva, setNueva] = useState({ nombre: '', encargado: false })
  const [obra, setObra] = useState({ nombre: '', direccion: '', lat: null, lng: null })
  const [resultados, setResultados] = useState([])
  const [errorP, setErrorP] = useState('')
  const [errorO, setErrorO] = useState('')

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
    const { error } = await supabase.from('personal').insert({ nombre: nueva.nombre.trim(), encargado: nueva.encargado })
    if (error) return setErrorP(mensajeError(error))
    setNueva({ nombre: '', encargado: false })
    cargar()
  }
  async function actualizarPersona(p, cambios) {
    await supabase.from('personal').update(cambios).eq('id', p.id)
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

  const grupos = [
    { id: 'obras', color: '#0F2140', ruta: false, sitios: obras.filter((o) => o.activo).map((o) => ({ lat: o.lat, lng: o.lng, num: '', titulo: o.nombre, detalle: o.direccion })) },
    ...(obra.lat != null ? [{ id: 'nueva', color: '#D9822B', sitios: [{ lat: obra.lat, lng: obra.lng, num: '+', titulo: obra.nombre || 'Nueva obra' }] }] : []),
  ]

  return (
    <>
      <div className="admin-cab"><div><h1>Personal y obras</h1><p>Las listas que usas al apuntar el registro del día.</p></div></div>

      <div className="columnas" style={{ alignItems: 'flex-start' }}>
        <section className="card seccion">
          <h2>Personal</h2>
          <form className="fila" onSubmit={anadirPersona}>
            <label className="etiqueta" style={{ flexGrow: 2 }}>Nombre y apellidos<input className="campo" value={nueva.nombre} onChange={(e) => setNueva({ ...nueva, nombre: e.target.value })} placeholder="Ej. Juan Martínez" /></label>
            <label className="check" style={{ flex: '0 0 auto', height: 50, padding: '0 14px' }}>
              <input type="checkbox" checked={nueva.encargado} onChange={(e) => setNueva({ ...nueva, encargado: e.target.checked })} />
              <span style={{ fontSize: 14, fontWeight: 600 }}>Encargado</span>
            </label>
            <button className="btn btn-primario">Añadir</button>
          </form>
          {errorP && <div className="error">{errorP}</div>}
          <div className="tabla-caja">
            <table>
              <thead><tr><th>Nombre</th><th>Puesto</th><th>Estado</th><th></th></tr></thead>
              <tbody>
                {personal.map((p) => (
                  <tr key={p.id} style={{ opacity: p.activo ? 1 : 0.55 }}>
                    <td style={{ fontWeight: 600 }}>{p.nombre}</td>
                    <td><span className={`pill ${p.encargado ? 'pill-azul' : 'pill-claro'}`}>{p.encargado ? 'Encargado' : 'Trabajador'}</span></td>
                    <td>{p.activo ? 'Activo' : 'De baja'}</td>
                    <td><div className="acciones">
                      <button className="btn btn-suave btn-peq" onClick={() => renombrar(p)}>Renombrar</button>
                      <button className="btn btn-suave btn-peq" onClick={() => actualizarPersona(p, { encargado: !p.encargado })}>{p.encargado ? 'Quitar encargado' : 'Hacer encargado'}</button>
                      <button className="btn btn-suave btn-peq" onClick={() => actualizarPersona(p, { activo: !p.activo })}>{p.activo ? 'Dar de baja' : 'Reactivar'}</button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {personal.length === 0 && <p className="vacio">Añade a los encargados y al resto del personal.</p>}
          </div>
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
            <MapaLeaflet etiqueta="Mapa de obras" altura={320} grupos={grupos} onClickMapa={(lat, lng) => setObra((o) => ({ ...o, lat, lng }))} />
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
                    <td><button className="btn btn-suave btn-peq" onClick={() => alternarObra(o)}>{o.activo ? 'Archivar' : 'Recuperar'}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {obras.length === 0 && <p className="vacio">Las obras que guardes aparecerán al escribir en el registro del día.</p>}
          </div>
        </section>
      </div>
    </>
  )
}

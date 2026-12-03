import { useEffect, useState } from 'react'
import { supabase, mensajeError } from '../lib/supabase'
import { fechaHora, hora, km, localAIso } from '../lib/formato'
import { IcoAviso, IcoCoche, IcoKm } from '../components/Iconos.jsx'

export default function Panel({ irA }) {
  const [flota, setFlota] = useState([])
  const [alertas, setAlertas] = useState([])
  const [kmMes, setKmMes] = useState(null)
  const [busqueda, setBusqueda] = useState({ vehiculo: '', momento: '' })
  const [resultado, setResultado] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    supabase.rpc('estado_flota').then(({ data }) => {
      setFlota(data || [])
      if (data?.[0]) setBusqueda((b) => ({ ...b, vehiculo: data[0].vehiculo_id }))
    })
    supabase.rpc('alertas').then(({ data }) => setAlertas(data || []))
    const inicioMes = new Date()
    inicioMes.setDate(1)
    inicioMes.setHours(0, 0, 0, 0)
    supabase.from('desplazamientos').select('km_recorridos').gte('salida_at', inicioMes.toISOString())
      .then(({ data }) => setKmMes((data || []).reduce((s, d) => s + (d.km_recorridos || 0), 0)))
  }, [])

  async function buscar(e) {
    e.preventDefault()
    setError('')
    setResultado(null)
    if (!busqueda.vehiculo || !busqueda.momento) return setError('Elige vehículo, fecha y hora.')
    const { data, error } = await supabase.rpc('quien_conducia', {
      p_vehiculo_id: busqueda.vehiculo,
      p_momento: localAIso(busqueda.momento),
    })
    if (error) return setError(mensajeError(error))
    setResultado(data?.[0] ?? false)
  }

  const enUso = flota.filter((v) => v.en_uso).length

  return (
    <>
      <div className="admin-cab">
        <div>
          <h1 style={{ fontSize: 30 }}>Panel de flota</h1>
          <p>Sistema de gestión y trazabilidad de vehículos · OH Casas Modulares</p>
        </div>
      </div>

      <div className="kpis">
        <div className="card kpi destacado"><span className="circulo"><IcoCoche /></span><div><p>Vehículos en uso</p><b>{enUso}</b></div></div>
        <div className="card kpi"><span className="circulo"><IcoCoche /></span><div><p>Disponibles</p><b>{flota.length - enUso}</b></div></div>
        <div className="card kpi"><span className="circulo"><IcoKm /></span><div><p>Km este mes</p><b>{kmMes == null ? '—' : km(kmMes)}</b></div></div>
        <div className="card kpi celeste"><span className="circulo"><IcoAviso /></span><div><p>Alertas abiertas</p><b>{alertas.length}</b></div></div>
      </div>

      <div className="columnas">
        <section className="card seccion" style={{ flexGrow: 2 }}>
          <h2 style={{ fontSize: 21 }}>Estado de la flota</h2>
          <div className="tabla-caja">
            <table>
              <thead><tr><th>Vehículo</th><th>Matrícula</th><th>Responsable</th><th>Estado</th><th>Desde</th><th>Km</th></tr></thead>
              <tbody>
                {flota.map((v) => (
                  <tr key={v.vehiculo_id}>
                    <td style={{ fontWeight: 600 }}>{v.nombre}</td>
                    <td>{v.matricula}</td>
                    <td>{v.responsable ?? '—'}</td>
                    <td><span className={`pill ${v.en_uso ? 'pill-azul' : 'pill-claro'}`}>{v.en_uso ? 'En uso' : 'Disponible'}</span></td>
                    <td>{v.en_uso ? hora(v.desde) : '—'}</td>
                    <td>{km(v.km_actual)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {flota.length === 0 && <p className="vacio">No hay vehículos. Añádelos en «Vehículos».</p>}
          </div>
        </section>
        <section className="card seccion">
          <h2 style={{ fontSize: 21 }}>Alertas</h2>
          {alertas.length === 0 && <p className="vacio">Todo en orden.</p>}
          {alertas.slice(0, 8).map((a) => (
            <div className="alerta" key={a.tipo + a.referencia}><IcoAviso size={18} style={{ flex: 'none', marginTop: 1 }} />{a.descripcion}</div>
          ))}
          {alertas.length > 8 && <p className="vacio">Y {alertas.length - 8} más.</p>}
        </section>
      </div>

      <form className="card seccion resaltada" onSubmit={buscar}>
        <h2 style={{ fontSize: 21 }}>¿Quién usaba el vehículo?</h2>
        <p>Pon el vehículo, el día y la hora de la multa y se identifica al responsable.</p>
        <div className="fila">
          <label className="etiqueta" style={{ flexBasis: 240 }}>
            Vehículo
            <select className="campo" value={busqueda.vehiculo} onChange={(e) => setBusqueda({ ...busqueda, vehiculo: e.target.value })}>
              {flota.map((v) => <option key={v.vehiculo_id} value={v.vehiculo_id}>{v.nombre} · {v.matricula}</option>)}
            </select>
          </label>
          <label className="etiqueta">
            Fecha y hora
            <input className="campo" type="datetime-local" value={busqueda.momento} onChange={(e) => setBusqueda({ ...busqueda, momento: e.target.value })} />
          </label>
          <button className="btn btn-primario">Buscar</button>
        </div>
        {error && <div className="error">{error}</div>}
        {resultado === false && <div className="info">No hay ningún desplazamiento registrado para ese vehículo a esa hora.</div>}
        {resultado && (
          <div className="info" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
            <span>
              Responsable: <b>{resultado.conductor}</b>
              {resultado.acompanantes && <> · con {resultado.acompanantes}</>}
              {' · '}{fechaHora(resultado.salida_at)} – {resultado.devolucion_at ? hora(resultado.devolucion_at) : 'abierto'}
              {' · '}{km(resultado.km_inicial)} → {km(resultado.km_final)} km · {resultado.destino} · {resultado.motivo}
            </span>
            <button type="button" className="btn btn-borde btn-peq"
              onClick={() => irA('multas', { vehiculo_id: busqueda.vehiculo, momento: busqueda.momento })}>
              Registrar multa
            </button>
          </div>
        )}
      </form>
    </>
  )
}

import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fechaHora, km } from '../lib/formato'
import { enlaceMapa } from '../lib/geo'
import { exportarCSV, exportarExcel } from '../lib/exportar'
import { VerFoto } from '../components/Foto.jsx'

export default function Desplazamientos() {
  const [filas, setFilas] = useState([])
  const [trabajadores, setTrabajadores] = useState([])
  const [vehiculos, setVehiculos] = useState([])
  const [filtro, setFiltro] = useState({ conductor: '', vehiculo: '', desde: '', hasta: '' })
  const [cargando, setCargando] = useState(false)

  useEffect(() => {
    supabase.from('profiles').select('id, nombre').order('nombre').then(({ data }) => setTrabajadores(data || []))
    supabase.from('vehiculos').select('id, nombre, matricula').order('nombre').then(({ data }) => setVehiculos(data || []))
  }, [])

  useEffect(() => {
    setCargando(true)
    let q = supabase
      .from('desplazamientos')
      .select('*, vehiculo:vehiculos(nombre, matricula), conductor:profiles(nombre), acompanantes(nombre)')
      .order('salida_at', { ascending: false })
      .limit(500)
    if (filtro.conductor) q = q.eq('conductor_id', filtro.conductor)
    if (filtro.vehiculo) q = q.eq('vehiculo_id', filtro.vehiculo)
    if (filtro.desde) q = q.gte('salida_at', new Date(filtro.desde + 'T00:00').toISOString())
    if (filtro.hasta) q = q.lte('salida_at', new Date(filtro.hasta + 'T23:59:59').toISOString())
    q.then(({ data }) => { setFilas(data || []); setCargando(false) })
  }, [filtro])

  const paraExportar = () => filas.map((d) => ({
    Conductor: d.conductor?.nombre,
    Acompañantes: (d.acompanantes || []).map((a) => a.nombre).join(', '),
    Vehículo: d.vehiculo?.nombre,
    Matrícula: d.vehiculo?.matricula,
    Salida: fechaHora(d.salida_at),
    Devolución: d.devolucion_at ? fechaHora(d.devolucion_at) : 'Abierto',
    'Km inicial': d.km_inicial,
    'Km final': d.km_final,
    'Km recorridos': d.km_recorridos,
    Destino: d.destino,
    Motivo: d.motivo,
    Incidencias: d.incidencias,
    Observaciones: d.observaciones,
    'Ubicación salida': enlaceMapa(d.salida_lat, d.salida_lng),
    'Ubicación devolución': enlaceMapa(d.devolucion_lat, d.devolucion_lng),
  }))

  return (
    <>
      <div className="admin-cab">
        <div><h1 style={{ fontSize: 30 }}>Desplazamientos</h1><p>Historial completo de uso de la flota.</p></div>
        <div className="acciones">
          <button className="btn btn-borde" onClick={() => exportarCSV(paraExportar(), 'oh-fleet-desplazamientos')}>Exportar CSV</button>
          <button className="btn btn-primario" onClick={() => exportarExcel(paraExportar(), 'oh-fleet-desplazamientos', 'Desplazamientos')}>Exportar Excel</button>
        </div>
      </div>

      <section className="card seccion">
        <div className="fila">
          <label className="etiqueta">Trabajador
            <select className="campo" value={filtro.conductor} onChange={(e) => setFiltro({ ...filtro, conductor: e.target.value })}>
              <option value="">Todos</option>
              {trabajadores.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
            </select>
          </label>
          <label className="etiqueta">Vehículo
            <select className="campo" value={filtro.vehiculo} onChange={(e) => setFiltro({ ...filtro, vehiculo: e.target.value })}>
              <option value="">Todos</option>
              {vehiculos.map((v) => <option key={v.id} value={v.id}>{v.nombre} · {v.matricula}</option>)}
            </select>
          </label>
          <label className="etiqueta">Desde<input className="campo" type="date" value={filtro.desde} onChange={(e) => setFiltro({ ...filtro, desde: e.target.value })} /></label>
          <label className="etiqueta">Hasta<input className="campo" type="date" value={filtro.hasta} onChange={(e) => setFiltro({ ...filtro, hasta: e.target.value })} /></label>
        </div>
        <div className="tabla-caja">
          <table>
            <thead><tr><th>Conductor</th><th>Acompañantes</th><th>Vehículo</th><th>Salida</th><th>Devolución</th><th>Km</th><th>Destino</th><th>Motivo</th><th>Incidencias</th><th>Fotos km</th><th>Ubicación</th></tr></thead>
            <tbody>
              {filas.map((d) => (
                <tr key={d.id}>
                  <td style={{ fontWeight: 600 }}>{d.conductor?.nombre}</td>
                  <td className="envolver">{(d.acompanantes || []).map((a) => a.nombre).join(', ') || '—'}</td>
                  <td>{d.vehiculo?.nombre}</td>
                  <td>{fechaHora(d.salida_at)}</td>
                  <td>{d.devolucion_at ? fechaHora(d.devolucion_at) : <span className="pill pill-azul">Abierto</span>}</td>
                  <td>{km(d.km_recorridos)}</td>
                  <td className="envolver">{d.destino}</td>
                  <td>{d.motivo}</td>
                  <td className="envolver">{d.incidencias || '—'}</td>
                  <td><div className="acciones"><VerFoto ruta={d.foto_km_salida} texto="Salida" />{d.foto_km_devolucion && <VerFoto ruta={d.foto_km_devolucion} texto="Llegada" />}</div></td>
                  <td>
                    {enlaceMapa(d.salida_lat, d.salida_lng) && <a href={enlaceMapa(d.salida_lat, d.salida_lng)} target="_blank" rel="noreferrer">Salida</a>}
                    {enlaceMapa(d.devolucion_lat, d.devolucion_lng) && <> · <a href={enlaceMapa(d.devolucion_lat, d.devolucion_lng)} target="_blank" rel="noreferrer">Llegada</a></>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!cargando && filas.length === 0 && <p className="vacio">No hay desplazamientos con estos filtros.</p>}
        </div>
      </section>
    </>
  )
}

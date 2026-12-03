import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { euros, fechaHora, km } from '../lib/formato'
import { exportarCSV, exportarExcel } from '../lib/exportar'
import { VerFoto } from '../components/Foto.jsx'

export default function Repostajes() {
  const [filas, setFilas] = useState([])
  const [vehiculos, setVehiculos] = useState([])
  const [filtro, setFiltro] = useState({ vehiculo: '', desde: '', hasta: '' })

  useEffect(() => {
    supabase.from('vehiculos').select('id, nombre, matricula').order('nombre').then(({ data }) => setVehiculos(data || []))
  }, [])

  useEffect(() => {
    let q = supabase.from('repostajes').select('*, vehiculo:vehiculos(nombre, matricula), conductor:profiles(nombre)')
      .order('fecha', { ascending: false }).limit(500)
    if (filtro.vehiculo) q = q.eq('vehiculo_id', filtro.vehiculo)
    if (filtro.desde) q = q.gte('fecha', new Date(filtro.desde + 'T00:00').toISOString())
    if (filtro.hasta) q = q.lte('fecha', new Date(filtro.hasta + 'T23:59:59').toISOString())
    q.then(({ data }) => setFilas(data || []))
  }, [filtro])

  const totalL = filas.reduce((s, r) => s + Number(r.litros || 0), 0)
  const totalE = filas.reduce((s, r) => s + Number(r.importe || 0), 0)

  const paraExportar = () => filas.map((r) => ({
    Fecha: fechaHora(r.fecha),
    Vehículo: r.vehiculo?.nombre,
    Matrícula: r.vehiculo?.matricula,
    Conductor: r.conductor?.nombre,
    Litros: r.litros,
    Importe: r.importe,
    '€/L': r.litros ? (r.importe / r.litros).toFixed(3) : '',
    Km: r.km,
  }))

  return (
    <>
      <div className="admin-cab">
        <div><h1>Repostajes</h1><p>{filas.length} repostajes · {totalL.toLocaleString('es-ES', { maximumFractionDigits: 1 })} L · {euros(totalE)}</p></div>
        <div className="acciones">
          <button className="btn btn-borde" onClick={() => exportarCSV(paraExportar(), 'oh-fleet-repostajes')}>Exportar CSV</button>
          <button className="btn btn-primario" onClick={() => exportarExcel(paraExportar(), 'oh-fleet-repostajes', 'Repostajes')}>Exportar Excel</button>
        </div>
      </div>
      <section className="card seccion">
        <div className="fila">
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
            <thead><tr><th>Fecha</th><th>Vehículo</th><th>Conductor</th><th>Litros</th><th>Importe</th><th>€/L</th><th>Km</th><th>Ticket</th></tr></thead>
            <tbody>
              {filas.map((r) => (
                <tr key={r.id}>
                  <td>{fechaHora(r.fecha)}</td>
                  <td style={{ fontWeight: 600 }}>{r.vehiculo?.nombre}</td>
                  <td>{r.conductor?.nombre ?? '—'}</td>
                  <td>{Number(r.litros).toLocaleString('es-ES')}</td>
                  <td>{euros(r.importe)}</td>
                  <td>{r.litros ? (r.importe / r.litros).toLocaleString('es-ES', { maximumFractionDigits: 3 }) : '—'}</td>
                  <td>{km(r.km)}</td>
                  <td><VerFoto ruta={r.ticket_path} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {filas.length === 0 && <p className="vacio">No hay repostajes.</p>}
        </div>
      </section>
    </>
  )
}

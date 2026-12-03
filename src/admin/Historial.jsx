import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { cargarCatalogo, equipoTexto, SELECT_REGISTRO, sitiosTexto } from '../lib/registros'
import { fechaCortaISO, hoyISO, horaCorta, sumarDias } from '../lib/fechas'
import { exportarCSV, exportarExcel } from '../lib/exportar'

export default function Historial({ irA }) {
  const [cat, setCat] = useState({ personal: [], vehiculos: [], obras: [] })
  const [filas, setFilas] = useState([])
  const [filtro, setFiltro] = useState({ desde: sumarDias(hoyISO(), -30), hasta: hoyISO(), encargado: '', persona: '', vehiculo: '', texto: '', incidencias: false })
  const [cargando, setCargando] = useState(false)

  useEffect(() => { cargarCatalogo().then(setCat) }, [])

  async function cargar() {
    setCargando(true)
    let q = supabase.from('registros').select(SELECT_REGISTRO).order('fecha', { ascending: false }).limit(1000)
    if (filtro.desde) q = q.gte('fecha', filtro.desde)
    if (filtro.hasta) q = q.lte('fecha', filtro.hasta)
    if (filtro.encargado) q = q.eq('encargado_id', filtro.encargado)
    if (filtro.vehiculo) q = q.eq('vehiculo_id', filtro.vehiculo)
    if (filtro.incidencias) q = q.not('incidencias', 'is', null)
    const { data } = await q
    setFilas(data || [])
    setCargando(false)
  }
  useEffect(() => { cargar() }, [filtro.desde, filtro.hasta, filtro.encargado, filtro.vehiculo, filtro.incidencias])

  const texto = filtro.texto.trim().toLowerCase()
  const visibles = filas.filter((r) =>
    (!filtro.persona || (r.registro_personas || []).some((p) => p.persona_id === filtro.persona)) &&
    (!texto || [sitiosTexto(r), r.actividad, r.incidencias].join(' ').toLowerCase().includes(texto)))

  async function revisar(r) {
    await supabase.from('registros').update({ incidencia_revisada: !r.incidencia_revisada }).eq('id', r.id)
    cargar()
  }

  const paraExportar = () => visibles.map((r) => ({
    Fecha: r.fecha,
    Encargado: r.encargado?.nombre,
    Equipo: equipoTexto(r),
    Vehículo: r.vehiculo ? r.vehiculo.nombre : 'Sin vehículo',
    Matrícula: r.vehiculo?.matricula ?? '',
    Conductor: r.conductor?.nombre ?? '',
    Desde: horaCorta(r.hora_salida),
    Hasta: horaCorta(r.hora_vuelta),
    Sitios: sitiosTexto(r),
    'Qué hicieron': r.actividad,
    Incidencias: r.incidencias,
  }))
  const f = (k, v) => setFiltro({ ...filtro, [k]: v })

  return (
    <>
      <div className="admin-cab">
        <div><h1>Historial</h1><p>{visibles.length} registros. Busca por días, personas, vehículos u obras.</p></div>
        <div className="acciones">
          <button className="btn btn-borde" onClick={() => exportarCSV(paraExportar(), 'oh-fleet-historial')}>Exportar CSV</button>
          <button className="btn btn-primario" onClick={() => exportarExcel(paraExportar(), 'oh-fleet-historial', 'Historial')}>Exportar Excel</button>
        </div>
      </div>
      <section className="card seccion">
        <div className="fila">
          <label className="etiqueta" style={{ flexBasis: 150 }}>Desde<input className="campo" type="date" value={filtro.desde} onChange={(e) => f('desde', e.target.value)} /></label>
          <label className="etiqueta" style={{ flexBasis: 150 }}>Hasta<input className="campo" type="date" value={filtro.hasta} onChange={(e) => f('hasta', e.target.value)} /></label>
          <label className="etiqueta">Encargado
            <select className="campo" value={filtro.encargado} onChange={(e) => f('encargado', e.target.value)}>
              <option value="">Todos</option>
              {cat.personal.filter((p) => p.encargado).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </label>
          <label className="etiqueta">Persona
            <select className="campo" value={filtro.persona} onChange={(e) => f('persona', e.target.value)}>
              <option value="">Todas</option>
              {cat.personal.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </label>
          <label className="etiqueta">Vehículo
            <select className="campo" value={filtro.vehiculo} onChange={(e) => f('vehiculo', e.target.value)}>
              <option value="">Todos</option>
              {cat.vehiculos.map((v) => <option key={v.id} value={v.id}>{v.nombre} · {v.matricula}</option>)}
            </select>
          </label>
          <label className="etiqueta">Obra, sitio o texto<input className="campo" value={filtro.texto} onChange={(e) => f('texto', e.target.value)} placeholder="Ej. Hellín" /></label>
          <label className="check" style={{ flex: '0 0 auto', height: 50, padding: '0 14px' }}>
            <input type="checkbox" checked={filtro.incidencias} onChange={(e) => f('incidencias', e.target.checked)} />
            <span style={{ fontSize: 14, fontWeight: 600 }}>Solo con incidencias</span>
          </label>
        </div>
        <div className="tabla-caja">
          <table>
            <thead><tr><th>Fecha</th><th>Encargado</th><th>Equipo</th><th>Vehículo</th><th>Conductor</th><th>Horas</th><th>Sitios</th><th>Qué hicieron</th><th>Incidencias</th><th></th></tr></thead>
            <tbody>
              {visibles.map((r) => (
                <tr key={r.id}>
                  <td style={{ textTransform: 'capitalize' }}>{fechaCortaISO(r.fecha)}</td>
                  <td style={{ fontWeight: 600 }}>{r.encargado?.nombre}</td>
                  <td className="envolver">{equipoTexto(r)}</td>
                  <td>{r.vehiculo?.nombre ?? '—'}</td>
                  <td>{r.conductor?.nombre ?? '—'}</td>
                  <td>{horaCorta(r.hora_salida)}{r.hora_vuelta ? `–${horaCorta(r.hora_vuelta)}` : ''}</td>
                  <td className="envolver">{sitiosTexto(r) || '—'}</td>
                  <td className="envolver">{r.actividad || '—'}</td>
                  <td className="envolver">
                    {r.incidencias ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
                        {r.incidencias}
                        <button className={`btn btn-peq ${r.incidencia_revisada ? 'btn-suave' : 'btn-primario'}`} onClick={() => revisar(r)}>
                          {r.incidencia_revisada ? 'Revisada · reabrir' : 'Marcar revisada'}
                        </button>
                      </div>
                    ) : '—'}
                  </td>
                  <td><button className="btn btn-suave btn-peq" onClick={() => irA('consulta', r.fecha)}>Ver en mapa</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!cargando && visibles.length === 0 && <p className="vacio">No hay registros con estos filtros.</p>}
        </div>
      </section>
    </>
  )
}

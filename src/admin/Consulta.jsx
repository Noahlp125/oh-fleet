import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { cargarCatalogo, equipoTexto, ordenarSitios, SELECT_REGISTRO, sitiosTexto } from '../lib/registros'
import { fechaLargaISO, hoyISO, horaCorta, sumarDias } from '../lib/fechas'
import { exportarExcel } from '../lib/exportar'
import MapaLeaflet, { COLORES } from '../components/MapaLeaflet.jsx'

export default function Consulta({ fechaInicial, irA }) {
  const [fecha, setFecha] = useState(fechaInicial || hoyISO())
  const [cat, setCat] = useState({ personal: [], vehiculos: [], obras: [] })
  const [registros, setRegistros] = useState([])
  const [filtro, setFiltro] = useState('')
  const [destacado, setDestacado] = useState(null)
  const [busca, setBusca] = useState({ vehiculo: '', hora: '' })

  useEffect(() => { cargarCatalogo().then(setCat) }, [])
  useEffect(() => {
    setDestacado(null)
    supabase.from('registros').select(SELECT_REGISTRO).eq('fecha', fecha).then(({ data }) => setRegistros(data || []))
  }, [fecha])

  // Color fijo por encargado (mismo color todos los días)
  const encargados = cat.personal.filter((p) => p.encargado)
  const colorDe = (id) => COLORES[Math.max(0, encargados.findIndex((e) => e.id === id)) % COLORES.length]

  const visibles = registros
    .filter((r) => !filtro || r.encargado_id === filtro)
    .sort((a, b) => a.encargado.nombre.localeCompare(b.encargado.nombre))

  const grupos = visibles.map((r) => ({
    id: r.id,
    color: colorDe(r.encargado_id),
    sitios: ordenarSitios(r).map((s, i) => ({
      lat: s.lat, lng: s.lng, num: i + 1, titulo: s.nombre,
      detalle: `${r.encargado.nombre}${r.vehiculo ? ' · ' + r.vehiculo.nombre : ''}${s.hora ? ' · ' + horaCorta(s.hora) : ''}`,
    })),
  }))

  // ¿Quién llevaba el vehículo? (con los registros del día cargados)
  const enUso = registros.filter((r) => r.vehiculo_id)
  const vehiculoBusca = busca.vehiculo || enUso[0]?.vehiculo_id || ''
  const resultado = (() => {
    if (!vehiculoBusca) return null
    const r = registros.find((x) => x.vehiculo_id === vehiculoBusca &&
      (!busca.hora || ((!x.hora_salida || horaCorta(x.hora_salida) <= busca.hora) && (!x.hora_vuelta || horaCorta(x.hora_vuelta) >= busca.hora))))
    return r || false
  })()

  function exportar() {
    exportarExcel(visibles.map((r) => ({
      Fecha: r.fecha,
      Encargado: r.encargado?.nombre,
      Equipo: equipoTexto(r),
      Vehículo: r.vehiculo ? `${r.vehiculo.nombre} · ${r.vehiculo.matricula}` : 'Sin vehículo',
      Conductor: r.conductor?.nombre ?? '',
      Desde: horaCorta(r.hora_salida),
      Hasta: horaCorta(r.hora_vuelta),
      Sitios: sitiosTexto(r),
      'Qué hicieron': r.actividad,
      Incidencias: r.incidencias,
    })), `oh-fleet-${fecha}`, 'Día')
  }

  return (
    <>
      <div className="admin-cab">
        <div><h1>Consulta por día</h1><p>Dónde estuvo cada equipo y qué ruta hizo cada vehículo.</p></div>
        <div className="acciones" style={{ alignItems: 'center' }}>
          <button className="circulo-btn" aria-label="Día anterior" onClick={() => setFecha(sumarDias(fecha, -1))}>‹</button>
          <input className="campo" type="date" aria-label="Día" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} style={{ width: 170, background: '#fff' }} />
          <button className="circulo-btn" aria-label="Día siguiente" onClick={() => setFecha(sumarDias(fecha, 1))}>›</button>
          <select className="campo" aria-label="Filtrar por equipo" value={filtro} onChange={(e) => setFiltro(e.target.value)} style={{ width: 200, background: '#fff' }}>
            <option value="">Todos los equipos</option>
            {encargados.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
          </select>
          <button className="btn btn-primario" onClick={exportar} disabled={!visibles.length}>Exportar día</button>
        </div>
      </div>
      <p style={{ margin: '-10px 0 0', fontWeight: 600 }}>{fechaLargaISO(fecha)}</p>

      <div className="columnas" style={{ alignItems: 'flex-start' }}>
        <section className="card seccion" style={{ flexGrow: 2, flexBasis: 520, padding: 12 }}>
          <MapaLeaflet etiqueta="Mapa del día" grupos={grupos} destacado={destacado} altura={620} />
        </section>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {visibles.length === 0 && (
            <div className="card seccion">
              <p className="vacio">No hay nada registrado este día.</p>
              {fecha === hoyISO() && <button className="btn btn-primario" style={{ alignSelf: 'flex-start' }} onClick={() => irA('registro')}>Ir al registro de hoy</button>}
            </div>
          )}
          {visibles.map((r) => (
            <button key={r.id} className="card" onClick={() => setDestacado(destacado === r.id ? null : r.id)}
              style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'left', border: destacado === r.id ? `2px solid ${colorDe(r.encargado_id)}` : undefined }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%' }}>
                <span style={{ width: 12, height: 12, borderRadius: 6, background: colorDe(r.encargado_id), flex: 'none' }}></span>
                <b>{r.encargado.nombre}</b>
                <span style={{ marginLeft: 'auto', fontSize: 13, color: 'var(--gris)' }}>{horaCorta(r.hora_salida)}{r.hora_vuelta ? `–${horaCorta(r.hora_vuelta)}` : ''}</span>
              </span>
              <span style={{ fontSize: 13, color: 'var(--texto-2)' }}>
                {equipoTexto(r) || r.encargado.nombre}
                {r.vehiculo ? ` · ${r.vehiculo.nombre}, conducía ${r.conductor?.nombre ?? '—'}` : ' · Sin vehículo'}
              </span>
              {sitiosTexto(r) && <span style={{ fontSize: 13, color: 'var(--texto-2)' }}>{ordenarSitios(r).map((s, i) => `${i + 1}. ${s.nombre}`).join(' · ')}</span>}
              {!r.revisado && <span className="pill" style={{ background: '#FDF0E4', color: '#8A4B0F', alignSelf: 'flex-start' }}>Enviado por el encargado · por revisar</span>}
              {r.actividad && <span style={{ fontSize: 14 }}>{r.actividad}</span>}
              {r.incidencias && <span style={{ fontSize: 13, padding: '8px 12px', borderRadius: 12, background: '#FDF0E4', color: '#8A4B0F' }}>Incidencia: {r.incidencias}</span>}
            </button>
          ))}

          {enUso.length > 0 && (
            <div className="card seccion resaltada" style={{ padding: 18 }}>
              <h2 style={{ fontSize: 17 }}>¿Quién llevaba el vehículo?</h2>
              <div className="rejilla-2">
                <label className="etiqueta">Vehículo
                  <select className="campo" value={vehiculoBusca} onChange={(e) => setBusca({ ...busca, vehiculo: e.target.value })}>
                    {[...new Map(enUso.map((r) => [r.vehiculo_id, r.vehiculo])).values()].map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}
                  </select>
                </label>
                <label className="etiqueta">Hora<input className="campo" type="time" value={busca.hora} onChange={(e) => setBusca({ ...busca, hora: e.target.value })} /></label>
              </div>
              {resultado && (
                <p style={{ margin: 0, padding: '12px 14px', borderRadius: 14, background: '#fff', fontSize: 14, lineHeight: 1.45 }}>
                  Conducía <b>{resultado.conductor?.nombre ?? '—'}</b> (equipo de {resultado.encargado.nombre})
                  {resultado.hora_salida && <>, entre las {horaCorta(resultado.hora_salida)} y las {horaCorta(resultado.hora_vuelta) || '—'}</>}.
                </p>
              )}
              {resultado === false && <p style={{ margin: 0, padding: '12px 14px', borderRadius: 14, background: '#fff', fontSize: 14 }}>Ese vehículo no estaba apuntado en ningún equipo a esa hora.</p>}
              <button className="btn btn-borde btn-peq" style={{ alignSelf: 'flex-start' }}
                onClick={() => irA('multas', { vehiculo_id: vehiculoBusca, momento: `${fecha}T${busca.hora || '12:00'}` })}>Registrar una multa</button>
            </div>
          )}
        </section>
      </div>
    </>
  )
}

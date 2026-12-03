import { Fragment, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fechaHora } from '../lib/formato'

const TABLAS = {
  vehiculos: 'Vehículos', desplazamientos: 'Desplazamientos', multas: 'Multas', incidencias: 'Incidencias',
  profiles: 'Administradores', vencimientos: 'Caducidades', repostajes: 'Repostajes',
  registros: 'Registro diario', personal: 'Personal', obras: 'Obras',
}
const ACCIONES = { INSERT: 'Alta', UPDATE: 'Cambio', DELETE: 'Borrado' }
const OCULTOS = new Set(['id', 'created_at', 'ultimo_acceso'])

// Resume qué campos cambiaron en un UPDATE
function resumen(r) {
  if (r.accion !== 'UPDATE') {
    const f = r.despues || r.antes || {}
    return f.nombre || f.fecha || f.descripcion || f.tipo || f.destino || f.matricula || ''
  }
  const cambios = Object.keys(r.despues || {})
    .filter((k) => !OCULTOS.has(k) && JSON.stringify(r.antes?.[k]) !== JSON.stringify(r.despues?.[k]))
    .map((k) => `${k}: ${r.antes?.[k] ?? '—'} → ${r.despues?.[k] ?? '—'}`)
  return cambios.join(' · ')
}

export default function Auditoria() {
  const [filas, setFilas] = useState([])
  const [tabla, setTabla] = useState('')
  const [abierta, setAbierta] = useState(null)

  useEffect(() => {
    let q = supabase.from('auditoria').select('*').order('created_at', { ascending: false }).limit(300)
    if (tabla) q = q.eq('tabla', tabla)
    q.then(({ data }) => setFilas(data || []))
  }, [tabla])

  return (
    <>
      <div className="admin-cab"><div><h1>Registro de cambios</h1><p>Quién creó, cambió o borró cada dato. No se puede modificar desde la app.</p></div></div>
      <section className="card seccion">
        <div className="fila">
          <label className="etiqueta" style={{ maxWidth: 260 }}>Sección
            <select className="campo" value={tabla} onChange={(e) => setTabla(e.target.value)}>
              <option value="">Todas</option>
              {Object.entries(TABLAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        </div>
        <div className="tabla-caja">
          <table>
            <thead><tr><th>Fecha</th><th>Usuario</th><th>Sección</th><th>Acción</th><th>Detalle</th><th></th></tr></thead>
            <tbody>
              {filas.map((r) => (
                <Fragment key={r.id}>
                  <tr>
                    <td>{fechaHora(r.created_at)}</td>
                    <td>{r.usuario_nombre}</td>
                    <td>{TABLAS[r.tabla] ?? r.tabla}</td>
                    <td><span className={`pill ${r.accion === 'DELETE' ? 'pill-azul' : 'pill-claro'}`}>{ACCIONES[r.accion]}</span></td>
                    <td className="envolver" style={{ maxWidth: 520 }}>{resumen(r)}</td>
                    <td><button className="btn btn-suave btn-peq" onClick={() => setAbierta(abierta === r.id ? null : r.id)}>{abierta === r.id ? 'Ocultar' : 'Ver todo'}</button></td>
                  </tr>
                  {abierta === r.id && (
                    <tr>
                      <td colSpan={6} style={{ whiteSpace: 'pre-wrap', fontFamily: 'ui-monospace, monospace', fontSize: 12, background: 'var(--campo)' }}>
                        {r.antes && <>ANTES{'\n'}{JSON.stringify(r.antes, null, 2)}{'\n\n'}</>}
                        {r.despues && <>DESPUÉS{'\n'}{JSON.stringify(r.despues, null, 2)}</>}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
          {filas.length === 0 && <p className="vacio">Sin cambios registrados.</p>}
        </div>
      </section>
    </>
  )
}

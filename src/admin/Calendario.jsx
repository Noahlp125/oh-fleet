import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { cargarCatalogo } from '../lib/registros'
import { hoyISO } from '../lib/fechas'
import { COLORES } from '../components/MapaLeaflet.jsx'

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const pad = (n) => String(n).padStart(2, '0')

function moverMes(mes, n) {
  const [a, m] = mes.split('-').map(Number)
  const d = new Date(a, m - 1 + n, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

export default function Calendario({ irA }) {
  const hoy = hoyISO()
  const [mes, setMes] = useState(hoy.slice(0, 7))
  const [cat, setCat] = useState({ personal: [], vehiculos: [], obras: [] })
  const [registros, setRegistros] = useState([])

  const [anio, numMes] = mes.split('-').map(Number)
  const diasMes = new Date(anio, numMes, 0).getDate()
  const primero = `${mes}-01`
  const ultimo = `${mes}-${pad(diasMes)}`

  useEffect(() => { cargarCatalogo().then(setCat) }, [])
  useEffect(() => {
    supabase.from('registros').select('fecha, encargado_id, vehiculo_id, incidencias, incidencia_revisada, revisado')
      .gte('fecha', primero).lte('fecha', ultimo)
      .then(({ data }) => setRegistros(data || []))
  }, [mes])

  const encargados = cat.personal.filter((p) => p.encargado)
  const activos = encargados.filter((p) => p.activo)
  const colorDe = (id) => COLORES[Math.max(0, encargados.findIndex((e) => e.id === id)) % COLORES.length]

  // Casillas: huecos hasta el lunes + días del mes
  const desfase = (new Date(anio, numMes - 1, 1).getDay() + 6) % 7
  const casillas = [...Array(desfase).fill(null), ...Array.from({ length: diasMes }, (_, i) => `${mes}-${pad(i + 1)}`)]

  const nombreMes = new Date(anio, numMes - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })
  const totalMes = registros.length
  const conIncidencia = registros.filter((r) => r.incidencias && !r.incidencia_revisada).length

  return (
    <>
      <div className="admin-cab">
        <div><h1>Calendario</h1><p>{totalMes} {totalMes === 1 ? 'registro' : 'registros'} este mes{conIncidencia ? ` · ${conIncidencia} ${conIncidencia === 1 ? 'incidencia' : 'incidencias'} sin revisar` : ''}. Pulsa un día para verlo en el mapa.</p></div>
        <div className="acciones" style={{ alignItems: 'center' }}>
          <button className="circulo-btn" aria-label="Mes anterior" onClick={() => setMes(moverMes(mes, -1))}>‹</button>
          <b style={{ minWidth: 170, textAlign: 'center', fontSize: 17 }}>{nombreMes.charAt(0).toUpperCase() + nombreMes.slice(1)}</b>
          <button className="circulo-btn" aria-label="Mes siguiente" onClick={() => setMes(moverMes(mes, 1))}>›</button>
          {mes !== hoy.slice(0, 7) && <button className="btn btn-suave btn-peq" onClick={() => setMes(hoy.slice(0, 7))}>Hoy</button>}
        </div>
      </div>

      <section className="card seccion" style={{ padding: 18 }}>
        <div className="leyenda">
          {encargados.map((e) => (
            <span key={e.id}><i style={{ background: colorDe(e.id) }}></i>{e.nombre}</span>
          ))}
          <span><i className="sin-revisar" style={{ borderColor: 'var(--gris)' }}></i>Parte enviado, por revisar</span>
          <span><i className="inc"></i>Incidencia sin revisar</span>
        </div>
        <div className="calendario">
          {DIAS.map((d) => <div key={d} className="cal-cab">{d}</div>)}
          {casillas.map((f, i) => {
            if (!f) return <div key={'v' + i} className="cal-dia vacio-dia" aria-hidden="true" />
            const delDia = registros.filter((r) => r.fecha === f)
            const hechos = new Set(delDia.map((r) => r.encargado_id))
            const faltan = activos.filter((e) => !hechos.has(e.id)).length
            const incidencia = delDia.some((r) => r.incidencias && !r.incidencia_revisada)
            const futuro = f > hoy
            const finde = [5, 6].includes(i % 7)
            const porRevisar = delDia.filter((r) => !r.revisado).length
            const estado = delDia.length === 0 ? 'vacio' : porRevisar ? 'revisar' : faltan > 0 ? 'parcial' : 'completo'
            return (
              <button key={f} className={`cal-dia ${f === hoy ? 'hoy' : ''} ${finde ? 'finde' : ''}`}
                aria-label={`${Number(f.slice(8))}: ${delDia.length} registros${faltan && !futuro ? `, faltan ${faltan}` : ''}`}
                onClick={() => irA(delDia.length ? 'consulta' : 'registro', f)} disabled={futuro}>
                <span className="cal-num">{Number(f.slice(8))}</span>
                <span className="cal-puntos">
                  {delDia.map((r) => <i key={r.encargado_id} className={r.revisado ? '' : 'sin-revisar'} style={{ background: r.revisado ? colorDe(r.encargado_id) : 'transparent', borderColor: colorDe(r.encargado_id) }} title={encargados.find((e) => e.id === r.encargado_id)?.nombre + (r.revisado ? '' : ' · por revisar')}></i>)}
                  {incidencia && <i className="inc" title="Incidencia sin revisar"></i>}
                </span>
                {!futuro && activos.length > 0 && (
                  <span className={`cal-estado ${estado}`}>
                    {estado === 'completo' ? 'Completo' : estado === 'revisar' ? `${porRevisar} por revisar` : estado === 'parcial' ? `Faltan ${faltan}` : finde ? '' : 'Sin registrar'}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </section>
    </>
  )
}

import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { supabase } from '../lib/supabase'
import { hora, iniciales } from '../lib/formato'
import { enlaceMapa } from '../lib/geo'

const ALBACETE = [38.9943, -1.8585]
const REFRESCO_MS = 30000
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const minutosDesde = (iso) => Math.round((Date.now() - new Date(iso)) / 60000)

export default function Mapa() {
  const caja = useRef(null)
  const mapa = useRef(null)
  const capa = useRef(null)
  const ruta = useRef(null)
  const encuadrado = useRef(false)
  const [posiciones, setPosiciones] = useState([])
  const [actualizado, setActualizado] = useState(null)
  const [seleccion, setSeleccion] = useState(null)

  // Crear el mapa una sola vez (OpenStreetMap, gratis y sin clave)
  useEffect(() => {
    mapa.current = L.map(caja.current, { zoomControl: true }).setView(ALBACETE, 9)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(mapa.current)
    capa.current = L.layerGroup().addTo(mapa.current)
    ruta.current = L.layerGroup().addTo(mapa.current)
    return () => mapa.current.remove()
  }, [])

  async function cargar() {
    const { data } = await supabase.rpc('posiciones_actuales')
    setPosiciones(data || [])
    setActualizado(new Date())
  }

  useEffect(() => {
    cargar()
    const t = setInterval(cargar, REFRESCO_MS)
    return () => clearInterval(t)
  }, [])

  // Pintar marcadores
  useEffect(() => {
    if (!capa.current) return
    capa.current.clearLayers()
    const conPos = posiciones.filter((p) => p.lat != null)
    conPos.forEach((p) => {
      const antiguo = minutosDesde(p.momento) > 15
      const icono = L.divIcon({
        className: '',
        html: `<div class="marcador${antiguo ? ' antiguo' : ''}">${esc(iniciales(p.conductor))}</div>`,
        iconSize: [38, 38],
        iconAnchor: [19, 19],
      })
      const origen = p.origen === 'directo' ? `Actualizada a las ${hora(p.momento)} (hace ${minutosDesde(p.momento)} min)` : `Punto de salida (${hora(p.momento)})`
      L.marker([p.lat, p.lng], { icon: icono, title: `${p.vehiculo} · ${p.conductor}` })
        .bindPopup(`<b>${esc(p.vehiculo)}</b> · ${esc(p.matricula)}<br>${esc(p.conductor)}<br>Destino: ${esc(p.destino)}<br><span style="color:#66718C">${esc(origen)}</span><br><a href="${enlaceMapa(p.lat, p.lng)}" target="_blank" rel="noreferrer">Abrir en Google Maps</a>`)
        .on('click', () => setSeleccion(p.desplazamiento_id))
        .addTo(capa.current)
    })
    if (conPos.length && !encuadrado.current) {
      mapa.current.fitBounds(L.latLngBounds(conPos.map((p) => [p.lat, p.lng])).pad(0.3), { maxZoom: 13 })
      encuadrado.current = true
    }
  }, [posiciones])

  // Recorrido del desplazamiento seleccionado
  useEffect(() => {
    ruta.current?.clearLayers()
    if (!seleccion) return
    supabase.from('ubicaciones').select('lat, lng, created_at').eq('desplazamiento_id', seleccion).order('created_at')
      .then(({ data }) => {
        if (data?.length > 1) {
          L.polyline(data.map((u) => [u.lat, u.lng]), { color: '#3A64B8', weight: 4, opacity: 0.8 }).addTo(ruta.current)
        }
      })
  }, [seleccion, actualizado])

  function centrar(p) {
    if (p.lat == null) return
    setSeleccion(p.desplazamiento_id)
    mapa.current.setView([p.lat, p.lng], 14)
  }

  return (
    <>
      <div className="admin-cab">
        <div>
          <h1>Mapa de la flota</h1>
          <p>Vehículos en uso. Se actualiza cada 30 s{actualizado ? ` · última vez a las ${hora(actualizado.toISOString())}` : ''}.</p>
        </div>
        <button className="btn btn-borde" onClick={cargar}>Actualizar ahora</button>
      </div>
      <div className="columnas">
        <section className="card seccion" style={{ flexGrow: 3, padding: 12 }}>
          <div ref={caja} className="mapa" role="region" aria-label="Mapa de vehículos en uso" />
        </section>
        <section className="card seccion" style={{ flexBasis: 280 }}>
          <h2>En uso ahora</h2>
          {posiciones.length === 0 && <p className="vacio">No hay ningún vehículo en uso.</p>}
          {posiciones.map((p) => (
            <button key={p.desplazamiento_id} className="alerta" style={{ border: seleccion === p.desplazamiento_id ? '2px solid var(--marino)' : '2px solid transparent', textAlign: 'left', cursor: p.lat != null ? 'pointer' : 'default' }} onClick={() => centrar(p)}>
              <span>
                <b>{p.vehiculo}</b> · {p.conductor}<br />
                <span style={{ fontSize: 13, color: 'var(--texto-2)' }}>
                  {p.origen === 'directo' && `En directo · hace ${minutosDesde(p.momento)} min`}
                  {p.origen === 'salida' && 'Solo punto de salida (app cerrada)'}
                  {p.origen === 'sin_ubicacion' && 'No comparte ubicación'}
                </span>
              </span>
            </button>
          ))}
          <p className="ayuda" style={{ lineHeight: 1.5 }}>
            Gris: la última posición tiene más de 15 min (el trabajador ha cerrado la app). Pulsa un vehículo para ver su recorrido.
          </p>
        </section>
      </div>
    </>
  )
}

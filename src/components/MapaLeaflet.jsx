import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

const ALBACETE = [38.9943, -1.8585]
export const COLORES = ['#0F2140', '#3A64B8', '#D9822B', '#2E8B6E', '#8B4FB8', '#B8434F']
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

/**
 * Mapa de OpenStreetMap (gratis, sin clave).
 * grupos: [{ id, color, ruta?: false, sitios: [{ lat, lng, num, titulo, detalle }] }]  → marcadores numerados y ruta por grupo
 * onClickMapa(lat, lng): opcional, para añadir sitios haciendo clic
 * destacado: id del grupo a resaltar (los demás se atenúan)
 */
export default function MapaLeaflet({ grupos = [], onClickMapa, altura = 560, destacado = null, etiqueta = 'Mapa' }) {
  const caja = useRef(null)
  const mapa = useRef(null)
  const capa = useRef(null)
  const clic = useRef(onClickMapa)
  clic.current = onClickMapa

  useEffect(() => {
    mapa.current = L.map(caja.current).setView(ALBACETE, 9)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(mapa.current)
    capa.current = L.layerGroup().addTo(mapa.current)
    mapa.current.on('click', (e) => clic.current?.(e.latlng.lat, e.latlng.lng))
    return () => mapa.current.remove()
  }, [])

  const firma = JSON.stringify(grupos.map((g) => [g.id, g.color, g.sitios.map((s) => [s.lat, s.lng, s.num, s.titulo])])) + destacado

  useEffect(() => {
    capa.current.clearLayers()
    const todos = []
    grupos.forEach((g) => {
      const atenuado = destacado && destacado !== g.id
      const pts = g.sitios.filter((s) => s.lat != null && s.lng != null)
      if (g.ruta !== false && pts.length > 1) {
        L.polyline(pts.map((s) => [s.lat, s.lng]), {
          color: g.color, weight: 4, opacity: atenuado ? 0.25 : 0.85, dashArray: '8 8',
        }).addTo(capa.current)
      }
      pts.forEach((s) => {
        todos.push([s.lat, s.lng])
        const icono = L.divIcon({
          className: '',
          html: `<div class="marcador" style="background:${g.color};opacity:${atenuado ? 0.35 : 1}">${esc(s.num ?? '')}</div>`,
          iconSize: [38, 38],
          iconAnchor: [19, 19],
        })
        L.marker([s.lat, s.lng], { icon: icono, title: s.titulo })
          .bindPopup(`<b>${esc(s.titulo)}</b>${s.detalle ? `<br><span style="color:#66718C">${esc(s.detalle)}</span>` : ''}`)
          .addTo(capa.current)
      })
    })
    if (todos.length === 1) mapa.current.setView(todos[0], 13)
    else if (todos.length > 1) mapa.current.fitBounds(L.latLngBounds(todos).pad(0.25), { maxZoom: 13 })
  }, [firma])

  return (
    <div ref={caja} className="mapa" role="region" aria-label={etiqueta}
      style={{ height: altura, cursor: onClickMapa ? 'crosshair' : undefined }} />
  )
}

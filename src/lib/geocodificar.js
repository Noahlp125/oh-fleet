// Búsqueda de direcciones con Nominatim (OpenStreetMap). Gratis; máximo 1 búsqueda por segundo.
// Se prioriza la provincia de Albacete, pero busca en toda España.
export async function buscarDireccion(texto) {
  const q = texto.trim()
  if (!q) return []
  const url = new URL('https://nominatim.openstreetmap.org/search')
  url.search = new URLSearchParams({
    q,
    format: 'jsonv2',
    countrycodes: 'es',
    limit: '5',
    'accept-language': 'es',
    viewbox: '-3.0,39.5,-0.9,38.0', // provincia de Albacete (aprox.)
    bounded: '0',
  })
  const r = await fetch(url)
  if (!r.ok) throw new Error('No se pudo buscar la dirección')
  const datos = await r.json()
  return datos.map((d) => ({
    nombre: d.name || d.display_name.split(',')[0],
    direccion: d.display_name,
    lat: Number(d.lat),
    lng: Number(d.lon),
  }))
}

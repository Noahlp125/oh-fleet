import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fechaHora, hora, km } from '../lib/formato'

export default function Historial({ perfil, onVolver }) {
  const [filas, setFilas] = useState(null)

  useEffect(() => {
    supabase
      .from('desplazamientos')
      .select('*, vehiculo:vehiculos(nombre, matricula), acompanantes(nombre)')
      .eq('conductor_id', perfil.id)
      .order('salida_at', { ascending: false })
      .limit(50)
      .then(({ data }) => setFilas(data || []))
  }, [perfil.id])

  return (
    <main className="movil">
      <button className="volver" onClick={onVolver}>← Volver</button>
      <h1 style={{ fontSize: 24 }}>Mis desplazamientos</h1>
      {filas === null && <p className="vacio">Cargando…</p>}
      {filas?.length === 0 && <p className="vacio">Todavía no tienes desplazamientos.</p>}
      <div className="lista-hist">
        {filas?.map((d) => (
          <div className="card" key={d.id}>
            <b>{d.vehiculo.nombre} · {d.vehiculo.matricula}</b>
            <p>{fechaHora(d.salida_at)} – {d.devolucion_at ? hora(d.devolucion_at) : 'abierto'} · {d.devolucion_at ? `${km(d.km_recorridos)} km` : ''}</p>
            <p>{d.destino} · {d.motivo}</p>
            {d.acompanantes?.length > 0 && <p>Con {d.acompanantes.map((a) => a.nombre).join(', ')}</p>}
          </div>
        ))}
      </div>
    </main>
  )
}

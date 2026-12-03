import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fechaHora, hora, km } from '../lib/formato'
import { IcoCoche } from '../components/Iconos.jsx'
import { Cabecera } from '../components/Movil.jsx'

export default function Historial({ perfil }) {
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
    <main className="movil con-cabecera">
      <Cabecera titulo="Mis" destacado="desplazamientos" />
      {filas === null && <p className="vacio">Cargando…</p>}
      {filas?.length === 0 && <p className="vacio">Todavía no tienes desplazamientos.</p>}
      <div className="lista-hist">
        {filas?.map((d) => (
          <div className="card" key={d.id}>
            <span className="circulo"><IcoCoche /></span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <b>{d.vehiculo.nombre}</b>
                {d.devolucion_at
                  ? <span className="pill pill-claro">{km(d.km_recorridos)} km</span>
                  : <span className="pill pill-azul">En curso</span>}
              </div>
              <p>{fechaHora(d.salida_at)} – {d.devolucion_at ? hora(d.devolucion_at) : 'ahora'}</p>
              <p>{d.destino} · {d.motivo}</p>
              {d.acompanantes?.length > 0 && <p>Con {d.acompanantes.map((a) => a.nombre).join(', ')}</p>}
            </div>
          </div>
        ))}
      </div>
    </main>
  )
}

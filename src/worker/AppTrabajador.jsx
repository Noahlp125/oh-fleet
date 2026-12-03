import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fechaHora, fechaLarga, hora, iniciales, km } from '../lib/formato'
import Salida from './Salida.jsx'
import Devolucion from './Devolucion.jsx'
import Historial from './Historial.jsx'

const SELECT = '*, vehiculo:vehiculos(nombre, matricula), acompanantes(nombre)'

export default function AppTrabajador({ perfil }) {
  const [pantalla, setPantalla] = useState('inicio')
  const [abierto, setAbierto] = useState(null)
  const [ultimo, setUltimo] = useState(null)
  const [mensaje, setMensaje] = useState('')
  const [cargando, setCargando] = useState(true)

  const cargar = useCallback(async () => {
    setCargando(true)
    const [{ data: a }, { data: u }] = await Promise.all([
      supabase.from('desplazamientos').select(SELECT).eq('conductor_id', perfil.id).is('devolucion_at', null).maybeSingle(),
      supabase.from('desplazamientos').select(SELECT).eq('conductor_id', perfil.id).not('devolucion_at', 'is', null)
        .order('salida_at', { ascending: false }).limit(1).maybeSingle(),
    ])
    setAbierto(a)
    setUltimo(u)
    setCargando(false)
  }, [perfil.id])

  useEffect(() => { cargar() }, [cargar])

  function terminado(texto) {
    setMensaje(texto)
    setPantalla('inicio')
    cargar()
  }

  if (pantalla === 'salida') return <Salida perfil={perfil} onVolver={() => setPantalla('inicio')} onHecho={terminado} />
  if (pantalla === 'devolucion' && abierto) return <Devolucion desplazamiento={abierto} onVolver={() => setPantalla('inicio')} onHecho={terminado} />
  if (pantalla === 'historial') return <Historial perfil={perfil} onVolver={() => setPantalla('inicio')} />

  const ahora = new Date()
  return (
    <main className="movil" style={{ gap: 18 }}>
      <div className="movil-cabecera">
        <p className="marca" style={{ margin: 0, fontSize: 18 }}><span>OH</span> FLEET</p>
        <button className="avatar" aria-label="Cerrar sesión" title="Cerrar sesión"
          onClick={() => { if (confirm('¿Cerrar sesión en este móvil?')) supabase.auth.signOut() }}>
          {iniciales(perfil.nombre)}
        </button>
      </div>
      <div>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--gris)', textTransform: 'capitalize' }}>
          {fechaLarga(ahora)} · {hora(ahora.toISOString())}
        </p>
        <h1 style={{ fontSize: 26, marginTop: 4 }}>Hola, {perfil.nombre.split(' ')[0]}</h1>
      </div>

      {mensaje && <div className="exito" role="status">{mensaje}</div>}

      {cargando ? (
        <p className="vacio">Cargando…</p>
      ) : abierto ? (
        <div className="en-uso">
          <p style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>{abierto.vehiculo.nombre} · {abierto.vehiculo.matricula}</span><span>En uso</span>
          </p>
          <span className="grande">Desde las {hora(abierto.salida_at)}</span>
          <p>{abierto.destino} · {km(abierto.km_inicial)} km al salir</p>
        </div>
      ) : (
        <div className="info">No tienes ningún desplazamiento abierto.</div>
      )}

      <button className="accion primaria" disabled={cargando || !!abierto} onClick={() => { setMensaje(''); setPantalla('salida') }}>
        <strong>Registrar salida</strong>
        <span>{abierto ? 'Primero registra la devolución del vehículo que llevas' : 'Coge un vehículo disponible'}</span>
      </button>
      <button className="accion" disabled={cargando || !abierto} onClick={() => { setMensaje(''); setPantalla('devolucion') }}>
        <strong>Registrar devolución</strong>
        <span>{abierto ? 'Cierra tu desplazamiento abierto' : 'No tienes ningún vehículo ahora mismo'}</span>
      </button>

      {ultimo && (
        <div className="card" style={{ padding: 16 }}>
          <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: 'var(--gris)' }}>ÚLTIMO DESPLAZAMIENTO</p>
          <p style={{ margin: '6px 0 0', fontWeight: 600 }}>{ultimo.vehiculo.nombre} · {ultimo.vehiculo.matricula}</p>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--gris)' }}>
            {fechaHora(ultimo.salida_at)} – {hora(ultimo.devolucion_at)} · {km(ultimo.km_recorridos)} km · {ultimo.destino}
          </p>
        </div>
      )}

      <button className="btn btn-suave" style={{ marginTop: 'auto' }} onClick={() => setPantalla('historial')}>
        Mis desplazamientos
      </button>
    </main>
  )
}

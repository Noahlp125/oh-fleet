import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { duracion, fechaLarga, hora, iniciales, km } from '../lib/formato'
import { IcoCoche, IcoDevolver, IcoFlecha, IcoSalida, IcoSalir, IcoSurtidor, IcoUbicacion } from '../components/Iconos.jsx'
import { obtenerUbicacion } from '../lib/geo'
import Repostaje from './Repostaje.jsx'
import { BarraInferior } from '../components/Movil.jsx'
import Salida from './Salida.jsx'
import Devolucion from './Devolucion.jsx'
import Historial from './Historial.jsx'

const SELECT = '*, vehiculo:vehiculos(nombre, matricula), acompanantes(nombre)'

function saludo() {
  const h = new Date().getHours()
  return h < 14 ? 'Buenos días,' : h < 21 ? 'Buenas tardes,' : 'Buenas noches,'
}

export default function AppTrabajador({ perfil }) {
  const [pantalla, setPantalla] = useState('inicio')
  const [abierto, setAbierto] = useState(null)
  const [ultimo, setUltimo] = useState(null)
  const [resumen, setResumen] = useState({ viajes: 0, km: 0 })
  const [mensaje, setMensaje] = useState('')
  const [cargando, setCargando] = useState(true)

  const cargar = useCallback(async () => {
    setCargando(true)
    const inicioMes = new Date()
    inicioMes.setDate(1)
    inicioMes.setHours(0, 0, 0, 0)
    const [{ data: a }, { data: u }, { data: mes }] = await Promise.all([
      supabase.from('desplazamientos').select(SELECT).eq('conductor_id', perfil.id).is('devolucion_at', null).maybeSingle(),
      supabase.from('desplazamientos').select(SELECT).eq('conductor_id', perfil.id).not('devolucion_at', 'is', null)
        .order('salida_at', { ascending: false }).limit(1).maybeSingle(),
      supabase.from('desplazamientos').select('km_recorridos').eq('conductor_id', perfil.id).gte('salida_at', inicioMes.toISOString()),
    ])
    setAbierto(a)
    setUltimo(u)
    setResumen({ viajes: mes?.length ?? 0, km: (mes || []).reduce((s, d) => s + (d.km_recorridos || 0), 0) })
    setCargando(false)
  }, [perfil.id])

  useEffect(() => { cargar() }, [cargar])

  // Ubicación en directo: solo con un desplazamiento abierto en el que el trabajador
  // aceptó compartirla, y solo mientras la app está abierta (cada 3 min y al volver a ella).
  const compartiendo = !!abierto?.compartir_ubicacion
  useEffect(() => {
    if (!compartiendo) return
    const enviar = async () => {
      const u = await obtenerUbicacion()
      if (u) supabase.rpc('registrar_ubicacion', { p_lat: u.lat, p_lng: u.lng, p_precision: u.precision })
    }
    enviar()
    const t = setInterval(enviar, 3 * 60 * 1000)
    const alVolver = () => { if (document.visibilityState === 'visible') enviar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', alVolver) }
  }, [compartiendo, abierto?.id])

  function terminado(texto) {
    setMensaje(texto)
    setPantalla('inicio')
    cargar()
  }

  if (pantalla === 'salida') return <Salida perfil={perfil} onVolver={() => setPantalla('inicio')} onHecho={terminado} />
  if (pantalla === 'devolucion' && abierto) return <Devolucion desplazamiento={abierto} onVolver={() => setPantalla('inicio')} onHecho={terminado} />
  if (pantalla === 'repostaje' && abierto) return <Repostaje desplazamiento={abierto} onVolver={() => setPantalla('inicio')} onHecho={terminado} />

  const barra = <BarraInferior actual={pantalla} onCambiar={(p) => { setMensaje(''); setPantalla(p) }} />

  if (pantalla === 'historial') return <><Historial perfil={perfil} />{barra}</>
  if (pantalla === 'perfil') {
    return (
      <>
        <main className="movil">
          <div className="saludo" style={{ marginTop: 8 }}><p>Tu perfil</p><h1>{perfil.nombre}</h1></div>
          <div className="seccion-movil">
            <div className="dato"><small>Usuario</small><b>{perfil.usuario}</b></div>
            <p className="ayuda" style={{ margin: 0, fontSize: 13, lineHeight: 1.45 }}>
              Tu sesión se queda iniciada en este móvil. Si cambias de móvil o lo pierdes, avisa a administración.
            </p>
            {perfil.rol === 'admin' && <a className="btn btn-suave" href="/admin">Abrir panel de administración</a>}
            <button className="btn btn-borde" onClick={() => { if (confirm('¿Cerrar sesión en este móvil?')) supabase.auth.signOut() }}>
              <IcoSalir size={18} /> Cerrar sesión
            </button>
          </div>
        </main>
        {barra}
      </>
    )
  }

  return (
    <>
      <main className="movil">
        <div className="movil-cabecera">
          <div className="avatar" aria-hidden="true">{iniciales(perfil.nombre)}</div>
          <p className="marca" style={{ margin: 0, fontSize: 17, color: 'var(--marino)' }}>OH FLEET</p>
        </div>
        <div className="saludo">
          <p>{saludo()}</p>
          <h1>{perfil.nombre}</h1>
        </div>

        {mensaje && <div className="exito" role="status">{mensaje}</div>}

        <div className="hero">
          <IcoCoche size={150} className="deco" strokeWidth={1.2} />
          {cargando ? (
            <small>Cargando…</small>
          ) : abierto ? (
            <>
              <small>Vehículo en uso · {abierto.vehiculo.nombre}</small>
              <span className="grande">{duracion(abierto.salida_at)}</span>
              <p>Desde las {hora(abierto.salida_at)} · {abierto.vehiculo.matricula}</p>
              <p>{abierto.destino} · {km(abierto.km_inicial)} km al salir</p>
              {compartiendo && (
                <p style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                  <IcoUbicacion size={15} /> Ubicación compartida mientras tengas el vehículo
                </p>
              )}
            </>
          ) : (
            <>
              <small>Ahora mismo</small>
              <span className="grande">Sin vehículo</span>
              <p style={{ textTransform: 'capitalize' }}>{fechaLarga()}</p>
              <p>No tienes ningún desplazamiento abierto.</p>
            </>
          )}
        </div>

        <div className="acciones-rapidas">
          <button className="accion primaria" disabled={cargando || !!abierto} onClick={() => { setMensaje(''); setPantalla('salida') }}>
            <span className="circulo"><IcoSalida /></span>
            <strong>Registrar salida</strong>
            <span className="sub">{abierto ? 'Primero devuelve el que llevas' : 'Coge un vehículo disponible'}</span>
          </button>
          <button className="accion" disabled={cargando || !abierto} onClick={() => { setMensaje(''); setPantalla('devolucion') }}>
            <span className="circulo"><IcoDevolver /></span>
            <strong>Registrar devolución</strong>
            <span className="sub">{abierto ? 'Cierra tu desplazamiento' : 'No llevas ningún vehículo'}</span>
          </button>
        </div>

        {abierto && (
          <button className="card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left' }} onClick={() => { setMensaje(''); setPantalla('repostaje') }}>
            <span className="circulo"><IcoSurtidor /></span>
            <span style={{ flex: 1 }}><b style={{ display: 'block' }}>Registrar repostaje</b><span className="ayuda" style={{ fontSize: 13 }}>Litros, importe y foto del ticket</span></span>
            <span className="circulo-btn"><IcoFlecha size={18} /></span>
          </button>
        )}

        <section className="resumen">
          <h2>Tu mes</h2>
          <div className="resumen-datos">
            <div><small>Viajes</small><b>{resumen.viajes}</b></div>
            <div><small>Kilómetros</small><b>{km(resumen.km)}</b></div>
            <div><small>Último</small><b style={{ fontSize: 15, marginTop: 8 }}>{ultimo ? ultimo.vehiculo.nombre : '—'}</b></div>
          </div>
        </section>

        {ultimo && (
          <button className="card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left' }} onClick={() => setPantalla('historial')}>
            <span className="circulo"><IcoCoche /></span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <b style={{ display: 'block' }}>{ultimo.vehiculo.nombre} · {ultimo.vehiculo.matricula}</b>
              <span className="ayuda" style={{ fontSize: 13 }}>{ultimo.destino} · {km(ultimo.km_recorridos)} km</span>
            </span>
            <span className="circulo-btn"><IcoFlecha size={18} /></span>
          </button>
        )}
      </main>
      {barra}
    </>
  )
}

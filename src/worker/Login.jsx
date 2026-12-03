import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { usuarioAEmail } from '../lib/usuario'
import { IcoCoche, IcoFlecha } from '../components/Iconos.jsx'

export default function Login({ aviso }) {
  const [usuario, setUsuario] = useState('')
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)
  // En /admin se entra con contraseña; en la app, con PIN de 6 cifras
  const esAdmin = window.location.pathname.startsWith('/admin')

  async function entrar(e) {
    e.preventDefault()
    setError('')
    if (!usuario.trim()) return setError('Escribe tu correo o teléfono.')
    if (!esAdmin && !/^\d{6}$/.test(pin)) return setError('El PIN tiene 6 cifras.')
    if (!pin) return setError('Escribe tu contraseña.')
    setCargando(true)
    const { error } = await supabase.auth.signInWithPassword({ email: usuarioAEmail(usuario), password: pin })
    setCargando(false)
    if (error) setError(esAdmin ? 'Usuario o contraseña incorrectos.' : 'Usuario o PIN incorrectos.')
  }

  return (
    <form className="movil con-cabecera sin-barra" onSubmit={entrar}>
      <header className="cabecera" style={{ paddingTop: 48, paddingBottom: 40, position: 'relative', overflow: 'hidden' }}>
        <IcoCoche size={170} strokeWidth={1.1} style={{ position: 'absolute', right: -20, bottom: -30, color: 'rgba(255,255,255,.08)' }} />
        <div style={{ width: 60, height: 60, borderRadius: 20, background: '#fff', color: 'var(--marino)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 22 }}>OH</div>
        <h1>{esAdmin ? 'Panel de' : 'Bienvenido a'}<br /><span>{esAdmin ? 'administración' : 'OH FLEET'}</span></h1>
        <p style={{ margin: 0, fontSize: 14, color: '#C3D0EA', lineHeight: 1.45 }}>
          {esAdmin ? 'Gestión y trazabilidad de la flota de OH Casas Modulares.' : 'Entra solo la primera vez. Después la sesión se queda iniciada en tu móvil.'}
        </p>
      </header>

      {aviso && <div className="info">{aviso}</div>}

      <div className="seccion-movil">
        <label className="etiqueta">
          Usuario (correo o teléfono)
          <input className="campo" type="text" autoComplete="username" inputMode="email" value={usuario}
            onChange={(e) => setUsuario(e.target.value)} placeholder="nombre@ohcasasmodulares.com" />
        </label>
        {esAdmin ? (
          <label className="etiqueta">
            Contraseña
            <input className="campo" type="password" autoComplete="current-password" value={pin} onChange={(e) => setPin(e.target.value)} />
          </label>
        ) : (
          <label className="etiqueta">
            PIN de acceso
            <input className="campo pin-campo" type="password" inputMode="numeric" autoComplete="current-password"
              maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder="••••••" />
          </label>
        )}
      </div>

      {error && <div className="error" role="alert">{error}</div>}
      <button className="btn btn-primario btn-grande" disabled={cargando}>
        {cargando ? 'Entrando…' : 'Entrar'}
        <span className="flecha"><IcoFlecha size={20} /></span>
      </button>
      <p style={{ margin: 'auto 0 0', fontSize: 13, color: 'var(--gris)', textAlign: 'center', lineHeight: 1.45 }}>
        ¿No tienes acceso o has olvidado el {esAdmin ? 'acceso' : 'PIN'}?<br />Pídelo a Sistemas.
      </p>
    </form>
  )
}

import { useState } from 'react'
import { supabase } from './lib/supabase'
import { IcoCoche, IcoFlecha } from './components/Iconos.jsx'

export default function Login({ aviso }) {
  const [correo, setCorreo] = useState('')
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)

  async function entrar(e) {
    e.preventDefault()
    setError('')
    if (!correo.trim()) return setError('Escribe tu correo.')
    if (!pin) return setError('Escribe tu PIN.')
    setCargando(true)
    const { error } = await supabase.auth.signInWithPassword({ email: correo.trim().toLowerCase(), password: pin })
    setCargando(false)
    if (error) setError('Correo o PIN incorrectos.')
  }

  return (
    <div className="login">
      <form className="login-caja" onSubmit={entrar}>
        <header className="cabecera" style={{ margin: 0, borderRadius: 28, paddingTop: 36, paddingBottom: 34, position: 'relative', overflow: 'hidden' }}>
          <IcoCoche size={170} strokeWidth={1.1} style={{ position: 'absolute', right: -20, bottom: -30, color: 'rgba(255,255,255,.08)' }} />
          <div style={{ width: 58, height: 58, borderRadius: 18, background: '#fff', color: 'var(--marino)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 21 }}>OH</div>
          <h1>OH FLEET<br /><span>Registro de flota</span></h1>
          <p style={{ margin: 0, fontSize: 14, color: '#C3D0EA', lineHeight: 1.45 }}>Gestión y trazabilidad de vehículos de OH Casas Modulares.</p>
        </header>

        {aviso && <div className="info">{aviso}</div>}

        <div className="seccion-movil">
          <label className="etiqueta">Correo
            <input className="campo" type="email" autoComplete="username" value={correo} onChange={(e) => setCorreo(e.target.value)} placeholder="nombre@ohcasasmodulares.com" />
          </label>
          <label className="etiqueta">PIN
            <input className="campo" type="password" autoComplete="current-password" value={pin} onChange={(e) => setPin(e.target.value)} />
          </label>
        </div>

        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn btn-primario btn-grande" disabled={cargando}>
          {cargando ? 'Entrando…' : 'Entrar'}
          <span className="flecha"><IcoFlecha size={20} /></span>
        </button>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--gris)', textAlign: 'center' }}>¿Sin acceso o has olvidado el PIN? Pídelo a otra persona de administración.</p>
      </form>
    </div>
  )
}

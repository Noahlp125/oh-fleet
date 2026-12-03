import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { usuarioAEmail } from '../lib/usuario'

export default function Login({ aviso }) {
  const [usuario, setUsuario] = useState('')
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)

  async function entrar(e) {
    e.preventDefault()
    setError('')
    if (!usuario.trim()) return setError('Escribe tu correo o teléfono.')
    if (!/^\d{6}$/.test(pin)) return setError('El PIN tiene 6 cifras.')
    setCargando(true)
    const { error } = await supabase.auth.signInWithPassword({ email: usuarioAEmail(usuario), password: pin })
    setCargando(false)
    if (error) setError('Usuario o PIN incorrectos.')
  }

  return (
    <form className="movil" onSubmit={entrar} style={{ paddingTop: 56, gap: 18 }}>
      <div style={{ width: 64, height: 64, borderRadius: 18, background: 'var(--azul)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 22 }}>OH</div>
      <div>
        <h1 style={{ fontSize: 28 }}>Entrar en OH FLEET</h1>
        <p style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--gris)', lineHeight: 1.45 }}>
          Solo la primera vez. Después la sesión se queda iniciada en tu móvil.
        </p>
      </div>
      {aviso && <div className="info">{aviso}</div>}
      <label className="etiqueta">
        Usuario (correo o teléfono)
        <input className="campo" type="text" autoComplete="username" inputMode="email" value={usuario}
          onChange={(e) => setUsuario(e.target.value)} placeholder="nombre@ohcasasmodulares.com" />
      </label>
      <label className="etiqueta">
        PIN de acceso
        <input className="campo pin-campo" type="password" inputMode="numeric" autoComplete="current-password"
          maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder="••••••" />
      </label>
      {error && <div className="error" role="alert">{error}</div>}
      <button className="btn btn-primario btn-grande" disabled={cargando}>{cargando ? 'Entrando…' : 'Entrar'}</button>
      <p style={{ margin: 'auto 0 0', fontSize: 13, color: 'var(--gris)', textAlign: 'center', lineHeight: 1.45 }}>
        ¿No tienes acceso o has olvidado el PIN?<br />Pídelo a Sistemas.
      </p>
    </form>
  )
}

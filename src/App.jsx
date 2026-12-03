import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import Login from './Login.jsx'
import Admin from './admin/Admin.jsx'
import Parte from './Parte.jsx'

// Enlace del parte del encargado: /parte/<token>
const rutaParte = window.location.pathname.match(/^\/parte\/([A-Za-z0-9]{32,})\/?$/)

export default function App() {
  if (rutaParte) return <Parte token={rutaParte[1]} />
  return <Panel />
}

function Panel() {
  const [session, setSession] = useState(undefined) // undefined = cargando
  const [perfil, setPerfil] = useState(null)
  const [aviso, setAviso] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_evento, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) {
      setPerfil(null)
      return
    }
    comprobarPerfil(session)
  }, [session?.user?.id])

  async function comprobarPerfil(s) {
    const { data, error } = await supabase.rpc('marcar_acceso')
    if (error || !data) {
      await supabase.auth.signOut()
      setAviso('Tu usuario no tiene acceso. Habla con administración.')
      return
    }
    // Si se cerró la sesión o se cambió el PIN después de entrar, hay que volver a entrar
    const revocada = data.sesion_revocada_at && new Date(s.user.last_sign_in_at) < new Date(data.sesion_revocada_at)
    if (!data.activo || revocada || data.rol !== 'admin') {
      await supabase.auth.signOut()
      setAviso(!data.activo || data.rol !== 'admin' ? 'Tu usuario no tiene acceso al panel.' : 'Tu sesión se ha cerrado. Vuelve a entrar.')
      return
    }
    setAviso('')
    setPerfil(data)
  }

  if (session === undefined || (session && !perfil && !aviso)) {
    return <div className="cargando">Cargando…</div>
  }
  if (!session || !perfil) {
    // Si en este móvil se abrió antes un enlace de parte (p. ej. instalado en la pantalla de inicio), volver a él
    let token = null
    try { token = localStorage.getItem('oh_parte_token') } catch { /* sin almacenamiento */ }
    if (!session && token && /^[A-Za-z0-9]{32,}$/.test(token)) return <Parte token={token} />
    return <Login aviso={aviso} />
  }
  return <Admin perfil={perfil} />
}

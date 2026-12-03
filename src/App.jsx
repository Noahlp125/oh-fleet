import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import Login from './worker/Login.jsx'
import AppTrabajador from './worker/AppTrabajador.jsx'
import Admin from './admin/Admin.jsx'

export default function App() {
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
      setAviso('Tu usuario no tiene acceso. Habla con Sistemas.')
      return
    }
    // Si el admin cerró la sesión o cambió el PIN después de que entraras, hay que volver a entrar
    const revocada =
      data.sesion_revocada_at && new Date(s.user.last_sign_in_at) < new Date(data.sesion_revocada_at)
    if (!data.activo || revocada) {
      await supabase.auth.signOut()
      setAviso(data.activo ? 'Tu sesión se ha cerrado. Vuelve a entrar.' : 'Tu acceso está desactivado. Habla con Sistemas.')
      return
    }
    setAviso('')
    setPerfil(data)
  }

  if (session === undefined || (session && !perfil && !aviso)) {
    return <div className="cargando">Cargando…</div>
  }
  if (!session || !perfil) return <Login aviso={aviso} />

  const enAdmin = window.location.pathname.startsWith('/admin')
  if (enAdmin) {
    if (perfil.rol !== 'admin') {
      return (
        <div className="cargando">
          No tienes permiso para el panel. <a href="/">Ir a la app</a>
        </div>
      )
    }
    return <Admin perfil={perfil} />
  }
  return <AppTrabajador perfil={perfil} />
}

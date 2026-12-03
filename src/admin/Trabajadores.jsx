import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fechaHora } from '../lib/formato'

async function llamar(body) {
  const { data, error } = await supabase.functions.invoke('admin-users', { body })
  if (error) {
    let msg = error.message
    try { msg = (await error.context.json()).error || msg } catch { /* sin cuerpo */ }
    throw new Error(msg)
  }
  return data
}

export default function Trabajadores({ perfil }) {
  const [lista, setLista] = useState([])
  const [form, setForm] = useState({ nombre: '', usuario: '', rol: 'trabajador' })
  const [pin, setPin] = useState(null) // { nombre, usuario, pin }
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function cargar() {
    const { data } = await supabase.from('profiles').select('*').order('nombre')
    setLista(data || [])
  }
  useEffect(() => { cargar() }, [])

  async function ejecutar(fn) {
    setError('')
    setOcupado(true)
    try { await fn() } catch (e) { setError(e.message) }
    setOcupado(false)
    cargar()
  }

  const alta = (e) => {
    e.preventDefault()
    if (!form.nombre.trim() || !form.usuario.trim()) return setError('Pon nombre y apellidos y el usuario.')
    ejecutar(async () => {
      const r = await llamar({ accion: 'crear', ...form })
      setPin({ nombre: form.nombre, usuario: form.usuario, pin: r.pin })
      setForm({ nombre: '', usuario: '', rol: 'trabajador' })
    })
  }
  const cambiarPin = (p) => {
    if (!confirm(`¿Generar un PIN nuevo para ${p.nombre}? Tendrá que volver a entrar.`)) return
    ejecutar(async () => {
      const r = await llamar({ accion: 'cambiar_pin', user_id: p.id })
      setPin({ nombre: p.nombre, usuario: p.usuario, pin: r.pin })
    })
  }
  const cerrarSesion = (p) => confirm(`¿Cerrar la sesión de ${p.nombre} en su móvil?`) && ejecutar(() => llamar({ accion: 'cerrar_sesion', user_id: p.id }))
  const baja = (p) => confirm(`¿Dar de baja a ${p.nombre}? No podrá entrar. Su historial se conserva.`) && ejecutar(() => llamar({ accion: 'baja', user_id: p.id }))
  const reactivar = (p) => ejecutar(() => llamar({ accion: 'reactivar', user_id: p.id }))

  function estado(p) {
    if (!p.activo) return <span className="pill pill-gris">De baja</span>
    if (!p.ultimo_acceso) return <span className="pill pill-claro">Sin activar</span>
    if (p.sesion_revocada_at && new Date(p.sesion_revocada_at) > new Date(p.ultimo_acceso)) return <span className="pill pill-claro">Sesión cerrada</span>
    return <span className="pill pill-azul">Activa</span>
  }

  return (
    <>
      <div className="admin-cab"><div><h1 style={{ fontSize: 30 }}>Trabajadores y accesos</h1><p>Da de alta a cada trabajador. Se genera un PIN que le entregas; entra una vez en su móvil y la sesión se queda iniciada.</p></div></div>

      <form className="card seccion" onSubmit={alta}>
        <h2 style={{ fontSize: 21 }}>Dar de alta</h2>
        <div className="fila">
          <label className="etiqueta" style={{ flexGrow: 2 }}>Nombre y apellidos<input className="campo" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Ej. Juan Martínez" /></label>
          <label className="etiqueta" style={{ flexGrow: 2 }}>Usuario (correo o teléfono)<input className="campo" value={form.usuario} onChange={(e) => setForm({ ...form, usuario: e.target.value })} placeholder="nombre@ohcasasmodulares.com" /></label>
          <label className="etiqueta" style={{ flexBasis: 150 }}>Rol
            <select className="campo" value={form.rol} onChange={(e) => setForm({ ...form, rol: e.target.value })}>
              <option value="trabajador">Trabajador</option>
              <option value="admin">Administrador</option>
            </select>
          </label>
          <button className="btn btn-primario" disabled={ocupado}>Dar de alta y generar PIN</button>
        </div>
        {error && <div className="error">{error}</div>}
      </form>

      <section className="card seccion">
        <div className="tabla-caja">
          <table>
            <thead><tr><th>Trabajador</th><th>Usuario</th><th>Rol</th><th>Sesión en el móvil</th><th>Último acceso</th><th>Acciones</th></tr></thead>
            <tbody>
              {lista.map((p) => (
                <tr key={p.id}>
                  <td style={{ fontWeight: 600 }}>{p.nombre}</td>
                  <td>{p.usuario}</td>
                  <td>{p.rol === 'admin' ? 'Administrador' : 'Trabajador'}</td>
                  <td>{estado(p)}</td>
                  <td>{fechaHora(p.ultimo_acceso)}</td>
                  <td>
                    <div className="acciones">
                      {p.activo ? (
                        <>
                          <button className="btn btn-suave btn-peq" disabled={ocupado} onClick={() => cambiarPin(p)}>Nuevo PIN</button>
                          <button className="btn btn-suave btn-peq" disabled={ocupado} onClick={() => cerrarSesion(p)}>Cerrar sesión</button>
                          {p.id !== perfil.id && <button className="btn btn-suave btn-peq" disabled={ocupado} onClick={() => baja(p)}>Dar de baja</button>}
                        </>
                      ) : (
                        <button className="btn btn-suave btn-peq" disabled={ocupado} onClick={() => reactivar(p)}>Reactivar</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {pin && (
        <div className="modal-fondo" role="dialog" aria-modal="true" aria-labelledby="titulo-pin">
          <div className="modal">
            <h2 id="titulo-pin" style={{ fontSize: 22 }}>PIN de {pin.nombre}</h2>
            <p style={{ margin: 0, color: 'var(--gris)', fontSize: 14 }}>Usuario: <b>{pin.usuario}</b></p>
            <div className="pin-grande">{pin.pin}</div>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--texto-2)', lineHeight: 1.45 }}>
              Entrégaselo en persona. Por seguridad no se vuelve a mostrar: si lo pierde, genera uno nuevo.
            </p>
            <button className="btn btn-primario" autoFocus onClick={() => setPin(null)}>Hecho</button>
          </div>
        </div>
      )}
    </>
  )
}

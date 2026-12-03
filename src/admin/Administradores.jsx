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

export default function Administradores({ perfil }) {
  const [lista, setLista] = useState([])
  const [form, setForm] = useState({ nombre: '', usuario: '', pin: '' })
  const [pin, setPin] = useState(null)
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function cargar() {
    const { data } = await supabase.from('profiles').select('*').eq('rol', 'admin').order('nombre')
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
    if (!form.nombre.trim() || !form.usuario.trim()) return setError('Pon el nombre y el correo.')
    if (form.pin && form.pin.length < 6) return setError('El PIN debe tener al menos 6 caracteres.')
    ejecutar(async () => {
      const r = await llamar({ accion: 'crear', rol: 'admin', nombre: form.nombre, usuario: form.usuario, pin: form.pin })
      setPin({ nombre: form.nombre, usuario: form.usuario, pin: r.pin, elegido: !!form.pin })
      setForm({ nombre: '', usuario: '', pin: '' })
    })
  }
  const cambiarPin = (p) => {
    const nuevo = prompt(`Nuevo PIN para ${p.nombre} (mínimo 6 caracteres). Déjalo vacío para generar uno:`, '')
    if (nuevo === null) return
    if (nuevo && nuevo.length < 6) return setError('El PIN debe tener al menos 6 caracteres.')
    ejecutar(async () => {
      const r = await llamar({ accion: 'cambiar_pin', user_id: p.id, pin: nuevo })
      setPin({ nombre: p.nombre, usuario: p.usuario, pin: r.pin, elegido: !!nuevo })
    })
  }
  const cerrarSesion = (p) => confirm(`¿Cerrar la sesión de ${p.nombre} en todos sus dispositivos?`) && ejecutar(() => llamar({ accion: 'cerrar_sesion', user_id: p.id }))
  const baja = (p) => confirm(`¿Quitar el acceso a ${p.nombre}?`) && ejecutar(() => llamar({ accion: 'baja', user_id: p.id }))
  const reactivar = (p) => ejecutar(() => llamar({ accion: 'reactivar', user_id: p.id }))

  return (
    <>
      <div className="admin-cab"><div><h1>Administradores</h1><p>Quién puede entrar en OH FLEET. Entran con su correo y su PIN desde cualquier dispositivo.</p></div></div>

      <form className="card seccion resaltada" onSubmit={alta}>
        <h2>Dar acceso a alguien</h2>
        <div className="fila">
          <label className="etiqueta">Nombre y apellidos<input className="campo" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Ej. María López" /></label>
          <label className="etiqueta" style={{ flexGrow: 2 }}>Correo<input className="campo" type="email" value={form.usuario} onChange={(e) => setForm({ ...form, usuario: e.target.value })} placeholder="nombre@ohcasasmodulares.com" /></label>
          <label className="etiqueta">PIN (opcional)<input className="campo" type="text" inputMode="numeric" autoComplete="off" value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value })} placeholder="Vacío = se genera" /></label>
          <button className="btn btn-primario" disabled={ocupado}>Dar acceso</button>
        </div>
        <p className="ayuda" style={{ fontSize: 13 }}>El PIN debe tener al menos 6 cifras o caracteres. Si lo dejas vacío, se genera uno aleatorio.</p>
        {error && <div className="error">{error}</div>}
      </form>

      <section className="card seccion">
        <div className="tabla-caja">
          <table>
            <thead><tr><th>Nombre</th><th>Correo</th><th>Estado</th><th>Último acceso</th><th>Acciones</th></tr></thead>
            <tbody>
              {lista.map((p) => (
                <tr key={p.id}>
                  <td style={{ fontWeight: 600 }}>{p.nombre}{p.id === perfil.id && <span className="ayuda"> (tú)</span>}</td>
                  <td>{p.usuario}</td>
                  <td><span className={`pill ${p.activo ? 'pill-azul' : 'pill-gris'}`}>{p.activo ? (p.ultimo_acceso ? 'Activo' : 'Sin entrar aún') : 'Sin acceso'}</span></td>
                  <td>{fechaHora(p.ultimo_acceso)}</td>
                  <td><div className="acciones">
                    {p.activo ? (
                      <>
                        <button className="btn btn-suave btn-peq" disabled={ocupado} onClick={() => cambiarPin(p)}>Cambiar PIN</button>
                        <button className="btn btn-suave btn-peq" disabled={ocupado} onClick={() => cerrarSesion(p)}>Cerrar sesión</button>
                        {p.id !== perfil.id && <button className="btn btn-suave btn-peq" disabled={ocupado} onClick={() => baja(p)}>Quitar acceso</button>}
                      </>
                    ) : (
                      <button className="btn btn-suave btn-peq" disabled={ocupado} onClick={() => reactivar(p)}>Devolver acceso</button>
                    )}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {pin && (
        <div className="modal-fondo" role="dialog" aria-modal="true" aria-labelledby="titulo-pin">
          <div className="modal">
            <h2 id="titulo-pin" style={{ fontSize: 22 }}>Acceso de {pin.nombre}</h2>
            <p style={{ margin: 0, color: 'var(--gris)', fontSize: 14 }}>Correo: <b>{pin.usuario}</b></p>
            <div className="pin-grande" style={{ fontSize: pin.pin.length > 8 ? 28 : 46 }}>{pin.pin}</div>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--texto-2)', lineHeight: 1.45 }}>
              Entra en la dirección de OH FLEET con ese correo y este PIN. {pin.elegido ? '' : 'Apúntalo: por seguridad no se vuelve a mostrar.'}
            </p>
            <button className="btn btn-primario" autoFocus onClick={() => setPin(null)}>Hecho</button>
          </div>
        </div>
      )}
    </>
  )
}

import { useEffect, useState } from 'react'
import { supabase, mensajeError } from '../lib/supabase'
import { km } from '../lib/formato'

export default function Vehiculos() {
  const [lista, setLista] = useState([])
  const [form, setForm] = useState({ nombre: '', matricula: '', km_actual: '' })
  const [error, setError] = useState('')

  async function cargar() {
    const { data } = await supabase.from('vehiculos').select('*').order('nombre')
    setLista(data || [])
  }
  useEffect(() => { cargar() }, [])

  async function anadir(e) {
    e.preventDefault()
    setError('')
    if (!form.nombre.trim() || !form.matricula.trim()) return setError('Pon el vehículo y la matrícula.')
    const { error } = await supabase.from('vehiculos').insert({
      nombre: form.nombre.trim(),
      matricula: form.matricula.trim().toUpperCase(),
      km_actual: form.km_actual ? parseInt(form.km_actual.replace(/\D/g, ''), 10) : null,
    })
    if (error) return setError(mensajeError(error))
    setForm({ nombre: '', matricula: '', km_actual: '' })
    cargar()
  }

  async function alternar(v) {
    await supabase.from('vehiculos').update({ activo: !v.activo }).eq('id', v.id)
    cargar()
  }

  return (
    <>
      <div className="admin-cab"><div><h1 style={{ fontSize: 30 }}>Vehículos</h1><p>La flota que pueden coger los trabajadores.</p></div></div>
      <form className="card seccion" onSubmit={anadir}>
        <h2 style={{ fontSize: 21 }}>Añadir vehículo</h2>
        <div className="fila">
          <label className="etiqueta">Vehículo<input className="campo" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Ej. Ford Transit" /></label>
          <label className="etiqueta">Matrícula<input className="campo" value={form.matricula} onChange={(e) => setForm({ ...form, matricula: e.target.value })} placeholder="0000 XXX" /></label>
          <label className="etiqueta">Km actuales<input className="campo" inputMode="numeric" value={form.km_actual} onChange={(e) => setForm({ ...form, km_actual: e.target.value })} placeholder="Opcional" /></label>
          <button className="btn btn-primario">Añadir</button>
        </div>
        {error && <div className="error">{error}</div>}
      </form>
      <section className="card seccion">
        <div className="tabla-caja">
          <table>
            <thead><tr><th>Vehículo</th><th>Matrícula</th><th>Km</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              {lista.map((v) => (
                <tr key={v.id}>
                  <td style={{ fontWeight: 600 }}>{v.nombre}</td>
                  <td>{v.matricula}</td>
                  <td>{km(v.km_actual)}</td>
                  <td><span className={`pill ${v.activo ? 'pill-claro' : 'pill-gris'}`}>{v.activo ? 'Activo' : 'Fuera de servicio'}</span></td>
                  <td><button className="btn btn-suave btn-peq" onClick={() => alternar(v)}>{v.activo ? 'Poner fuera de servicio' : 'Volver a activar'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}

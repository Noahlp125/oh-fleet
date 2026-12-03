import { useEffect, useState } from 'react'
import { supabase, mensajeError } from '../lib/supabase'
import { km } from '../lib/formato'

const TIPOS = ['ITV', 'Seguro', 'Revisión', 'Cambio de ruedas', 'Impuesto de circulación', 'Otro']
const hoy = () => new Date(new Date().toDateString())
const diasHasta = (fecha) => Math.round((new Date(fecha + 'T00:00') - hoy()) / 86400000)
const fechaCorta = (f) => new Date(f + 'T00:00').toLocaleDateString('es-ES')

function EstadoCaducidad({ fecha }) {
  const d = diasHasta(fecha)
  if (d < 0) return <span className="pill pill-azul">Caducada hace {-d} días</span>
  if (d <= 30) return <span className="pill pill-azul">Caduca en {d} días</span>
  return <span className="pill pill-claro">En vigor · {d} días</span>
}

export default function Vehiculos() {
  const [lista, setLista] = useState([])
  const [venc, setVenc] = useState([])
  const [form, setForm] = useState({ nombre: '', matricula: '', km_actual: '' })
  const [nuevaCad, setNuevaCad] = useState({ vehiculo_id: '', tipo: 'ITV', fecha: '', observaciones: '' })
  const [error, setError] = useState('')
  const [errorCad, setErrorCad] = useState('')

  async function cargar() {
    const [{ data: v }, { data: c }] = await Promise.all([
      supabase.from('vehiculos').select('*').order('nombre'),
      supabase.from('vencimientos').select('*, vehiculo:vehiculos(nombre, matricula)').order('fecha'),
    ])
    setLista(v || [])
    setVenc(c || [])
    setNuevaCad((n) => ({ ...n, vehiculo_id: n.vehiculo_id || v?.[0]?.id || '' }))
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

  async function anadirCaducidad(e) {
    e.preventDefault()
    setErrorCad('')
    if (!nuevaCad.vehiculo_id || !nuevaCad.fecha) return setErrorCad('Elige el vehículo y la fecha.')
    const { error } = await supabase.from('vencimientos').insert({ ...nuevaCad, observaciones: nuevaCad.observaciones.trim() || null })
    if (error) return setErrorCad(mensajeError(error))
    setNuevaCad({ ...nuevaCad, fecha: '', observaciones: '' })
    cargar()
  }

  async function renovar(c) {
    const fecha = prompt(`Nueva fecha de ${c.tipo} para ${c.vehiculo?.nombre} (dd/mm/aaaa):`)
    if (!fecha) return
    const m = fecha.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
    if (!m) return alert('Formato no válido. Usa dd/mm/aaaa.')
    await supabase.from('vencimientos').update({ fecha: `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` }).eq('id', c.id)
    cargar()
  }

  async function borrar(c) {
    if (!confirm(`¿Borrar la caducidad de ${c.tipo} de ${c.vehiculo?.nombre}?`)) return
    await supabase.from('vencimientos').delete().eq('id', c.id)
    cargar()
  }

  return (
    <>
      <div className="admin-cab"><div><h1>Vehículos</h1><p>La flota que pueden coger los trabajadores y sus caducidades.</p></div></div>
      <form className="card seccion" onSubmit={anadir}>
        <h2>Añadir vehículo</h2>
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

      <form className="card seccion resaltada" onSubmit={anadirCaducidad}>
        <h2>Caducidades</h2>
        <p>ITV, seguro, revisiones… Aparecen en las alertas del panel cuando falte un mes o menos.</p>
        <div className="fila">
          <label className="etiqueta">Vehículo
            <select className="campo" value={nuevaCad.vehiculo_id} onChange={(e) => setNuevaCad({ ...nuevaCad, vehiculo_id: e.target.value })}>
              {lista.map((v) => <option key={v.id} value={v.id}>{v.nombre} · {v.matricula}</option>)}
            </select>
          </label>
          <label className="etiqueta" style={{ flexBasis: 170 }}>Tipo
            <select className="campo" value={nuevaCad.tipo} onChange={(e) => setNuevaCad({ ...nuevaCad, tipo: e.target.value })}>
              {TIPOS.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label className="etiqueta" style={{ flexBasis: 160 }}>Fecha de caducidad<input className="campo" type="date" value={nuevaCad.fecha} onChange={(e) => setNuevaCad({ ...nuevaCad, fecha: e.target.value })} /></label>
          <label className="etiqueta">Observaciones<input className="campo" value={nuevaCad.observaciones} onChange={(e) => setNuevaCad({ ...nuevaCad, observaciones: e.target.value })} placeholder="Opcional" /></label>
          <button className="btn btn-primario">Añadir</button>
        </div>
        {errorCad && <div className="error">{errorCad}</div>}
      </form>
      <section className="card seccion">
        <div className="tabla-caja">
          <table>
            <thead><tr><th>Vehículo</th><th>Tipo</th><th>Caduca</th><th>Estado</th><th>Observaciones</th><th></th></tr></thead>
            <tbody>
              {venc.map((c) => (
                <tr key={c.id}>
                  <td style={{ fontWeight: 600 }}>{c.vehiculo?.nombre}</td>
                  <td>{c.tipo}</td>
                  <td>{fechaCorta(c.fecha)}</td>
                  <td><EstadoCaducidad fecha={c.fecha} /></td>
                  <td className="envolver">{c.observaciones || '—'}</td>
                  <td><div className="acciones">
                    <button className="btn btn-suave btn-peq" onClick={() => renovar(c)}>Renovar</button>
                    <button className="btn btn-suave btn-peq" onClick={() => borrar(c)}>Borrar</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
          {venc.length === 0 && <p className="vacio">No hay caducidades. Añade la ITV y el seguro de cada vehículo.</p>}
        </div>
      </section>
    </>
  )
}

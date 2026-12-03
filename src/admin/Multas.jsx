import { useEffect, useState } from 'react'
import { supabase, mensajeError } from '../lib/supabase'
import { euros, fechaHora, localAIso } from '../lib/formato'
import { exportarCSV, exportarExcel } from '../lib/exportar'

const ESTADOS = ['pendiente', 'identificada', 'notificada', 'pagada', 'recurrida']
const ETIQUETA = { pendiente: 'Pendiente', identificada: 'Identificada', notificada: 'Notificada', pagada: 'Pagada', recurrida: 'Recurrida' }
const VACIO = { vehiculo_id: '', momento: '', importe: '', estado: 'pendiente', observaciones: '' }

export default function Multas({ previa }) {
  const [filas, setFilas] = useState([])
  const [vehiculos, setVehiculos] = useState([])
  const [form, setForm] = useState(previa ? { ...VACIO, ...previa } : VACIO)
  const [archivo, setArchivo] = useState(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [guardando, setGuardando] = useState(false)

  async function cargar() {
    const { data } = await supabase
      .from('multas')
      .select('*, vehiculo:vehiculos(nombre, matricula), conductor:profiles(nombre), persona:personal(nombre)')
      .order('fecha_hora', { ascending: false })
    setFilas(data || [])
  }
  useEffect(() => {
    cargar()
    supabase.from('vehiculos').select('id, nombre, matricula').order('nombre').then(({ data }) => {
      setVehiculos(data || [])
      if (!previa && data?.[0]) setForm((f) => ({ ...f, vehiculo_id: f.vehiculo_id || data[0].id }))
    })
  }, [])

  async function guardar(e) {
    e.preventDefault()
    setError('')
    setAviso('')
    if (!form.vehiculo_id || !form.momento) return setError('Indica el vehículo, la fecha y la hora de la multa.')
    setGuardando(true)
    let documento_path = null
    if (archivo) {
      const ruta = `${crypto.randomUUID()}/${archivo.name.replace(/[^\w.-]+/g, '_')}`
      const { error: eSubida } = await supabase.storage.from('multas').upload(ruta, archivo)
      if (eSubida) { setGuardando(false); return setError('No se pudo subir el documento: ' + eSubida.message) }
      documento_path = ruta
    }
    const { data, error } = await supabase.from('multas').insert({
      vehiculo_id: form.vehiculo_id,
      fecha_hora: localAIso(form.momento),
      importe: form.importe ? Number(String(form.importe).replace(',', '.')) : null,
      estado: form.estado,
      observaciones: form.observaciones.trim() || null,
      documento_path,
    }).select('*, conductor:profiles(nombre), persona:personal(nombre)').single()
    setGuardando(false)
    if (error) return setError(mensajeError(error))
    const quien = data.persona?.nombre ?? data.conductor?.nombre
    setAviso(quien ? `Multa registrada y asignada a ${quien}.` : 'Multa registrada. Ese vehículo no estaba apuntado en ningún equipo a esa hora: queda pendiente de identificar.')
    setForm({ ...VACIO, vehiculo_id: form.vehiculo_id })
    setArchivo(null)
    e.target.reset()
    cargar()
  }

  async function cambiarEstado(m, estado) {
    await supabase.from('multas').update({ estado }).eq('id', m.id)
    cargar()
  }

  async function verDocumento(m) {
    const { data, error } = await supabase.storage.from('multas').createSignedUrl(m.documento_path, 300)
    if (error) return alert('No se pudo abrir el documento.')
    window.open(data.signedUrl, '_blank', 'noopener')
  }

  const paraExportar = () => filas.map((m) => ({
    'Fecha y hora': fechaHora(m.fecha_hora),
    Vehículo: m.vehiculo?.nombre,
    Matrícula: m.vehiculo?.matricula,
    Conductor: m.persona?.nombre ?? m.conductor?.nombre ?? 'Sin identificar',
    Importe: m.importe,
    Estado: ETIQUETA[m.estado],
    Observaciones: m.observaciones,
  }))

  const total = filas.reduce((s, m) => s + Number(m.importe || 0), 0)

  return (
    <>
      <div className="admin-cab">
        <div><h1 style={{ fontSize: 30 }}>Multas</h1><p>{filas.length} multas · {euros(total)} en total</p></div>
        <div className="acciones">
          <button className="btn btn-borde" onClick={() => exportarCSV(paraExportar(), 'oh-fleet-multas')}>Exportar CSV</button>
          <button className="btn btn-primario" onClick={() => exportarExcel(paraExportar(), 'oh-fleet-multas', 'Multas')}>Exportar Excel</button>
        </div>
      </div>

      <form className="card seccion resaltada" onSubmit={guardar}>
        <h2 style={{ fontSize: 21 }}>Registrar multa</h2>
        <p>Al guardarla se busca sola, en el registro diario, quién llevaba el vehículo a esa hora.</p>
        <div className="fila">
          <label className="etiqueta">Vehículo
            <select className="campo" value={form.vehiculo_id} onChange={(e) => setForm({ ...form, vehiculo_id: e.target.value })}>
              {vehiculos.map((v) => <option key={v.id} value={v.id}>{v.nombre} · {v.matricula}</option>)}
            </select>
          </label>
          <label className="etiqueta">Fecha y hora de la multa<input className="campo" type="datetime-local" value={form.momento} onChange={(e) => setForm({ ...form, momento: e.target.value })} /></label>
          <label className="etiqueta" style={{ flexBasis: 120 }}>Importe (€)<input className="campo" inputMode="decimal" value={form.importe} onChange={(e) => setForm({ ...form, importe: e.target.value })} /></label>
          <label className="etiqueta" style={{ flexBasis: 150 }}>Estado
            <select className="campo" value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value })}>
              {ESTADOS.map((s) => <option key={s} value={s}>{ETIQUETA[s]}</option>)}
            </select>
          </label>
        </div>
        <div className="fila">
          <label className="etiqueta" style={{ flexGrow: 2 }}>Observaciones<input className="campo" value={form.observaciones} onChange={(e) => setForm({ ...form, observaciones: e.target.value })} /></label>
          <label className="etiqueta">Documento (PDF o foto)<input className="campo" style={{ paddingTop: 11 }} type="file" accept="application/pdf,image/*" onChange={(e) => setArchivo(e.target.files[0] || null)} /></label>
          <button className="btn btn-primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar multa'}</button>
        </div>
        {error && <div className="error">{error}</div>}
        {aviso && <div className="exito">{aviso}</div>}
      </form>

      <section className="card seccion">
        <div className="tabla-caja">
          <table>
            <thead><tr><th>Fecha y hora</th><th>Vehículo</th><th>Conductor</th><th>Importe</th><th>Estado</th><th>Documento</th><th>Observaciones</th></tr></thead>
            <tbody>
              {filas.map((m) => (
                <tr key={m.id}>
                  <td>{fechaHora(m.fecha_hora)}</td>
                  <td>{m.vehiculo?.nombre}</td>
                  <td style={{ color: (m.persona || m.conductor) ? undefined : 'var(--gris)' }}>{m.persona?.nombre ?? m.conductor?.nombre ?? 'Sin identificar'}</td>
                  <td>{euros(m.importe)}</td>
                  <td>
                    <select className="campo" style={{ height: 36, width: 140 }} aria-label="Estado de la multa" value={m.estado} onChange={(e) => cambiarEstado(m, e.target.value)}>
                      {ESTADOS.map((s) => <option key={s} value={s}>{ETIQUETA[s]}</option>)}
                    </select>
                  </td>
                  <td>{m.documento_path ? <button className="btn btn-suave btn-peq" onClick={() => verDocumento(m)}>Ver</button> : '—'}</td>
                  <td className="envolver">{m.observaciones || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {filas.length === 0 && <p className="vacio">No hay multas registradas.</p>}
        </div>
      </section>
    </>
  )
}

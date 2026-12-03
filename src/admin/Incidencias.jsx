import { useEffect, useState } from 'react'
import { supabase, mensajeError } from '../lib/supabase'
import { fechaHora } from '../lib/formato'
import { VerFoto } from '../components/Foto.jsx'

export default function Incidencias() {
  const [filas, setFilas] = useState([])
  const [vehiculos, setVehiculos] = useState([])
  const [nueva, setNueva] = useState({ vehiculo_id: '', descripcion: '' })
  const [error, setError] = useState('')

  async function cargar() {
    const { data } = await supabase
      .from('incidencias')
      .select('*, vehiculo:vehiculos(nombre, matricula), desplazamiento:desplazamientos(conductor:profiles(nombre))')
      .order('created_at', { ascending: false })
    setFilas(data || [])
  }
  useEffect(() => {
    cargar()
    supabase.from('vehiculos').select('id, nombre').order('nombre').then(({ data }) => {
      setVehiculos(data || [])
      if (data?.[0]) setNueva((n) => ({ ...n, vehiculo_id: data[0].id }))
    })
  }, [])

  async function anadir(e) {
    e.preventDefault()
    setError('')
    if (!nueva.descripcion.trim()) return setError('Describe la incidencia.')
    const { error } = await supabase.from('incidencias').insert({ vehiculo_id: nueva.vehiculo_id, descripcion: nueva.descripcion.trim() })
    if (error) return setError(mensajeError(error))
    setNueva({ ...nueva, descripcion: '' })
    cargar()
  }

  async function alternar(i) {
    await supabase.from('incidencias').update({ estado: i.estado === 'pendiente' ? 'revisada' : 'pendiente' }).eq('id', i.id)
    cargar()
  }

  return (
    <>
      <div className="admin-cab"><div><h1 style={{ fontSize: 30 }}>Incidencias</h1><p>Daños y avisos que registran los trabajadores al devolver el vehículo.</p></div></div>
      <form className="card seccion" onSubmit={anadir}>
        <h2 style={{ fontSize: 21 }}>Registrar incidencia</h2>
        <div className="fila">
          <label className="etiqueta" style={{ flexBasis: 200 }}>Vehículo
            <select className="campo" value={nueva.vehiculo_id} onChange={(e) => setNueva({ ...nueva, vehiculo_id: e.target.value })}>
              {vehiculos.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}
            </select>
          </label>
          <label className="etiqueta" style={{ flexGrow: 3 }}>Descripción<input className="campo" value={nueva.descripcion} onChange={(e) => setNueva({ ...nueva, descripcion: e.target.value })} /></label>
          <button className="btn btn-primario">Añadir</button>
        </div>
        {error && <div className="error">{error}</div>}
      </form>
      <section className="card seccion">
        <div className="tabla-caja">
          <table>
            <thead><tr><th>Fecha</th><th>Vehículo</th><th>Registrada por</th><th>Descripción</th><th>Fotos</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              {filas.map((i) => (
                <tr key={i.id}>
                  <td>{fechaHora(i.created_at)}</td>
                  <td>{i.vehiculo?.nombre}</td>
                  <td>{i.desplazamiento?.conductor?.nombre ?? 'Administración'}</td>
                  <td className="envolver">{i.descripcion}</td>
                  <td><div className="acciones">{(i.fotos || []).length ? i.fotos.map((f, n) => <VerFoto key={f} ruta={f} texto={`Foto ${n + 1}`} />) : '—'}</div></td>
                  <td><span className={`pill ${i.estado === 'pendiente' ? 'pill-azul' : 'pill-gris'}`}>{i.estado === 'pendiente' ? 'Pendiente' : 'Revisada'}</span></td>
                  <td><button className="btn btn-suave btn-peq" onClick={() => alternar(i)}>{i.estado === 'pendiente' ? 'Marcar revisada' : 'Reabrir'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {filas.length === 0 && <p className="vacio">No hay incidencias.</p>}
        </div>
      </section>
    </>
  )
}

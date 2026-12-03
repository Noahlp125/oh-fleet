import { useState } from 'react'
import { supabase, mensajeError } from '../lib/supabase'
import { obtenerUbicacion } from '../lib/geo'
import { duracion, hora, km } from '../lib/formato'
import { IcoFlecha, IcoUbicacion } from '../components/Iconos.jsx'
import { Cabecera } from '../components/Movil.jsx'
import { FotoInput } from '../components/Foto.jsx'
import { subirFoto } from '../lib/fotos'

export default function Devolucion({ desplazamiento: d, onVolver, onHecho }) {
  const [kmFinal, setKmFinal] = useState('')
  const [conUbicacion, setConUbicacion] = useState(true)
  const [fotoKm, setFotoKm] = useState(null)
  const [fotosDanos, setFotosDanos] = useState([])
  const [incidencias, setIncidencias] = useState('')
  const [observaciones, setObservaciones] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  const kmNum = parseInt(kmFinal.replace(/\D/g, ''), 10)
  const recorridos = Number.isNaN(kmNum) ? null : kmNum - d.km_inicial
  const acomp = (d.acompanantes || []).map((a) => a.nombre).join(', ')

  async function confirmar(e) {
    e.preventDefault()
    setError('')
    if (Number.isNaN(kmNum)) return setError('Indica el kilometraje final.')
    if (recorridos < 0) return setError(`El kilometraje final no puede ser menor que el inicial (${km(d.km_inicial)}).`)
    if (!fotoKm) return setError('Haz una foto del cuentakilómetros.')
    if (recorridos > 1500 && !confirm(`Son ${km(recorridos)} km. ¿Es correcto?`)) return

    setEnviando(true)
    let rutaKm
    let rutasDanos = []
    try {
      rutaKm = await subirFoto(fotoKm, 'km')
      rutasDanos = await Promise.all(fotosDanos.map((f) => subirFoto(f, 'danos')))
    } catch (e) {
      setEnviando(false)
      return setError(e.message)
    }
    const ubic = conUbicacion ? await obtenerUbicacion() : null
    const { error } = await supabase.rpc('registrar_devolucion', {
      p_foto_km: rutaKm,
      p_fotos_incidencia: rutasDanos,
      p_km_final: kmNum,
      p_lat: ubic?.lat ?? null,
      p_lng: ubic?.lng ?? null,
      p_incidencias: incidencias.trim() || null,
      p_observaciones: observaciones.trim() || null,
    })
    setEnviando(false)
    if (error) return setError(mensajeError(error))
    onHecho(`Devolución registrada: ${km(recorridos)} km recorridos. ¡Gracias!`)
  }

  return (
    <form className="movil con-cabecera sin-barra" onSubmit={confirmar}>
      <Cabecera titulo="Registrar" destacado="devolución" onVolver={onVolver}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 13, color: '#B9C8E4' }}>{d.vehiculo.nombre} · {d.vehiculo.matricula}</span>
          <span style={{ fontFamily: 'Space Grotesk', fontSize: 34, fontWeight: 700 }}>{duracion(d.salida_at)}</span>
          <span style={{ fontSize: 13, color: '#D3DDF0' }}>Salida {hora(d.salida_at)} · {km(d.km_inicial)} km · {d.destino}</span>
          {acomp && <span style={{ fontSize: 13, color: '#D3DDF0' }}>Con {acomp}</span>}
        </div>
      </Cabecera>

      <div className="seccion-movil">
      <h2>Kilometraje</h2>
      <label className="etiqueta">
        Kilometraje final
        <input className="campo" inputMode="numeric" value={kmFinal} onChange={(e) => setKmFinal(e.target.value)} placeholder={`Mayor que ${km(d.km_inicial)}`} />
      </label>
      <div className="info" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span>Kilómetros recorridos (automático)</span>
        <b style={{ fontFamily: 'Space Grotesk', fontSize: 20 }}>{recorridos != null && recorridos >= 0 ? `${km(recorridos)} km` : '—'}</b>
      </div>
      <FotoInput etiqueta="Foto del cuentakilómetros" ayuda="Que se lean bien los kilómetros." value={fotoKm} onChange={setFotoKm} />
      </div>

      <label className="check">
        <span className="circulo" style={{ width: 40, height: 40 }}><IcoUbicacion size={20} /></span>
        <b style={{ fontSize: 14, flex: 1 }}>Guardar ubicación de devolución</b>
        <input type="checkbox" checked={conUbicacion} onChange={(e) => setConUbicacion(e.target.checked)} />
      </label>

      <div className="seccion-movil">
      <h2>Estado del vehículo</h2>
      <label className="etiqueta">
        Incidencias o daños
        <textarea className="campo" rows={3} value={incidencias} onChange={(e) => setIncidencias(e.target.value)} placeholder="Golpes, avisos en el cuadro, multas… (opcional)" />
      </label>
      <FotoInput etiqueta="Fotos de daños (opcional)" ayuda="Hasta 6 fotos." multiple value={fotosDanos} onChange={setFotosDanos} />
      <label className="etiqueta">
        Observaciones
        <input className="campo" value={observaciones} onChange={(e) => setObservaciones(e.target.value)} placeholder="Opcional" />
      </label>
      </div>

      {error && <div className="error" role="alert">{error}</div>}
      <button className="btn btn-primario btn-grande" disabled={enviando}>
        {enviando ? 'Registrando…' : 'Confirmar devolución'}
        <span className="flecha"><IcoFlecha size={20} /></span>
      </button>
    </form>
  )
}

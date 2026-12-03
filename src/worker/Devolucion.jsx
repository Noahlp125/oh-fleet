import { useState } from 'react'
import { supabase, mensajeError } from '../lib/supabase'
import { obtenerUbicacion } from '../lib/geo'
import { duracion, hora, km } from '../lib/formato'

export default function Devolucion({ desplazamiento: d, onVolver, onHecho }) {
  const [kmFinal, setKmFinal] = useState('')
  const [conUbicacion, setConUbicacion] = useState(true)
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
    if (recorridos > 1500 && !confirm(`Son ${km(recorridos)} km. ¿Es correcto?`)) return

    setEnviando(true)
    const ubic = conUbicacion ? await obtenerUbicacion() : null
    const { error } = await supabase.rpc('registrar_devolucion', {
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
    <form className="movil" onSubmit={confirmar} style={{ gap: 12 }}>
      <button type="button" className="volver" onClick={onVolver}>← Volver</button>
      <h1 style={{ fontSize: 24 }}>Registrar devolución</h1>

      <div className="en-uso">
        <p style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>{d.vehiculo.nombre} · {d.vehiculo.matricula}</span><span>En uso</span>
        </p>
        <span className="grande">{duracion(d.salida_at)}</span>
        <p>Salida {hora(d.salida_at)} · {km(d.km_inicial)} km · {d.destino}</p>
        {acomp && <p>Con {acomp}</p>}
      </div>

      <label className="etiqueta">
        Kilometraje final
        <input className="campo" inputMode="numeric" value={kmFinal} onChange={(e) => setKmFinal(e.target.value)} placeholder={`Mayor que ${km(d.km_inicial)}`} />
      </label>
      <div className="info" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span>Kilómetros recorridos (automático)</span>
        <b style={{ fontFamily: 'Space Grotesk', fontSize: 20 }}>{recorridos != null && recorridos >= 0 ? `${km(recorridos)} km` : '—'}</b>
      </div>

      <label className="check">
        <input type="checkbox" checked={conUbicacion} onChange={(e) => setConUbicacion(e.target.checked)} />
        <b style={{ fontSize: 14 }}>Guardar ubicación de devolución</b>
      </label>

      <label className="etiqueta">
        Incidencias o daños
        <textarea className="campo" rows={3} value={incidencias} onChange={(e) => setIncidencias(e.target.value)} placeholder="Golpes, avisos en el cuadro, multas… (opcional)" />
      </label>
      <label className="etiqueta">
        Observaciones
        <input className="campo" value={observaciones} onChange={(e) => setObservaciones(e.target.value)} placeholder="Opcional" />
      </label>

      {error && <div className="error" role="alert">{error}</div>}
      <button className="btn btn-primario btn-grande" style={{ marginTop: 'auto' }} disabled={enviando}>
        {enviando ? 'Registrando…' : 'Confirmar devolución'}
      </button>
    </form>
  )
}

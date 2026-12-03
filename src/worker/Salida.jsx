import { useEffect, useState } from 'react'
import { supabase, mensajeError } from '../lib/supabase'
import { obtenerUbicacion } from '../lib/geo'
import { fechaHora, km } from '../lib/formato'

const MOTIVOS = ['Montaje en obra', 'Visita a cliente', 'Compra de material', 'Transporte de material', 'Gestiones', 'Otro']

export default function Salida({ perfil, onVolver, onHecho }) {
  const [flota, setFlota] = useState([])
  const [vehiculoId, setVehiculoId] = useState('')
  const [kmInicial, setKmInicial] = useState('')
  const [destino, setDestino] = useState('')
  const [motivo, setMotivo] = useState(MOTIVOS[0])
  const [motivoOtro, setMotivoOtro] = useState('')
  const [conAcomp, setConAcomp] = useState(false)
  const [acomp, setAcomp] = useState([])
  const [nuevoAcomp, setNuevoAcomp] = useState('')
  const [conUbicacion, setConUbicacion] = useState(true)
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    supabase.rpc('estado_flota').then(({ data, error }) => {
      if (error) return setError(mensajeError(error))
      setFlota(data || [])
      const libre = (data || []).find((v) => !v.en_uso)
      if (libre) {
        setVehiculoId(libre.vehiculo_id)
        if (libre.km_actual != null) setKmInicial(String(libre.km_actual))
      }
    })
  }, [])

  const vehiculo = flota.find((v) => v.vehiculo_id === vehiculoId)

  function elegirVehiculo(id) {
    setVehiculoId(id)
    const v = flota.find((x) => x.vehiculo_id === id)
    setKmInicial(v?.km_actual != null ? String(v.km_actual) : '')
  }

  function anadirAcomp() {
    const n = nuevoAcomp.trim()
    if (!n) return
    if (n.split(/\s+/).length < 2) return setError('Pon nombre y apellido del acompañante.')
    setError('')
    setAcomp([...acomp, n])
    setNuevoAcomp('')
  }

  async function confirmar(e) {
    e.preventDefault()
    setError('')
    const kmNum = parseInt(kmInicial.replace(/\D/g, ''), 10)
    const motivoFinal = motivo === 'Otro' ? motivoOtro.trim() : motivo
    if (!vehiculo) return setError('Elige un vehículo.')
    if (Number.isNaN(kmNum)) return setError('Indica el kilometraje inicial.')
    if (!destino.trim()) return setError('Indica el destino.')
    if (!motivoFinal) return setError('Indica el motivo.')
    if (conAcomp && nuevoAcomp.trim()) return setError('Pulsa «Añadir» para guardar el acompañante que has escrito.')
    if (conAcomp && acomp.length === 0) return setError('Añade a las personas que van contigo o desmarca la casilla.')

    setEnviando(true)
    const ubic = conUbicacion ? await obtenerUbicacion() : null
    const { error } = await supabase.rpc('registrar_salida', {
      p_vehiculo_id: vehiculoId,
      p_km_inicial: kmNum,
      p_destino: destino.trim(),
      p_motivo: motivoFinal,
      p_lat: ubic?.lat ?? null,
      p_lng: ubic?.lng ?? null,
      p_acompanantes: conAcomp ? acomp : [],
    })
    setEnviando(false)
    if (error) return setError(mensajeError(error))
    onHecho(`Salida registrada: ${vehiculo.nombre}. ¡Buen viaje!`)
  }

  return (
    <form className="movil" onSubmit={confirmar} style={{ gap: 12 }}>
      <button type="button" className="volver" onClick={onVolver}>← Volver</button>
      <h1 style={{ fontSize: 24 }}>Registrar salida</h1>
      <div className="info" style={{ padding: '8px 12px', fontSize: 13, fontWeight: 600 }}>
        Conductor: {perfil.nombre} · identificado
      </div>

      <label className="etiqueta">
        Vehículo
        <select className="campo" value={vehiculoId} onChange={(e) => elegirVehiculo(e.target.value)}>
          {flota.length === 0 && <option value="">Cargando vehículos…</option>}
          {flota.map((v) => (
            <option key={v.vehiculo_id} value={v.vehiculo_id} disabled={v.en_uso}>
              {v.nombre} · {v.en_uso ? 'En uso' : 'Disponible'}
            </option>
          ))}
        </select>
      </label>

      <div className="rejilla-2">
        <div className="dato"><small>Matrícula</small><b>{vehiculo?.matricula ?? '—'}</b></div>
        <div className="dato"><small>Salida</small><b>{fechaHora(new Date().toISOString())}</b></div>
      </div>

      <label className="etiqueta">
        Kilometraje inicial
        <input className="campo" inputMode="numeric" value={kmInicial} onChange={(e) => setKmInicial(e.target.value)} placeholder="Ej. 84210" />
        {vehiculo?.km_actual != null && <span className="ayuda">Último registrado: {km(vehiculo.km_actual)} km. Compruébalo en el cuadro.</span>}
      </label>
      <label className="etiqueta">
        Destino
        <input className="campo" value={destino} onChange={(e) => setDestino(e.target.value)} placeholder="Ej. Obra en Hellín" />
      </label>
      <label className="etiqueta">
        Motivo
        <select className="campo" value={motivo} onChange={(e) => setMotivo(e.target.value)}>
          {MOTIVOS.map((m) => <option key={m}>{m}</option>)}
        </select>
      </label>
      {motivo === 'Otro' && (
        <input className="campo" aria-label="Describe el motivo" value={motivoOtro} onChange={(e) => setMotivoOtro(e.target.value)} placeholder="Describe el motivo" />
      )}

      <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, borderColor: conAcomp ? 'var(--azul)' : undefined }}>
        <label style={{ display: 'flex', gap: 12, alignItems: 'center', fontWeight: 600, fontSize: 14 }}>
          <input type="checkbox" checked={conAcomp} onChange={(e) => setConAcomp(e.target.checked)} style={{ width: 20, height: 20, accentColor: 'var(--azul)' }} />
          ¿Van más personas contigo?
        </label>
        {conAcomp && (
          <>
            {acomp.map((n, i) => (
              <div className="acomp" key={i}>
                <span>{n}</span>
                <button type="button" className="x" aria-label={`Quitar a ${n}`} onClick={() => setAcomp(acomp.filter((_, j) => j !== i))}>×</button>
              </div>
            ))}
            <div style={{ display: 'flex', gap: 8 }}>
              <input className="campo" style={{ height: 44, minWidth: 0 }} aria-label="Nombre y apellido del acompañante"
                value={nuevoAcomp} onChange={(e) => setNuevoAcomp(e.target.value)} placeholder="Nombre y apellido"
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); anadirAcomp() } }} />
              <button type="button" className="btn btn-primario" style={{ height: 44 }} onClick={anadirAcomp}>Añadir</button>
            </div>
          </>
        )}
      </div>

      <label className="check">
        <input type="checkbox" checked={conUbicacion} onChange={(e) => setConUbicacion(e.target.checked)} />
        <span>
          <b style={{ fontSize: 14 }}>Guardar ubicación de salida</b>
          <span className="ayuda" style={{ display: 'block' }}>Solo este punto, no se sigue el recorrido</span>
        </span>
      </label>

      {error && <div className="error" role="alert">{error}</div>}
      <button className="btn btn-primario btn-grande" style={{ marginTop: 'auto' }} disabled={enviando || !vehiculo}>
        {enviando ? 'Registrando…' : 'Confirmar salida'}
      </button>
    </form>
  )
}

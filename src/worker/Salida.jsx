import { useEffect, useState } from 'react'
import { supabase, mensajeError } from '../lib/supabase'
import { obtenerUbicacion } from '../lib/geo'
import { fechaHora, km } from '../lib/formato'
import { IcoFlecha, IcoPersonas, IcoUbicacion } from '../components/Iconos.jsx'
import { Cabecera } from '../components/Movil.jsx'
import { FotoInput } from '../components/Foto.jsx'
import { subirFoto } from '../lib/fotos'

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
  const [fotoKm, setFotoKm] = useState(null)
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
    if (!fotoKm) return setError('Haz una foto del cuentakilómetros.')

    setEnviando(true)
    let rutaFoto
    try {
      rutaFoto = await subirFoto(fotoKm, 'km')
    } catch (e) {
      setEnviando(false)
      return setError(e.message)
    }
    const ubic = conUbicacion ? await obtenerUbicacion() : null
    const { error } = await supabase.rpc('registrar_salida', {
      p_foto_km: rutaFoto,
      p_compartir_ubicacion: conUbicacion,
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
    <form className="movil con-cabecera sin-barra" onSubmit={confirmar}>
      <Cabecera titulo="Registrar" destacado="salida" onVolver={onVolver}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, color: '#D3DDF0' }}>
          <span style={{ width: 8, height: 8, borderRadius: 4, background: '#7FE0A8' }}></span>
          Conductor: <b style={{ color: '#fff' }}>{perfil.nombre}</b>
        </div>
      </Cabecera>

      <div className="seccion-movil">
      <h2>Vehículo</h2>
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
      </div>

      <div className="seccion-movil">
      <h2>Desplazamiento</h2>

      <label className="etiqueta">
        Kilometraje inicial
        <input className="campo" inputMode="numeric" value={kmInicial} onChange={(e) => setKmInicial(e.target.value)} placeholder="Ej. 84210" />
        {vehiculo?.km_actual != null && <span className="ayuda">Último registrado: {km(vehiculo.km_actual)} km. Compruébalo en el cuadro.</span>}
      </label>
      <FotoInput etiqueta="Foto del cuentakilómetros" ayuda="Que se lean bien los kilómetros." value={fotoKm} onChange={setFotoKm} />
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
      </div>

      <div className="seccion-movil" style={conAcomp ? { borderColor: 'var(--azul)' } : undefined}>
        <label style={{ display: 'flex', gap: 12, alignItems: 'center', fontWeight: 600, fontSize: 15 }}>
          <span className="circulo" style={{ width: 40, height: 40 }}><IcoPersonas size={20} /></span>
          <span style={{ flex: 1 }}>¿Van más personas contigo?</span>
          <input type="checkbox" checked={conAcomp} onChange={(e) => setConAcomp(e.target.checked)} style={{ width: 22, height: 22, accentColor: 'var(--marino)' }} />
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
        <span className="circulo" style={{ width: 40, height: 40 }}><IcoUbicacion size={20} /></span>
        <span style={{ flex: 1 }}>
          <b style={{ fontSize: 14 }}>Compartir ubicación del vehículo</b>
          <span className="ayuda" style={{ display: 'block' }}>Y mientras tengas el vehículo y la app abierta. Al devolverlo, se deja de enviar.</span>
        </span>
        <input type="checkbox" checked={conUbicacion} onChange={(e) => setConUbicacion(e.target.checked)} />
      </label>

      {error && <div className="error" role="alert">{error}</div>}
      <button className="btn btn-primario btn-grande" disabled={enviando || !vehiculo}>
        {enviando ? 'Registrando…' : 'Confirmar salida'}
        <span className="flecha"><IcoFlecha size={20} /></span>
      </button>
    </form>
  )
}

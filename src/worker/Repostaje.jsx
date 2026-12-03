import { useState } from 'react'
import { supabase, mensajeError } from '../lib/supabase'
import { subirFoto } from '../lib/fotos'
import { IcoFlecha } from '../components/Iconos.jsx'
import { Cabecera } from '../components/Movil.jsx'
import { FotoInput } from '../components/Foto.jsx'

const numero = (s) => {
  const t = String(s).trim()
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
  return Number.isFinite(n) ? n : NaN
}

export default function Repostaje({ desplazamiento: d, onVolver, onHecho }) {
  const [litros, setLitros] = useState('')
  const [importe, setImporte] = useState('')
  const [kmActual, setKmActual] = useState('')
  const [ticket, setTicket] = useState(null)
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function confirmar(e) {
    e.preventDefault()
    setError('')
    const l = numero(litros)
    const imp = numero(importe)
    const k = kmActual ? parseInt(kmActual.replace(/\D/g, ''), 10) : null
    if (!(l > 0)) return setError('Indica los litros.')
    if (!(imp >= 0)) return setError('Indica el importe.')
    if (!ticket) return setError('Haz una foto del ticket.')

    setEnviando(true)
    try {
      const ruta = await subirFoto(ticket, 'tickets')
      const { error } = await supabase.rpc('registrar_repostaje', { p_litros: l, p_importe: imp, p_km: k, p_ticket_path: ruta })
      if (error) throw new Error(mensajeError(error))
    } catch (err) {
      setEnviando(false)
      return setError(err.message)
    }
    onHecho(`Repostaje registrado: ${l} L · ${imp.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' })}`)
  }

  return (
    <form className="movil con-cabecera sin-barra" onSubmit={confirmar}>
      <Cabecera titulo="Registrar" destacado="repostaje" onVolver={onVolver}>
        <span style={{ fontSize: 14, color: '#D3DDF0' }}>{d.vehiculo.nombre} · {d.vehiculo.matricula}</span>
      </Cabecera>
      <div className="seccion-movil">
        <div className="rejilla-2">
          <label className="etiqueta">Litros<input className="campo" inputMode="decimal" value={litros} onChange={(e) => setLitros(e.target.value)} placeholder="Ej. 45,2" /></label>
          <label className="etiqueta">Importe (€)<input className="campo" inputMode="decimal" value={importe} onChange={(e) => setImporte(e.target.value)} placeholder="Ej. 72,30" /></label>
        </div>
        <label className="etiqueta">Kilómetros ahora (opcional)<input className="campo" inputMode="numeric" value={kmActual} onChange={(e) => setKmActual(e.target.value)} /></label>
        <FotoInput etiqueta="Foto del ticket" value={ticket} onChange={setTicket} />
      </div>
      {error && <div className="error" role="alert">{error}</div>}
      <button className="btn btn-primario btn-grande" disabled={enviando}>
        {enviando ? 'Guardando…' : 'Guardar repostaje'}
        <span className="flecha"><IcoFlecha size={20} /></span>
      </button>
    </form>
  )
}

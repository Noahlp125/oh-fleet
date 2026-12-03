import { useEffect, useState } from 'react'
import { abrirFoto } from '../lib/fotos'

// Botón para hacer una o varias fotos con la cámara del móvil, con miniaturas
export function FotoInput({ etiqueta, ayuda, multiple = false, value, onChange }) {
  const archivos = multiple ? value : value ? [value] : []
  const [previas, setPrevias] = useState([])

  useEffect(() => {
    const urls = archivos.map((f) => URL.createObjectURL(f))
    setPrevias(urls)
    return () => urls.forEach((u) => URL.revokeObjectURL(u))
  }, [value])

  function elegir(e) {
    const nuevos = Array.from(e.target.files || [])
    e.target.value = ''
    if (!nuevos.length) return
    onChange(multiple ? [...archivos, ...nuevos].slice(0, 6) : nuevos[0])
  }

  function quitar(i) {
    onChange(multiple ? archivos.filter((_, j) => j !== i) : null)
  }

  return (
    <div className="etiqueta">
      {etiqueta}
      {previas.length > 0 && (
        <div className="miniaturas">
          {previas.map((u, i) => (
            <div className="miniatura" key={u}>
              <img src={u} alt={`Foto ${i + 1}`} />
              <button type="button" aria-label={`Quitar foto ${i + 1}`} onClick={() => quitar(i)}>×</button>
            </div>
          ))}
        </div>
      )}
      {(multiple || previas.length === 0) && (
        <label className="foto-btn">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
          {previas.length ? 'Añadir otra foto' : 'Hacer foto'}
          <input type="file" accept="image/*" capture="environment" multiple={multiple} onChange={elegir} />
        </label>
      )}
      {ayuda && <span className="ayuda">{ayuda}</span>}
    </div>
  )
}

// Botón "Ver foto" para el panel (enlace firmado temporal)
export function VerFoto({ ruta, texto = 'Ver', bucket }) {
  if (!ruta) return <span style={{ color: 'var(--gris)' }}>—</span>
  return <button type="button" className="btn btn-suave btn-peq" onClick={() => abrirFoto(ruta, bucket)}>{texto}</button>
}

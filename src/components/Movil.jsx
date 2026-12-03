import { IcoAtras, IcoHistorial, IcoInicio, IcoPerfil } from './Iconos.jsx'

// Cabecera azul marino de las pantallas interiores (salida, devolución, historial)
export function Cabecera({ titulo, destacado, onVolver, children }) {
  return (
    <header className="cabecera">
      {onVolver && (
        <button type="button" className="circulo-btn oscuro" onClick={onVolver} aria-label="Volver">
          <IcoAtras size={20} />
        </button>
      )}
      <h1>
        {titulo}
        {destacado && <><br /><span>{destacado}</span></>}
      </h1>
      {children}
    </header>
  )
}

// Barra inferior tipo píldora
const PESTANAS = [
  ['inicio', 'Inicio', IcoInicio],
  ['historial', 'Historial', IcoHistorial],
  ['perfil', 'Perfil', IcoPerfil],
]

export function BarraInferior({ actual, onCambiar }) {
  return (
    <nav className="barra-inferior" aria-label="Navegación">
      {PESTANAS.map(([id, nombre, Ico]) => (
        <button key={id} type="button" className={actual === id ? 'activa' : ''} aria-current={actual === id ? 'page' : undefined}
          aria-label={nombre} onClick={() => onCambiar(id)}>
          <Ico size={21} />
          {actual === id && <span>{nombre}</span>}
        </button>
      ))}
    </nav>
  )
}

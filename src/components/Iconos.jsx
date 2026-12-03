// Iconos de trazo (estilo lineal). Decorativos: aria-hidden.
const base = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }

function Svg({ size = 22, children, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...base} {...rest}>
      {children}
    </svg>
  )
}

export const IcoCoche = (p) => (
  <Svg {...p}><path d="M5 16h14l-1.6-6.2A2 2 0 0 0 15.5 8.3h-7a2 2 0 0 0-1.9 1.5z" /><path d="M3.5 16h17v2.5h-17z" /><circle cx="7.5" cy="18.5" r="1.6" /><circle cx="16.5" cy="18.5" r="1.6" /></Svg>
)
export const IcoSalida = (p) => (
  <Svg {...p}><path d="M14 4h5v16h-5" /><path d="M10 16l4-4-4-4" /><path d="M14 12H4" /></Svg>
)
export const IcoDevolver = (p) => (
  <Svg {...p}><path d="M9 14 4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" /></Svg>
)
export const IcoInicio = (p) => (
  <Svg {...p}><path d="M4 11 12 4l8 7" /><path d="M6 10v10h12V10" /></Svg>
)
export const IcoHistorial = (p) => (
  <Svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></Svg>
)
export const IcoPerfil = (p) => (
  <Svg {...p}><circle cx="12" cy="8" r="3.8" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" /></Svg>
)
export const IcoAtras = (p) => (
  <Svg {...p}><path d="M15 5l-7 7 7 7" /></Svg>
)
export const IcoFlecha = (p) => (
  <Svg {...p}><path d="M5 12h14" /><path d="M13 6l6 6-6 6" /></Svg>
)
export const IcoUbicacion = (p) => (
  <Svg {...p}><path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></Svg>
)
export const IcoPersonas = (p) => (
  <Svg {...p}><circle cx="9" cy="8.5" r="3.2" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0" /><path d="M16 5.6a3.2 3.2 0 0 1 0 5.8" /><path d="M17.5 13.6A5.5 5.5 0 0 1 20.5 19" /></Svg>
)
export const IcoKm = (p) => (
  <Svg {...p}><path d="M4.5 16a7.5 7.5 0 1 1 15 0" /><path d="M12 16l3.5-4.5" /><circle cx="12" cy="16" r="1" /></Svg>
)
export const IcoAviso = (p) => (
  <Svg {...p}><path d="M12 4 2.8 19.5h18.4z" /><path d="M12 10v4" /><path d="M12 17h.01" /></Svg>
)
export const IcoMulta = (p) => (
  <Svg {...p}><path d="M7 3.5h7.5L19 8v12.5H7z" /><path d="M14 3.5V8h5" /><path d="M10 13h6M10 16.5h4" /></Svg>
)
export const IcoPanel = (p) => (
  <Svg {...p}><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></Svg>
)
export const IcoLlave = (p) => (
  <Svg {...p}><circle cx="8" cy="15" r="4" /><path d="M11 12l8-8" /><path d="M16 7l2.5 2.5" /></Svg>
)
export const IcoLista = (p) => (
  <Svg {...p}><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></Svg>
)
export const IcoSalir = (p) => (
  <Svg {...p}><path d="M10 4H5v16h5" /><path d="M14 16l4-4-4-4" /><path d="M18 12H9" /></Svg>
)
export const IcoSurtidor = (p) => (
  <Svg {...p}><path d="M5 20V5a1.5 1.5 0 0 1 1.5-1.5h6A1.5 1.5 0 0 1 14 5v15" /><path d="M3.5 20h12" /><path d="M7.5 7.5h4" /><path d="M14 10h2a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 0 3 0V8.5L18 6" /></Svg>
)
export const IcoHistorialCambios = (p) => (
  <Svg {...p}><path d="M4 12a8 8 0 1 0 2.4-5.7" /><path d="M4 4v4h4" /><path d="M12 8v4l2.5 1.5" /></Svg>
)
export const IcoCalendario = (p) => (
  <Svg {...p}><rect x="4" y="5" width="16" height="15" rx="2.5" /><path d="M4 10h16M8.5 3v4M15.5 3v4" /></Svg>
)
export const IcoReloj = (p) => (
  <Svg {...p}><path d="M8 4h8M9 4v3a3 3 0 0 0 6 0V4" /><rect x="5" y="9" width="14" height="11" rx="2.5" /><path d="M9 13h6M9 16.5h4" /></Svg>
)
export const IcoMapa = (p) => (
  <Svg {...p}><path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6z" /><path d="M9 4v14M15 6v14" /></Svg>
)

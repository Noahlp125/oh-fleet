import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { IcoAviso, IcoCoche, IcoHistorialCambios, IcoLista, IcoLlave, IcoMapa, IcoMulta, IcoPanel, IcoSurtidor } from '../components/Iconos.jsx'
import Mapa from './Mapa.jsx'
import Repostajes from './Repostajes.jsx'
import Auditoria from './Auditoria.jsx'
import Panel from './Panel.jsx'
import Vehiculos from './Vehiculos.jsx'
import Trabajadores from './Trabajadores.jsx'
import Desplazamientos from './Desplazamientos.jsx'
import Multas from './Multas.jsx'
import Incidencias from './Incidencias.jsx'

const SECCIONES = [
  ['panel', 'Panel', IcoPanel],
  ['mapa', 'Mapa', IcoMapa],
  ['vehiculos', 'Vehículos', IcoCoche],
  ['trabajadores', 'Trabajadores', IcoLlave],
  ['desplazamientos', 'Desplazamientos', IcoLista],
  ['multas', 'Multas', IcoMulta],
  ['incidencias', 'Incidencias', IcoAviso],
  ['repostajes', 'Repostajes', IcoSurtidor],
  ['auditoria', 'Registro de cambios', IcoHistorialCambios],
]

export default function Admin({ perfil }) {
  const [seccion, setSeccion] = useState('panel')
  // Permite saltar a Multas con un desplazamiento ya identificado desde el buscador del panel
  const [multaPrevia, setMultaPrevia] = useState(null)

  function irA(s, datos = null) {
    setMultaPrevia(datos)
    setSeccion(s)
  }

  return (
    <div className="admin">
      <nav className="admin-menu" aria-label="Menú principal">
        <p className="marca"><i>OH</i> FLEET</p>
        {SECCIONES.map(([id, nombre, Ico]) => (
          <button key={id} className={seccion === id ? 'activo' : ''} aria-current={seccion === id ? 'page' : undefined}
            onClick={() => irA(id)}>
            <Ico size={20} /> {nombre}
          </button>
        ))}
        <div className="pie">
          <b>{perfil.nombre}</b><br />
          <a href="/" style={{ color: '#fff' }}>Abrir app móvil</a> · <button onClick={() => supabase.auth.signOut()}>Salir</button>
          <p style={{ margin: '10px 0 0', fontSize: 12, opacity: .8 }}>Integración con Odoo: fase 2</p>
        </div>
      </nav>
      <main className="admin-main">
        {seccion === 'panel' && <Panel irA={irA} />}
        {seccion === 'vehiculos' && <Vehiculos />}
        {seccion === 'trabajadores' && <Trabajadores perfil={perfil} />}
        {seccion === 'desplazamientos' && <Desplazamientos />}
        {seccion === 'multas' && <Multas previa={multaPrevia} />}
        {seccion === 'incidencias' && <Incidencias />}
        {seccion === 'mapa' && <Mapa />}
        {seccion === 'repostajes' && <Repostajes />}
        {seccion === 'auditoria' && <Auditoria />}
      </main>
    </div>
  )
}

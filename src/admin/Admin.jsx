import { useState } from 'react'
import { supabase } from '../lib/supabase'
import Panel from './Panel.jsx'
import Vehiculos from './Vehiculos.jsx'
import Trabajadores from './Trabajadores.jsx'
import Desplazamientos from './Desplazamientos.jsx'
import Multas from './Multas.jsx'
import Incidencias from './Incidencias.jsx'

const SECCIONES = [
  ['panel', 'Panel'],
  ['vehiculos', 'Vehículos'],
  ['trabajadores', 'Trabajadores'],
  ['desplazamientos', 'Desplazamientos'],
  ['multas', 'Multas'],
  ['incidencias', 'Incidencias'],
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
        <p className="marca">OH FLEET</p>
        {SECCIONES.map(([id, nombre]) => (
          <button key={id} className={seccion === id ? 'activo' : ''} aria-current={seccion === id ? 'page' : undefined}
            onClick={() => irA(id)}>{nombre}</button>
        ))}
        <div className="pie">
          {perfil.nombre}<br />
          <a href="/" style={{ color: '#fff' }}>Abrir app móvil</a> · <button onClick={() => supabase.auth.signOut()}>Salir</button>
          <p style={{ margin: '14px 0 0', fontSize: 12, opacity: .85 }}>Integración con Odoo y GPS continuo: fase 2</p>
        </div>
      </nav>
      <main className="admin-main">
        {seccion === 'panel' && <Panel irA={irA} />}
        {seccion === 'vehiculos' && <Vehiculos />}
        {seccion === 'trabajadores' && <Trabajadores perfil={perfil} />}
        {seccion === 'desplazamientos' && <Desplazamientos />}
        {seccion === 'multas' && <Multas previa={multaPrevia} />}
        {seccion === 'incidencias' && <Incidencias />}
      </main>
    </div>
  )
}

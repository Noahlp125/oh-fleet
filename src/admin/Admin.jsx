import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { IcoCalendario, IcoReloj, IcoCoche, IcoHistorialCambios, IcoLista, IcoLlave, IcoMapa, IcoMulta, IcoPersonas } from '../components/Iconos.jsx'
import RegistroDia from './RegistroDia.jsx'
import Calendario from './Calendario.jsx'
import Consulta from './Consulta.jsx'
import Historial from './Historial.jsx'
import Vehiculos from './Vehiculos.jsx'
import PersonalObras from './PersonalObras.jsx'
import Multas from './Multas.jsx'
import Administradores from './Administradores.jsx'
import Auditoria from './Auditoria.jsx'

const SECCIONES = [
  ['registro', 'Registro del día', IcoReloj],
  ['calendario', 'Calendario', IcoCalendario],
  ['consulta', 'Consulta por día', IcoMapa],
  ['historial', 'Historial', IcoLista],
  ['vehiculos', 'Vehículos', IcoCoche],
  ['personal', 'Personal y obras', IcoPersonas],
  ['multas', 'Multas', IcoMulta],
  ['administradores', 'Administradores', IcoLlave],
  ['auditoria', 'Registro de cambios', IcoHistorialCambios],
]

export default function Admin({ perfil }) {
  const [seccion, setSeccion] = useState('registro')
  // Datos que una sección pasa a otra (p. ej. la fecha a consultar o una multa a registrar)
  const [datos, setDatos] = useState(null)
  const [clave, setClave] = useState(0)

  function irA(s, d = null) {
    setDatos(d)
    setSeccion(s)
    setClave((k) => k + 1)
    window.scrollTo(0, 0)
  }

  return (
    <div className="admin">
      <nav className="admin-menu" aria-label="Menú principal">
        <p className="marca"><i>OH</i> FLEET</p>
        {SECCIONES.map(([id, nombre, Ico]) => (
          <button key={id} className={seccion === id ? 'activo' : ''} aria-current={seccion === id ? 'page' : undefined} onClick={() => irA(id)}>
            <Ico size={20} /> {nombre}
          </button>
        ))}
        <div className="pie">
          <b>{perfil.nombre}</b><br />
          <button onClick={() => supabase.auth.signOut()}>Cerrar sesión</button>
        </div>
      </nav>
      <main className="admin-main" key={clave}>
        {seccion === 'registro' && <RegistroDia irA={irA} fechaInicial={typeof datos === 'string' ? datos : null} />}
        {seccion === 'calendario' && <Calendario irA={irA} />}
        {seccion === 'consulta' && <Consulta irA={irA} fechaInicial={typeof datos === 'string' ? datos : null} />}
        {seccion === 'historial' && <Historial irA={irA} />}
        {seccion === 'vehiculos' && <Vehiculos />}
        {seccion === 'personal' && <PersonalObras />}
        {seccion === 'multas' && <Multas previa={datos && typeof datos === 'object' ? datos : null} />}
        {seccion === 'administradores' && <Administradores perfil={perfil} />}
        {seccion === 'auditoria' && <Auditoria />}
      </main>
    </div>
  )
}

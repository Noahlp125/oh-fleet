import { supabase } from './supabase'

// Datos fijos que usan varias pantallas
export async function cargarCatalogo() {
  const [{ data: personal }, { data: vehiculos }, { data: obras }] = await Promise.all([
    supabase.from('personal').select('*').order('nombre'),
    supabase.from('vehiculos').select('*').order('nombre'),
    supabase.from('obras').select('*').eq('activo', true).order('nombre'),
  ])
  return { personal: personal || [], vehiculos: vehiculos || [], obras: obras || [] }
}

// Registros con todo lo necesario para mostrarlos
export const SELECT_REGISTRO = `*,
  encargado:personal!registros_encargado_id_fkey(id, nombre),
  conductor:personal!registros_conductor_id_fkey(id, nombre),
  vehiculo:vehiculos(id, nombre, matricula),
  registro_personas(persona_id, persona:personal(id, nombre)),
  registro_sitios(*)`

export function ordenarSitios(r) {
  return [...(r.registro_sitios || [])].sort((a, b) => a.orden - b.orden)
}

export const equipoTexto = (r) =>
  [...(r.registro_personas || []).map((p) => p.persona?.nombre), ...(r.otras_personas || [])].filter(Boolean).join(', ')
export const sitiosTexto = (r) => ordenarSitios(r).map((s) => s.nombre).join(' → ')

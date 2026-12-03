import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  console.error('Faltan VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en el archivo .env')
}

// persistSession + autoRefreshToken: la sesión se queda iniciada en el móvil
export const supabase = createClient(url, anonKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
})

// Convierte los errores de Supabase/Postgres en un mensaje legible
export function mensajeError(error) {
  if (!error) return ''
  return error.message?.replace(/^.*?ERROR:\s*/, '') || 'Ha ocurrido un error'
}

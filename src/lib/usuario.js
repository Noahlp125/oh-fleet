// Debe coincidir con DOMINIO_TELEFONO de supabase/functions/admin-users/index.ts
export const DOMINIO_TELEFONO = 'movil.ohfleet.local'

// El trabajador puede entrar con su correo o con su teléfono
export function usuarioAEmail(usuario) {
  const v = usuario.trim().toLowerCase()
  if (v.includes('@')) return v
  return `${v.replace(/\D/g, '')}@${DOMINIO_TELEFONO}`
}

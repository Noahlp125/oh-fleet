// OH FLEET · Gestión de trabajadores (solo administradores)
// Acciones: crear, cambiar_pin, cerrar_sesion, baja, reactivar
// Despliegue: supabase functions deploy admin-users
import { createClient } from 'npm:@supabase/supabase-js@2'

// Los usuarios que entran con teléfono se guardan con un correo interno.
// Debe coincidir con DOMINIO_TELEFONO de src/lib/usuario.js
const DOMINIO_TELEFONO = 'movil.ohfleet.local'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })
}

function usuarioAEmail(usuario: string) {
  const v = usuario.trim().toLowerCase()
  if (v.includes('@')) return v
  const digitos = v.replace(/\D/g, '')
  if (digitos.length < 9) throw new Error('Teléfono no válido')
  return `${digitos}@${DOMINIO_TELEFONO}`
}

// PIN elegido por administración (mínimo 6 caracteres, lo exige Supabase) o uno aleatorio de 6 cifras
function pinElegido(valor: unknown) {
  const v = String(valor ?? '').trim()
  if (!v) return generarPin()
  if (v.length < 6) throw new Error('El PIN o la contraseña deben tener al menos 6 caracteres')
  return v
}

function generarPin() {
  const a = new Uint32Array(1)
  crypto.getRandomValues(a)
  return String(a[0] % 1_000_000).padStart(6, '0')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  try {
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false } },
    )

    // ¿Quién llama? Tiene que ser un admin activo
    const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '')
    const { data: { user } } = await admin.auth.getUser(token)
    if (!user) return json({ error: 'No autenticado' }, 401)
    const { data: yo } = await admin.from('profiles').select('rol, activo').eq('id', user.id).single()
    if (!yo || yo.rol !== 'admin' || !yo.activo) return json({ error: 'Solo administradores' }, 403)

    const body = await req.json()
    const ahora = new Date().toISOString()

    switch (body.accion) {
      case 'crear': {
        const nombre = String(body.nombre ?? '').trim()
        const usuario = String(body.usuario ?? '').trim()
        if (!nombre || !usuario) return json({ error: 'Faltan el nombre o el usuario' }, 400)
        const email = usuarioAEmail(usuario)
        const pin = pinElegido(body.pin)
        const { data, error } = await admin.auth.admin.createUser({ email, password: pin, email_confirm: true })
        if (error) return json({ error: error.message }, 400)
        const { error: e2 } = await admin.from('profiles').insert({
          id: data.user.id,
          nombre,
          usuario,
          rol: body.rol === 'trabajador' ? 'trabajador' : 'admin',
        })
        if (e2) {
          await admin.auth.admin.deleteUser(data.user.id)
          return json({ error: e2.message }, 400)
        }
        return json({ pin })
      }

      case 'cambiar_pin': {
        const pin = pinElegido(body.pin)
        const { error } = await admin.auth.admin.updateUserById(body.user_id, { password: pin })
        if (error) return json({ error: error.message }, 400)
        await admin.from('profiles').update({ sesion_revocada_at: ahora }).eq('id', body.user_id)
        return json({ pin })
      }

      case 'cerrar_sesion': {
        await admin.from('profiles').update({ sesion_revocada_at: ahora }).eq('id', body.user_id)
        return json({ ok: true })
      }

      case 'baja': {
        if (body.user_id === user.id) return json({ error: 'No puedes darte de baja a ti misma' }, 400)
        await admin.auth.admin.updateUserById(body.user_id, { ban_duration: '876000h' })
        await admin.from('profiles').update({ activo: false, sesion_revocada_at: ahora }).eq('id', body.user_id)
        return json({ ok: true })
      }

      case 'reactivar': {
        await admin.auth.admin.updateUserById(body.user_id, { ban_duration: 'none' })
        await admin.from('profiles').update({ activo: true }).eq('id', body.user_id)
        return json({ ok: true })
      }

      default:
        return json({ error: 'Acción no válida' }, 400)
    }
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500)
  }
})

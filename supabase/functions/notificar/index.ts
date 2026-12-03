// OH FLEET · Avisos por correo a administración
// Se llama desde Database Webhooks de Supabase: INSERT en "multas" e INSERT/UPDATE en "registros".
// Envía el correo con Resend (https://resend.com, plan gratuito).
//
// Secretos necesarios (Supabase › Edge Functions › Secrets):
//   RESEND_API_KEY   clave de Resend
//   AVISOS_EMAIL     destinatarios separados por comas
//   AVISOS_FROM      remitente, p. ej. "OH FLEET <avisos@ohcasasmodulares.com>"
//                    (sin dominio verificado en Resend: "OH FLEET <onboarding@resend.dev>",
//                     que solo puede enviar al correo de la cuenta de Resend)
//   WEBHOOK_SECRET   cadena aleatoria; la misma que pongas en la cabecera del webhook
//   APP_URL          dirección pública del panel, p. ej. https://oh-fleet.vercel.app
//
// Despliegue: npx supabase functions deploy notificar --no-verify-jwt --use-api
import { createClient } from 'npm:@supabase/supabase-js@2'

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

const fecha = (iso: string) =>
  new Date(iso).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'short' })

function plantilla(titulo: string, filas: [string, string][], appUrl: string) {
  const cuerpo = filas
    .map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#66718C">${esc(k)}</td><td style="padding:6px 0;font-weight:600">${esc(v)}</td></tr>`)
    .join('')
  return `<div style="font-family:Arial,sans-serif;max-width:520px;color:#0F1B33">
    <div style="background:#0F2140;color:#fff;padding:18px 22px;border-radius:16px 16px 0 0;font-size:18px;font-weight:700">OH FLEET · ${esc(titulo)}</div>
    <div style="border:1px solid #E3E8F1;border-top:none;padding:18px 22px;border-radius:0 0 16px 16px">
      <table style="font-size:14px;border-collapse:collapse">${cuerpo}</table>
      ${appUrl ? `<p style="margin:18px 0 0"><a href="${esc(appUrl)}/admin" style="background:#0F2140;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none">Abrir el panel</a></p>` : ''}
    </div></div>`
}

Deno.serve(async (req) => {
  if (req.headers.get('x-webhook-secret') !== Deno.env.get('WEBHOOK_SECRET')) {
    return new Response('No autorizado', { status: 401 })
  }

  const { type, table, record, old_record } = await req.json()
  if (!record) return new Response('ignorado')
  // Multas: solo altas. Registros diarios: altas o cambios en los que aparece una incidencia nueva.
  if (table === 'multas' && type !== 'INSERT') return new Response('ignorado')
  if (table === 'registros' && (!record.incidencias || (type === 'UPDATE' && old_record?.incidencias === record.incidencias))) {
    return new Response('sin incidencia nueva')
  }

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  })
  const { data: vehiculo } = record.vehiculo_id
    ? await db.from('vehiculos').select('nombre, matricula').eq('id', record.vehiculo_id).single()
    : { data: null }
  const coche = vehiculo ? `${vehiculo.nombre} · ${vehiculo.matricula}` : 'Sin vehículo'
  const appUrl = Deno.env.get('APP_URL') ?? ''

  let asunto = ''
  let html = ''

  if (table === 'multas') {
    // Solo avisamos de las que no se han podido asignar solas a un conductor
    if (record.conductor_id) return new Response('multa ya identificada')
    asunto = `Multa sin identificar · ${coche}`
    html = plantilla('Multa sin identificar', [
      ['Vehículo', coche],
      ['Fecha y hora', fecha(record.fecha_hora)],
      ['Importe', record.importe != null ? `${record.importe} €` : '—'],
      ['Motivo', 'No hay ningún desplazamiento registrado a esa hora'],
    ], appUrl)
  } else if (table === 'registros') {
    const { data: enc } = await db.from('personal').select('nombre').eq('id', record.encargado_id).single()
    asunto = `Incidencia · ${coche}`
    html = plantilla('Incidencia en el registro diario', [
      ['Día', new Date(record.fecha + 'T12:00').toLocaleDateString('es-ES')],
      ['Equipo de', enc?.nombre ?? '—'],
      ['Vehículo', coche],
      ['Incidencia', record.incidencias],
    ], appUrl)
  } else if (table === 'incidencias') {
    let quien = 'Administración'
    if (record.desplazamiento_id) {
      const { data } = await db.from('desplazamientos').select('conductor:profiles(nombre)').eq('id', record.desplazamiento_id).single()
      // @ts-ignore relación embebida
      quien = data?.conductor?.nombre ?? quien
    }
    asunto = `Nueva incidencia · ${coche}`
    html = plantilla('Nueva incidencia', [
      ['Vehículo', coche],
      ['Registrada por', quien],
      ['Descripción', record.descripcion],
      ['Fotos', String(record.fotos?.length ?? 0)],
      ['Fecha', fecha(record.created_at)],
    ], appUrl)
  } else {
    return new Response('tabla no gestionada')
  }

  const destinatarios = (Deno.env.get('AVISOS_EMAIL') ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  if (!destinatarios.length) return new Response('sin destinatarios', { status: 500 })

  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: Deno.env.get('AVISOS_FROM') ?? 'OH FLEET <onboarding@resend.dev>',
      to: destinatarios,
      subject: asunto,
      html,
    }),
  })
  if (!r.ok) return new Response(`Error de Resend: ${await r.text()}`, { status: 502 })
  return new Response('enviado')
})

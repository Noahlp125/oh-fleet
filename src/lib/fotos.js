import { supabase } from './supabase'

// Reduce la foto antes de subirla (las del móvil pesan 3-8 MB)
async function comprimir(file, max = 1600, calidad = 0.75) {
  try {
    const img = await createImageBitmap(file)
    const escala = Math.min(1, max / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * escala)
    canvas.height = Math.round(img.height * escala)
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', calidad))
    return blob || file
  } catch {
    return file // si el navegador no puede leerla, se sube tal cual
  }
}

// Sube al bucket privado "fotos", dentro de la carpeta del usuario: <uid>/<carpeta>/<uuid>.jpg
export async function subirFoto(file, carpeta) {
  const { data } = await supabase.auth.getSession()
  const uid = data.session?.user?.id
  if (!uid) throw new Error('Sesión no válida')
  const blob = await comprimir(file)
  const ruta = `${uid}/${carpeta}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from('fotos').upload(ruta, blob, { contentType: 'image/jpeg' })
  if (error) throw new Error('No se pudo subir la foto: ' + error.message)
  return ruta
}

// Enlace temporal (5 min) para ver una foto privada
export async function abrirFoto(ruta, bucket = 'fotos') {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(ruta, 300)
  if (error) return alert('No se pudo abrir la foto.')
  window.open(data.signedUrl, '_blank', 'noopener')
}

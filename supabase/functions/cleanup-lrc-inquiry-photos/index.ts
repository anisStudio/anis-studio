// Maintenance only. No browser invocation; invoke daily with the service role credential.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.2'
Deno.serve(async request => {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!key || request.headers.get('Authorization') !== `Bearer ${key}`) return new Response('Forbidden', { status: 403 })
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const client = createClient(Deno.env.get('SUPABASE_URL')!, key, { auth: { persistSession: false } })
  const { data, error } = await client.rpc('expired_lrc_photo_uploads')
  if (error) return new Response('Cleanup unavailable', { status: 503 })
  let cleaned = 0
  for (const grant of data ?? []) {
    const { error: removeError } = await client.storage.from('lrc-inquiry-photos').remove(grant.paths)
    if (removeError) continue
    const { error: finishError } = await client.rpc('remove_expired_lrc_photo_upload', { p_request_id: grant.request_id })
    if (!finishError) cleaned++
  }
  return Response.json({ cleaned })
})

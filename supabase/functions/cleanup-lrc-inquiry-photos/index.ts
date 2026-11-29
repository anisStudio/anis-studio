// Scheduled maintenance. The dedicated token can only authorize this cleanup endpoint.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.2'
Deno.serve(async request => {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!key) return new Response('Cleanup unavailable', { status: 503 })
  const serviceRequest = request.headers.get('Authorization') === `Bearer ${key}`
  const token = request.headers.get('X-LRC-Cleanup-Token')
  if (!serviceRequest && (!token || !/^[0-9]{10}:[a-f0-9]{64}$/.test(token))) return new Response('Forbidden', { status: 403 })
  const client = createClient(Deno.env.get('SUPABASE_URL')!, key, { auth: { persistSession: false } })
  if (!serviceRequest) {
    const { data: valid, error: authError } = await client.rpc('validate_lrc_photo_cleanup_token', { p_token: token })
    if (authError || valid !== true) return new Response('Forbidden', { status: 403 })
  }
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

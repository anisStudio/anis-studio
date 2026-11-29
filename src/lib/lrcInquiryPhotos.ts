import { supabase, isSupabaseConfigured } from './supabase'
import type { LrcInquiryPayload } from './lrcInquiries'

export const LRC_PHOTO_LIMIT = 5
export const LRC_PHOTO_BYTES = 10 * 1024 * 1024
export const LRC_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export interface LrcPhotoAttempt { fingerprint: string; requestId: string }
export function validateLrcPhotos(files: File[], language: 'hr' | 'en'): void {
  if (files.length > LRC_PHOTO_LIMIT) throw new Error(language === 'hr' ? 'Možete dodati najviše 5 fotografija.' : 'You can add up to 5 photos.')
  if (files.some(f => !LRC_PHOTO_TYPES.includes(f.type) || f.size < 1 || f.size > LRC_PHOTO_BYTES || f.name.length > 255)) {
    throw new Error(language === 'hr' ? 'Odaberite JPG, PNG ili WebP fotografije, do 10 MB po fotografiji.' : 'Choose JPG, PNG or WebP photos, up to 10 MB each.')
  }
}
async function photoManifest(files: File[]) {
  return Promise.all(files.map(async f => {
    const bytes = await f.arrayBuffer()
    const head = new Uint8Array(bytes.slice(0, 12))
    const valid = f.type === 'image/jpeg' ? head[0] === 255 && head[1] === 216 && head[2] === 255
      : f.type === 'image/png' ? [137,80,78,71,13,10,26,10].every((n,i) => head[i] === n)
      : String.fromCharCode(...head.slice(0,4)) === 'RIFF' && String.fromCharCode(...head.slice(8,12)) === 'WEBP'
    if (!valid) throw new Error('invalid_photo')
    const hash = await crypto.subtle.digest('SHA-256', bytes)
    return { name: f.name, type: f.type, size: f.size, sha256: Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,'0')).join('') }
  }))
}
/** Retains the request identity after a lost response. Completed retries return the same receipt. */
export async function submitLrcInquiryWithPhotos(
  payload: LrcInquiryPayload, files: File[], attempt: { current: LrcPhotoAttempt | null },
  progress: (current: number, total: number) => void,
): Promise<void> {
  validateLrcPhotos(files, payload.language)
  if (!isSupabaseConfigured || !supabase || files.length === 0) throw new Error(payload.language === 'hr' ? 'Slanje trenutačno nije dostupno. Pokušajte ponovno kasnije.' : 'Sending is currently unavailable. Please try again later.')
  try {
    const manifest = await photoManifest(files)
    const normalized = { ...payload, phone: payload.phone || null }
    const fingerprint = JSON.stringify([normalized,manifest])
    if (attempt.current?.fingerprint !== fingerprint) attempt.current = { fingerprint, requestId: crypto.randomUUID() }
    const requestId = attempt.current.requestId
    const { data: grant, error: beginError } = await supabase.rpc('begin_lrc_inquiry_submission', { p_request_id: requestId, p_payload: normalized, p_files: manifest })
    if (beginError || !grant?.inquiry_id || !grant?.token || !Array.isArray(grant?.paths) || grant.paths.length !== files.length) {
      if (beginError?.message?.includes('upload_expired')) attempt.current = null
      throw new Error('submission_unavailable')
    }
    if (grant.submitted === true) return
    for (let i = 0; i < files.length; i++) {
      progress(i + 1, files.length)
      const { error } = await supabase.storage.from('lrc-inquiry-photos').upload(grant.paths[i], files[i], { contentType: files[i].type, upsert: false })
      // Immutable paths allow retries. The final transaction verifies every stored object's metadata.
      if (error && !['409','Duplicate'].includes(String(error.statusCode)) && error.message !== 'The resource already exists') throw new Error('photo_upload_failed')
    }
    const { data: receipt, error } = await supabase.rpc('complete_lrc_inquiry_submission', { p_request_id: requestId, p_token: grant.token, p_payload: normalized })
    if (error || receipt !== grant.inquiry_id) throw new Error('submission_incomplete')
  } catch {
    throw new Error(payload.language === 'hr'
      ? 'Upit i fotografije nisu potvrđeni kao poslani. Tekst i odabir su sačuvani; pokušajte ponovno.'
      : 'Your inquiry and photos have not been confirmed as sent. Your text and selection are preserved; please retry.')
  }
}

export interface LrcInquiryPhoto { id: string; original_name: string; url: string }
export async function fetchLrcInquiryPhotos(inquiryId: string): Promise<LrcInquiryPhoto[]> {
  if (!supabase) throw new Error('Fotografije trenutačno nisu dostupne.')
  const { data, error } = await supabase.from('lrc_inquiry_photos').select('id,original_name,storage_path').eq('inquiry_id', inquiryId).order('slot')
  if (error) throw new Error('Fotografije nisu učitane. Pokušajte ponovno.')
  return Promise.all((data ?? []).map(async photo => {
    const { data: signed, error: signingError } = await supabase!.storage.from('lrc-inquiry-photos').createSignedUrl(photo.storage_path, 300)
    if (signingError || !signed?.signedUrl) throw new Error('Fotografije nisu učitane. Pokušajte ponovno.')
    return { id: photo.id, original_name: photo.original_name, url: signed.signedUrl }
  }))
}

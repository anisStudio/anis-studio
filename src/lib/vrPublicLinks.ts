import { supabase, isSupabaseConfigured } from './supabase'

export async function renewVrPublicLink(projectId: string): Promise<string> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase nije konfiguriran.')
  }
  const { data, error } = await supabase.rpc('admin_renew_vr_public_link', {
    p_project_id: projectId,
  })
  if (error) throw error
  if (typeof data !== 'string' || !Number.isFinite(Date.parse(data))) {
    throw new Error('Nije vraćen valjan rok poveznice.')
  }
  return data
}

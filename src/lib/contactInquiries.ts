import { supabase, isSupabaseConfigured } from './supabase'

export interface ContactInquiryPayload {
  name: string
  email: string
  message: string
  language: 'hr' | 'en'
  department?: 'lrc' | 'interiors' | 'web_atelier'
}

/**
 * Submits a contact inquiry to Supabase (reuses lrc_inquiries table with source='contact').
 * Fails closed when the submission service is unavailable.
 * 
 * @param payload - The contact inquiry data to submit
 * @throws Error if Supabase is configured but the submission fails
 */
export async function submitContactInquiry(payload: ContactInquiryPayload): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error(payload.language === 'hr'
      ? 'Slanje trenutačno nije dostupno. Pokušajte kasnije ili nam se javite e-mailom.'
      : 'Sending is currently unavailable. Please try later or contact us by email.')
  }

  const { error } = await supabase
    .from('lrc_inquiries')
    .insert([
      {
        name: payload.name,
        email: payload.email,
        phone: null, // Contact form doesn't have phone field
        product: 'N/A', // Not applicable for contact inquiries
        description: payload.message,
        language: payload.language,
        source: payload.department ? `contact:${payload.department}` : 'contact',
        status: 'new'
      }
    ])

  if (error) {
    throw new Error(payload.language === 'hr' ? 'Upit nije prihvaćen. Pokušajte kasnije ili nam se javite e-mailom.' : 'Your inquiry was not accepted. Please try later or contact us by email.')
  }
}

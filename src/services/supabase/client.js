import { createClient } from '@supabase/supabase-js'
import { normalizeSupabaseUrl } from '@/utils/env'

const url = import.meta.env.VITE_SUPABASE_URL ? normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL) : undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

/**
 * True only when real credentials are present. We never fake a connection:
 * without them the app shows a setup screen instead (see ConfigGate).
 * The anon key is public by design; Row Level Security protects the data.
 */
export const isSupabaseConfigured = Boolean(
  url && anonKey && /^https?:\/\//.test(url) && !url.includes('your-project') && anonKey !== 'your-anon-key',
)

export const supabase = isSupabaseConfigured
  ? createClient(url, anonKey, {
      // All PairPlay tables/functions live in the `pairplay` schema (isolated from your other tables).
      db: { schema: 'pairplay' },
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
      realtime: { params: { eventsPerSecond: 10 } },
    })
  : null

function client() {
  if (!supabase) throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.')
  return supabase
}

/** Call a Postgres function (RPC); throws the Supabase error so callers can map it. */
export async function rpc(name, args = {}) {
  const { data, error } = await client().rpc(name, args)
  if (error) throw error
  return data
}

/** Unwrap a PostgREST response { data, error } */
export function unwrap({ data, error }) {
  if (error) throw error
  return data
}

export const db = () => client()

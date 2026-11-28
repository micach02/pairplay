// Supabase Edge Function: permanently delete the calling user's account.
//
// Why an Edge Function? Deleting an auth user requires the SERVICE ROLE key, which
// must never be shipped to the browser. The function:
//   1. verifies the caller's JWT (the user can only delete THEMSELVES),
//   2. unlinks their couple (so the partner is never left with a dangling space),
//   3. removes their uploaded files from storage,
//   4. deletes the auth user; FK cascades remove their profile, answers, notes, etc.
//
// Deploy:  supabase functions deploy delete-account
// Secrets: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (set automatically on Supabase)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ error: 'not_authenticated' }, 401)

  const url = Deno.env.get('SUPABASE_URL')!
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } })
  const { data: userData, error: userErr } = await asUser.auth.getUser()
  if (userErr || !userData.user) return json({ error: 'not_authenticated' }, 401)
  const userId = userData.user.id

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  const { data: prep, error: prepErr } = await admin.schema('pairplay').rpc('admin_prepare_account_deletion', { p_user: userId })
  if (prepErr) return json({ error: prepErr.message }, 500)

  // Remove the user's private uploads and avatar files.
  const paths: string[] = prep?.storage_paths ?? []
  if (paths.length) await admin.storage.from('pairplay-memories').remove(paths)
  const { data: avatarFiles } = await admin.storage.from('pairplay-avatars').list(userId)
  if (avatarFiles?.length) await admin.storage.from('pairplay-avatars').remove(avatarFiles.map((f) => `${userId}/${f.name}`))

  const { error: delErr } = await admin.auth.admin.deleteUser(userId)
  if (delErr) return json({ error: delErr.message }, 500)

  return json({ ok: true })
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

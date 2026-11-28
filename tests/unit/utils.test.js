import { describe, it, expect } from 'vitest'
import { normalizeCode, isValidInviteCode, isValidRoomCode, extractCode, inviteUrl, prettyCode } from '../../src/utils/codes.js'
import { compatibility, rankPlayers, outcome, tallyTags, answeringOrder } from '../../src/utils/scoring.js'
import { friendlyError, errorCode } from '../../src/utils/errors.js'
import { nextOccurrence, daysUntil, dayjs } from '../../src/utils/dates.js'
import { loginSchema, registerSchema, resetSchema, eventSchema, validateImage, MEMORY_TYPES, MEMORY_MAX_BYTES } from '../../src/utils/validation.js'
import { cn } from '../../src/utils/cn.js'
import { normalizeSupabaseUrl } from '../../src/utils/env.js'

describe('codes', () => {
  it('normalises and validates', () => {
    expect(normalizeCode(' abcd-2345 ')).toBe('ABCD2345')
    expect(isValidInviteCode('abcd2345')).toBe(true)
    expect(isValidInviteCode('ABCD234')).toBe(false)
    expect(isValidInviteCode('ABCD0OIL')).toBe(false)         // ambiguous chars are never issued
    expect(isValidRoomCode('k7m2pq')).toBe(true)
  })
  it('extracts codes from pasted links', () => {
    expect(extractCode('https://pairplay.app/join/abcd2345?x=1')).toBe('ABCD2345')
    expect(extractCode('http://localhost:5173/room/K7M2PQ')).toBe('K7M2PQ')
    expect(extractCode('  abcd 2345 ')).toBe('ABCD2345')
  })
  it('builds links', () => {
    expect(inviteUrl('https://x.app', 'abcd2345')).toBe('https://x.app/join/ABCD2345')
    expect(prettyCode('ABCD2345')).toBe('ABCD 2345')
    expect(prettyCode('KUUBBE')).toBe('KUU BBE')
    expect(prettyCode('AB')).toBe('AB')
  })
})

describe('scoring summaries', () => {
  const players = [{ id: 'a', seat: 1, display_name: 'A' }, { id: 'b', seat: 2, display_name: 'B' }]
  it('computes compatibility from resolved rounds only', () => {
    expect(compatibility([])).toBeNull()
    const rounds = [
      { status: 'revealed', matched: true }, { status: 'revealed', matched: false },
      { status: 'revealed', matched: true }, { status: 'skipped', matched: null }, { status: 'revealed', matched: null },
    ]
    expect(compatibility(rounds)).toEqual({ percent: 67, matches: 2, total: 3 })
  })
  it('ranks with ties and detects the outcome', () => {
    let r = rankPlayers(players, [{ player_id: 'a', points: 10 }, { player_id: 'b', points: 30 }])
    expect(r.map((x) => [x.id, x.rank])).toEqual([['b', 1], ['a', 2]])
    expect(outcome(r).id).toBe('b')
    r = rankPlayers(players, [{ player_id: 'a', points: 20 }, { player_id: 'b', points: 20 }])
    expect(r.map((x) => x.rank)).toEqual([1, 1])
    expect(outcome(r)).toBe('tie')
    expect(outcome(rankPlayers(players, []))).toBe('none')
  })
  it('tallies option tags for the love language quiz', () => {
    const opts = [{ id: 'o1', tag: 'words' }, { id: 'o2', tag: 'time' }]
    const rounds = [
      { question: { options: opts }, answers: [{ player_id: 'a', option_id: 'o1' }, { player_id: 'b', option_id: 'o2' }] },
      { question: { options: opts }, answers: [{ player_id: 'a', option_id: 'o1' }] },
      { question: { options: opts }, answers: [{ player_id: 'a', option_id: 'o2' }] },
    ]
    const t = tallyTags(rounds, 'a')
    expect(t.counts).toEqual({ words: 2, time: 1 })
    expect(t.top).toEqual(['words'])
    expect(t.percentages.words).toBe(67)
    expect(tallyTags([], 'a').total).toBe(0)
  })
  it('puts the round subject first when passing the phone', () => {
    expect(answeringOrder({ subject_player_id: 'b' }, players).map((p) => p.id)).toEqual(['b', 'a'])
    expect(answeringOrder({ subject_player_id: null }, players).map((p) => p.id)).toEqual(['a', 'b'])
  })
})

describe('errors', () => {
  it('maps server codes and network failures to friendly text', () => {
    expect(friendlyError({ message: 'players_not_ready' })).toMatch(/Ready/)
    expect(friendlyError(new Error('Failed to fetch'))).toMatch(/connection/)
    expect(friendlyError({ message: 'Invalid login credentials' })).toMatch(/incorrect/)
    expect(friendlyError({ message: 'weird' }, 'fallback')).toBe('fallback')
    expect(friendlyError({ message: 'Unsupported provider: provider is not enabled' })).toMatch(/Google sign-in is not turned on/)
    expect(errorCode({ message: 'Error: time_up' })).toBe('time_up')
  })
})

describe('dates', () => {
  const today = dayjs('2025-03-10')
  it('finds the next occurrence of yearly and one-off events', () => {
    expect(nextOccurrence('2020-03-15', true, today).format('YYYY-MM-DD')).toBe('2025-03-15')
    expect(nextOccurrence('2020-03-05', true, today).format('YYYY-MM-DD')).toBe('2026-03-05')
    expect(nextOccurrence('2020-03-10', true, today).format('YYYY-MM-DD')).toBe('2025-03-10')
    expect(nextOccurrence('2020-03-05', false, today).format('YYYY-MM-DD')).toBe('2020-03-05')
    expect(daysUntil('2025-03-15', today)).toBe(5)
  })
})

describe('validation', () => {
  it('validates login and registration', () => {
    expect(loginSchema.safeParse({ email: 'nope', password: 'x' }).success).toBe(false)
    expect(loginSchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true)
    const base = { displayName: 'Sam', email: 'sam@x.io', password: 'hello123', confirm: 'hello123', agree: true }
    expect(registerSchema.safeParse(base).success).toBe(true)
    expect(registerSchema.safeParse({ ...base, password: 'short1', confirm: 'short1' }).success).toBe(false)
    expect(registerSchema.safeParse({ ...base, password: 'onlyletters', confirm: 'onlyletters' }).success).toBe(false)
    expect(registerSchema.safeParse({ ...base, confirm: 'different1' }).success).toBe(false)
    expect(registerSchema.safeParse({ ...base, agree: false }).success).toBe(false)
    expect(resetSchema.safeParse({ password: 'abcdefg1', confirm: 'abcdefg1' }).success).toBe(true)
  })
  it('validates events and images', () => {
    expect(eventSchema.safeParse({ title: 'x', event_date: '2025-01-01', kind: 'custom', reminder_days_before: '3' }).success).toBe(true)
    expect(eventSchema.safeParse({ title: '', event_date: '', kind: 'custom', reminder_days_before: 1 }).success).toBe(false)
    const opts = { maxBytes: MEMORY_MAX_BYTES, types: MEMORY_TYPES }
    expect(validateImage({ type: 'image/png', size: 1000 }, opts)).toBeNull()
    expect(validateImage({ type: 'application/pdf', size: 1000 }, opts)).toMatch(/image/)
    expect(validateImage({ type: 'image/png', size: MEMORY_MAX_BYTES + 1 }, opts)).toMatch(/smaller/)
    expect(validateImage(null, opts)).toBeTruthy()
  })
  it('cn joins truthy classes', () => {
    expect(cn('a', false, null, 'b', ['c', undefined])).toBe('a b c')
  })
})

describe('normalizeSupabaseUrl', () => {
  it('keeps only the origin so a pasted REST endpoint still works', () => {
    expect(normalizeSupabaseUrl('https://abc.supabase.co/rest/v1/')).toBe('https://abc.supabase.co')
    expect(normalizeSupabaseUrl('  https://abc.supabase.co  ')).toBe('https://abc.supabase.co')
    expect(normalizeSupabaseUrl('https://abc.supabase.co')).toBe('https://abc.supabase.co')
    expect(normalizeSupabaseUrl('not a url')).toBe('not a url')
  })
})

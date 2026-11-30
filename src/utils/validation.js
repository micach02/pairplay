import { z } from 'zod'

const email = z.string().trim().min(1, 'Email is required').email('Enter a valid email')
const password = z
  .string()
  .min(8, 'Use at least 8 characters')
  .regex(/[A-Za-z]/, 'Include at least one letter')
  .regex(/[0-9]/, 'Include at least one number')

export const loginSchema = z.object({ email, password: z.string().min(1, 'Password is required') })

export const registerSchema = z
  .object({
    displayName: z.string().trim().min(1, 'Tell us your name').max(60, 'Keep it under 60 characters'),
    email,
    password,
    confirm: z.string(),
    agree: z.literal(true, { message: 'Please accept the terms to continue' }),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: "Passwords don't match" })

export const forgotSchema = z.object({ email })

export const resetSchema = z
  .object({ password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: "Passwords don't match" })

const birthday = z
  .string()
  .optional()
  .refine((v) => !v || (/^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '1900-01-01'), 'Enter a valid date')
  .refine((v) => !v || v <= new Date().toISOString().slice(0, 10), "A birthday can't be in the future")

export const profileSchema = z.object({
  display_name: z.string().trim().min(1, 'Display name is required').max(60),
  preferred_name: z.string().trim().max(60).optional().or(z.literal('')),
  bio: z.string().trim().max(280, 'Max 280 characters').optional().or(z.literal('')),
  // the extras below need migration 12; the form leaves them out of the payload when the database lacks them
  birthday,
  love_language: z.enum(['words', 'time', 'gifts', 'acts', 'touch']).optional().or(z.literal('')),
  status_emoji: z.string().trim().max(16).optional().or(z.literal('')),
  status_text: z.string().trim().max(80, 'Max 80 characters').optional().or(z.literal('')),
  cover: z.enum(['sunset', 'ocean', 'forest', 'lavender', 'midnight', 'rose']).optional(),
  facts: z.record(z.string(), z.string().trim().max(80, 'Max 80 characters')).optional(),
})

export const coupleSchema = z.object({
  name: z.string().trim().min(1, 'Give your couple space a name').max(60),
  anniversary: z.string().optional().or(z.literal('')),
  motto: z.string().trim().max(120, 'Max 120 characters').optional().or(z.literal('')),
  cover: z.enum(['sunset', 'ocean', 'forest', 'lavender', 'midnight', 'rose']).optional(),
})

export const customQuestionSchema = z.object({
  prompt: z.string().trim().min(5, 'Write a full question (5+ characters)').max(500),
  answer: z.string().trim().max(500).optional().or(z.literal('')),
})

export const eventSchema = z.object({
  title: z.string().trim().min(1, 'Add a title').max(100),
  event_date: z.string().min(1, 'Pick a date'),
  kind: z.enum(['anniversary', 'birthday', 'special', 'custom']),
  repeats_yearly: z.boolean().optional(),
  reminder_days_before: z.coerce.number().int().min(0).max(60),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
})

export const challengeSchema = z.object({
  title: z.string().trim().min(3, 'Give it a title (3+ characters)').max(120),
  description: z.string().trim().max(500).optional().or(z.literal('')),
  kind: z.enum(['daily', 'weekly', 'anytime']),
  points: z.coerce.number().int().min(0).max(100),
})

export const memorySchema = z.object({
  caption: z.string().trim().max(500).optional().or(z.literal('')),
  memory_date: z.string().min(1, 'Pick a date'),
  album_id: z.string().optional().or(z.literal('')),
})

export const reportSchema = z.object({
  reason: z.string().trim().min(1, 'Choose a reason').max(80),
  details: z.string().trim().max(1000).optional().or(z.literal('')),
})

export const joinCodeSchema = z.object({ code: z.string().trim().min(6, 'Enter the code or link').max(200) })

/** Image uploads: client-side guard mirroring the bucket limits (the bucket enforces them too). */
export const MEMORY_MAX_BYTES = 8 * 1024 * 1024
export const MEMORY_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024
export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp']

export function validateImage(file, { maxBytes, types }) {
  if (!file) return 'Choose a file first.'
  if (!types.includes(file.type)) return 'Please choose a JPG, PNG, WebP or GIF image.'
  if (file.size > maxBytes) return `Images must be smaller than ${Math.round(maxBytes / 1024 / 1024)} MB.`
  return null
}

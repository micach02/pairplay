/** Static content for the profile pages. Server-side lists (love languages, covers, fact keys) mirror migration 12. */

export const LOVE_LANGUAGES = [
  {
    value: 'words',
    emoji: '💬',
    label: 'Words of affirmation',
    blurb: 'Feels most loved through kind, sincere words.',
    tips: ['Send a love note about something specific you admire in them.', "Tell them you're proud of them, out loud, today.", 'Leave a sweet message where they will find it.'],
  },
  {
    value: 'time',
    emoji: '⏳',
    label: 'Quality time',
    blurb: 'Feels most loved with your full, undivided attention.',
    tips: ['Put the phones away for one whole game or meal.', 'Plan a little date, even a simple one at home.', 'Ask a deep question and really listen to the answer.'],
  },
  {
    value: 'gifts',
    emoji: '🎁',
    label: 'Receiving gifts',
    blurb: 'Feels most loved through thoughtful little surprises.',
    tips: ["Bring home their favorite snack, just because.", 'Give something small that shows you remembered a detail.', 'Wrap up a pasalubong from your day.'],
  },
  {
    value: 'acts',
    emoji: '🛠️',
    label: 'Acts of service',
    blurb: 'Feels most loved when you make their day easier.',
    tips: ['Take one chore off their plate without being asked.', 'Make them coffee or a meal.', 'Handle the thing they have been dreading.'],
  },
  {
    value: 'touch',
    emoji: '🤗',
    label: 'Physical touch',
    blurb: 'Feels most loved through closeness and affection.',
    tips: ['A long hug, no rush, no phone.', 'Hold hands while you walk or watch something.', 'Give a shoulder rub after a long day.'],
  },
]
export const loveLanguage = (value) => LOVE_LANGUAGES.find((l) => l.value === value) ?? null

/** One-tap moods. The text is what the partner reads next to the emoji. */
export const MOODS = [
  { emoji: '😊', text: 'Happy' },
  { emoji: '🥰', text: 'Feeling loved' },
  { emoji: '🎉', text: 'Excited' },
  { emoji: '😴', text: 'Sleepy' },
  { emoji: '😤', text: 'Stressed' },
  { emoji: '🤒', text: 'Under the weather' },
  { emoji: '🍽️', text: 'Hungry' },
  { emoji: '💭', text: 'Thinking of you' },
]

/** A mood is shown for 24 hours, then quietly disappears. */
export const MOOD_TTL_HOURS = 24

/** Cover themes: plain CSS gradients so they never depend on which Tailwind classes are generated. */
export const COVERS = [
  { key: 'sunset', label: 'Sunset', css: 'linear-gradient(135deg, #8B5CF6 0%, #D946EF 55%, #F472B6 100%)' },
  { key: 'ocean', label: 'Ocean', css: 'linear-gradient(135deg, #0EA5E9 0%, #6366F1 60%, #8B5CF6 100%)' },
  { key: 'forest', label: 'Forest', css: 'linear-gradient(135deg, #059669 0%, #10B981 50%, #84CC16 100%)' },
  { key: 'lavender', label: 'Lavender', css: 'linear-gradient(135deg, #A78BFA 0%, #C4B5FD 55%, #F5D0FE 100%)' },
  { key: 'midnight', label: 'Midnight', css: 'linear-gradient(135deg, #1E1B4B 0%, #4338CA 55%, #8B5CF6 100%)' },
  { key: 'rose', label: 'Rose', css: 'linear-gradient(135deg, #F43F5E 0%, #F472B6 55%, #FDBA74 100%)' },
]
export const COVER_KEYS = COVERS.map((c) => c.key)
export const coverCss = (key) => (COVERS.find((c) => c.key === key) ?? COVERS[0]).css

/** "Get to know me" answers. Keys mirror the server-side allow-list. */
export const FACT_FIELDS = [
  { key: 'fav_food', emoji: '🍜', label: 'Favorite food', placeholder: 'Sinigang, lechon, mango float…' },
  { key: 'fav_song', emoji: '🎵', label: 'Favorite song', placeholder: 'The one you replay on repeat' },
  { key: 'fav_movie', emoji: '🎬', label: 'Favorite movie or show', placeholder: 'Something you can rewatch forever' },
  { key: 'fav_place', emoji: '📍', label: 'Favorite place', placeholder: 'Anywhere with a sea view' },
  { key: 'dream_date', emoji: '🌅', label: 'Dream date', placeholder: 'Sunset picnic, then street food' },
  { key: 'comfort', emoji: '🧸', label: 'Comfort thing', placeholder: 'Hot tea and a blanket' },
]
export const FACT_KEYS = FACT_FIELDS.map((f) => f.key)

/** Note ideas by mood. Tapping one fills the box so it can be changed before sending. */
export const NOTE_CATEGORIES = [
  {
    key: 'sweet',
    label: 'Sweet',
    emoji: '💜',
    notes: [
      'Thinking of you 💜',
      'You make my day better, every day.',
      'You are my favorite person.',
      'Thank you for being you.',
      'You + me = my favorite thing.',
      'Just a reminder: you’re amazing.',
    ],
  },
  {
    key: 'miss',
    label: 'Missing you',
    emoji: '🌙',
    notes: [
      'I miss your laugh.',
      'Can’t wait to see you.',
      'Counting down the days until we’re together 💞',
      'Wish you were here right now.',
      'Looking at our photos again. I miss you.',
      'Sleep well. I love you. 🌙',
    ],
  },
  {
    key: 'care',
    label: 'Caring',
    emoji: '🍚',
    notes: [
      'Did you eat already? Please don’t skip meals. 🍚',
      'Drink some water and take a short break for me.',
      'Text me when you get home safe.',
      'I’m proud of you. You’re doing better than you think.',
      'Rest if you need to. I’m here.',
      'Good luck today! You’ve got this 💪',
    ],
  },
  {
    key: 'playful',
    label: 'Playful',
    emoji: '😜',
    notes: [
      'You’re cute and I’m not even sorry about saying it.',
      'Come back soon, my snacks are lonely too.',
      'I dare you to smile right now 😏',
      'Rematch tonight? I will win this time.',
      'You owe me a hug. With interest.',
      'Good morning, gorgeous ☀️',
    ],
  },
]

/** Flat list of every idea (kept for anything that just needs "a note"). */
export const NOTE_TEMPLATES = NOTE_CATEGORIES.flatMap((c) => c.notes)

export const NOTE_REACTIONS = ['❤️', '😍', '🥹', '😂', '🔥', '👏']

/** A random idea, never the same twice in a row. */
export function surpriseNote(previous) {
  const pool = NOTE_TEMPLATES.filter((n) => n !== previous)
  return pool[Math.floor(Math.random() * pool.length)]
}

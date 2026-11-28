// Content for the Love Language Quiz results. This is a playful self-reflection
// activity inspired by popular love-language ideas, NOT a psychological assessment.
export const LOVE_LANGUAGES = {
  words: {
    key: 'words',
    name: 'Words of Affirmation',
    icon: '💬',
    color: '#8B5CF6',
    blurb: 'Kind, honest words land deeply: compliments, encouragement and "I love you".',
    starters: [
      'What is the nicest thing someone has said to you that you still remember?',
      'Which words would you love to hear from me more often?',
    ],
  },
  time: {
    key: 'time',
    name: 'Quality Time',
    icon: '⏳',
    color: '#F472B6',
    blurb: 'Undivided attention feels like love: shared moments, real presence, no distractions.',
    starters: [
      'What does a perfect hour together look like for you?',
      'When do you feel most "seen" by me?',
    ],
  },
  gifts: {
    key: 'gifts',
    name: 'Receiving Gifts',
    icon: '🎁',
    color: '#F59E0B',
    blurb: 'Thoughtful tokens say "I was thinking of you", it is the thought that counts.',
    starters: [
      'What is the most meaningful small gift you have ever received?',
      'What little thing could I surprise you with that would mean a lot?',
    ],
  },
  acts: {
    key: 'acts',
    name: 'Acts of Service',
    icon: '🛠️',
    color: '#22C55E',
    blurb: 'Helping hands speak louder than words: easing the load shows you care.',
    starters: [
      'What is one thing I could take off your plate this week?',
      'Which kind of help makes you feel most cared for?',
    ],
  },
  touch: {
    key: 'touch',
    name: 'Physical Touch',
    icon: '🤗',
    color: '#6D28D9',
    blurb: 'Closeness and warmth: hugs, hand-holding and cuddles. For long distance, think "virtual hugs" and plans to reunite.',
    starters: [
      'What kind of touch or closeness comforts you most?',
      'How can we feel physically close even when we are apart?',
    ],
  },
}

export const LOVE_LANGUAGE_KEYS = Object.keys(LOVE_LANGUAGES)

export const QUIZ_DISCLAIMER =
  'This quiz is a fun self-reflection activity inspired by the five love languages. It is not a psychological assessment or diagnosis.'

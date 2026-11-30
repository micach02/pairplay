/** Things to ask each other once the answers are revealed. One per day, the same for both partners. */
export const FOLLOW_UPS = [
  'What made you answer it that way?',
  'Did anything in their answer surprise you?',
  'Would your answer have been different a year ago?',
  'Is there a story behind your answer you have never told them?',
  'What is one thing in their answer you want to hear more about?',
  'How would you answer if you had to guess theirs first?',
  'Which of you answered more like the other expected?',
  'What would make this answer even truer for you next year?',
  'Is there something here you would like to do together this month?',
  'What does their answer tell you about them that you love?',
  'If you could change one part of your answer, what would it be?',
  'Who or what taught you to answer like that?',
]

const dayNumber = (dateString) => {
  const [y, m, d] = String(dateString).slice(0, 10).split('-').map(Number)
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000)
}

/** The same follow-up for both partners on a given day. */
export const followUpFor = (dateString) => FOLLOW_UPS[((dayNumber(dateString) % FOLLOW_UPS.length) + FOLLOW_UPS.length) % FOLLOW_UPS.length]

/** The note text we offer when you want to talk about today's question in a love note. */
export const noteAbout = (question, followUp) => `About today's question ("${question}"): ${followUp} `

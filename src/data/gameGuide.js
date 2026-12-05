/**
 * Plain-language guides for every game engine, plus a few game-specific tips. Shown in the waiting room,
 * in the in-game "How to play" sheet and on the game page. The rules described here mirror the server
 * (supabase/migrations/…_game_engine.sql): change them together.
 */
export const ENGINE_GUIDE = {
  match_choice: {
    goal: 'See how often the two of you choose the same thing.',
    phases: ['Pick', 'Reveal', 'Next'],
    steps: [
      { icon: '👆', title: 'Pick in secret', text: 'Each of you taps the option you like best, then locks it in.' },
      { icon: '👀', title: 'Reveal together', text: 'Both picks appear at the same moment, so nobody can copy.' },
      { icon: '💬', title: 'Talk, then move on', text: 'Say why you chose it. Then either of you moves to the next question.' },
    ],
    scoring: 'Same pick: you both score. Different picks score nothing, and often make the best conversations. Your match percentage shows at the end.',
  },
  trivia: {
    goal: 'Quick-fire questions and a friendly rivalry.',
    phases: ['Answer', 'Reveal', 'Next'],
    steps: [
      { icon: '⏱️', title: 'Beat the clock', text: 'Choose one of the four options before the timer runs out.' },
      { icon: '🔒', title: 'Lock it in', text: 'Once locked, your choice cannot change.' },
      { icon: '🏆', title: 'See who got it', text: 'The right option turns green and points land on the scoreboard.' },
    ],
    scoring: 'Every right pick scores the question’s points, and you can both score on the same question. The highest total wins bragging rights.',
  },
  guess_subject: {
    goal: 'How well do you really know each other?',
    phases: ['Answer & guess', 'Reveal', 'Judge'],
    steps: [
      { icon: '⭐', title: 'One of you is the star', text: 'Each question is about one of you. The star role swaps every question.' },
      { icon: '✍️', title: 'Truth and guess', text: 'The star answers about themselves. The partner guesses what the star said.' },
      { icon: '⚖️', title: 'The star judges', text: 'Both answers appear together. The star decides whether the guess was close enough.' },
    ],
    scoring: 'A guess the star accepts scores for the guesser. Questions with tap-to-choose options are checked automatically.',
  },
  compare_judge: {
    goal: 'How well do you remember your story together?',
    phases: ['Remember', 'Reveal', 'Decide'],
    steps: [
      { icon: '✍️', title: 'Write your memory', text: 'Each of you writes what you remember. No discussing yet!' },
      { icon: '👀', title: 'Reveal together', text: 'Read the two versions side by side.' },
      { icon: '⚖️', title: 'Decide together', text: 'Either of you taps whether your memories match.' },
    ],
    scoring: 'Matching memories score for both of you. Two different versions just mean a good story to tell each other.',
  },
  open_share: {
    goal: 'Slow down and really talk. There are no winners here.',
    phases: ['Write', 'Reveal', 'Talk'],
    steps: [
      { icon: '💭', title: 'Write honestly', text: 'A few lines is plenty. Only you can see it until the reveal.' },
      { icon: '👀', title: 'Reveal together', text: 'Both answers appear at the same moment.' },
      { icon: '💬', title: 'Talk it over', text: 'Read each other’s words and talk for as long as you like.' },
    ],
    scoring: 'No points and no timer. Skip anything you would rather not share.',
  },
  profile_quiz: {
    goal: 'Discover how each of you likes to be loved.',
    phases: ['Choose', 'Next', 'Results'],
    steps: [
      { icon: '🫶', title: 'Choose what is true for you', text: 'Answer for yourself, not what you think your partner wants to hear.' },
      { icon: '➡️', title: 'It moves on by itself', text: 'Once you have both chosen, the next question appears. Nothing is shown yet.' },
      { icon: '📊', title: 'Compare at the end', text: 'You see both results side by side, with conversation starters.' },
    ],
    scoring: 'Nothing is scored. This is playful self-reflection, not a psychological test.',
  },
  truth_dare: {
    goal: 'Take turns spilling secrets and doing sweet dares.',
    phases: ['Choose', 'Do it', 'Done'],
    steps: [
      { icon: '🎲', title: 'Choose on your turn', text: 'Take a Truth, a Dare, or let the game pick for you.' },
      { icon: '🎤', title: 'Do it for real', text: 'Answer out loud or do the action. Far apart? Use a video call or a voice message.' },
      { icon: '✅', title: 'Mark it', text: 'Tap Done when you finish, or Skip. Then the turn passes to your partner.' },
    ],
    scoring: 'Finishing a card earns its points. Skipping is always free and never questioned.',
  },
}

const LOCAL_TIPS = 'Some questions have a 💡 tip that explains a local word. You can hide the tips in Settings.'

/** Extra advice for particular games. */
export const GAME_TIPS = {
  'wyr-bisaya': [LOCAL_TIPS],
  'this-or-that-pinoy': [LOCAL_TIPS],
  'kilala-bisaya': [LOCAL_TIPS],
  'fiesta-truth-or-dare': [LOCAL_TIPS],
  'our-story-bisaya': ['Want questions about your own moments? Add them on the game page before you start.', LOCAL_TIPS],
  'memory-lane': ['Want questions about your own moments? Add them on the game page before you start.'],
  'couple-trivia': ['If the timer ends before you choose, that question just scores nothing for you.'],
  'pinoy-trivia': ['If the timer ends before you choose, that question just scores nothing for you.', LOCAL_TIPS],
  'init-wyr': ['“Init” means hot in Bisaya.'],
  'init-this-or-that': ['“Init” means hot in Bisaya.'],
  'init-truth-dare': ['“Init” means hot in Bisaya.'],
  'init-guess-me': ['“Init” means hot in Bisaya.'],
  'intimacy-desire-menu': ['Yes, Maybe and Not for me are all good answers. “Not for me” is complete on its own and is always respected.'],
  'intimacy-after-dark-talk': ['Rather talk than type? Write a few words, like “told you in person”, so the reveal can happen.'],
}

/** What everyone can do during any game. `together` = both players share one device. */
export function controlsFor(together) {
  return [
    { icon: '⏭️', title: 'Skip, no penalty', text: 'Either of you can skip the current question or card. No points change and nothing is revealed.' },
    { icon: '🚩', title: 'Report', text: 'Flag a question that feels wrong, so it can be reviewed.' },
    ...(together
      ? [{ icon: '🙈', title: 'Secret turns', text: 'On one phone, the screen hides between turns so your answers stay private.' }]
      : [{ icon: '💬', title: 'Chat and reactions', text: 'Type in the chat box while you play (at the bottom on a phone, beside the game on a computer). Tap 😊 for quick emoji reactions.' }]),
    { icon: '🚪', title: 'Leaving', text: together ? 'You can step away and come back. Ending the game closes it for good.' : 'Step out any time and rejoin with the same link. Only the host can end the game for both.' },
  ]
}

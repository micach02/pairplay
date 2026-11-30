/**
 * Date ideas for the couple space. `mode`: 'together' (same place) or 'ldr' (long distance, over a call).
 * `free` ideas cost nothing. With a Filipino flavor where it fits; nothing here needs a special place.
 */
export const DATE_IDEAS = [
  // together
  { id: 'streetfood', emoji: '🍢', mode: 'together', free: false, title: 'Street food crawl', blurb: 'Pick a street and try one thing from every stall: isaw, fishballs, turon, taho. Rate each one.' },
  { id: 'cook-ulam', emoji: '🍲', mode: 'together', free: false, title: 'Cook a Filipino classic together', blurb: 'Sinigang, adobo or kare-kare from scratch. One of you chops, the other tastes and complains.' },
  { id: 'sunset', emoji: '🌅', mode: 'together', free: true, title: 'Sunset walk', blurb: 'Find the best view in your town at golden hour. No phones except for one photo.' },
  { id: 'videoke', emoji: '🎤', mode: 'together', free: true, title: 'Videoke night at home', blurb: 'Each of you picks three songs for the other. Duet on at least one. Dramatic hand gestures required.' },
  { id: 'halo', emoji: '🍧', mode: 'together', free: false, title: 'Halo-halo taste test', blurb: 'Visit two places that sell halo-halo and crown a winner. Argue about the ube.' },
  { id: 'picnic', emoji: '🧺', mode: 'together', free: false, title: 'Picnic in the park', blurb: 'Bring baon, a mat and a deck of cards or a board game. Stay until the mosquitoes win.' },
  { id: 'ukay', emoji: '🛍️', mode: 'together', free: false, title: 'Ukay-ukay treasure hunt', blurb: 'Each of you has ₱200 to find the other the best outfit. Wear them out for a photo.' },
  { id: 'stargaze', emoji: '🌌', mode: 'together', free: true, title: 'Stargazing', blurb: 'Lie down somewhere dark with a blanket. Take turns naming the constellations you invent.' },
  { id: 'bake', emoji: '🧁', mode: 'together', free: false, title: 'Bake something together', blurb: 'Brownies, pandesal or a leche flan. Whoever messes up the most does the dishes.' },
  { id: 'boardgames', emoji: '🎲', mode: 'together', free: true, title: 'Game night, loser cooks', blurb: 'Pick three games. The one with the fewest wins makes breakfast tomorrow.' },
  { id: 'teleserye', emoji: '📺', mode: 'together', free: true, title: 'Teleserye marathon with live commentary', blurb: 'Pick a show, make popcorn, and narrate the plot twists out loud like tita on the sofa.' },
  { id: 'spa', emoji: '🧖', mode: 'together', free: true, title: 'Home spa night', blurb: 'Face masks, foot soak, shoulder massage swap. Dim the lights, play soft music.' },
  { id: 'jeep', emoji: '🚌', mode: 'together', free: false, title: 'Ride somewhere you have never been', blurb: 'Hop on a jeepney, bus or train line to the last stop. Explore, eat, come back.' },
  { id: 'coffee', emoji: '☕', mode: 'together', free: false, title: 'Coffee shop hopping', blurb: 'Try two new cafés. Order the same drink in each and compare notes.' },
  { id: 'photowalk', emoji: '📸', mode: 'together', free: true, title: 'Photo walk', blurb: 'Take turns being the photographer. Ten shots each, the best one becomes your lock screen.' },
  { id: 'beach', emoji: '🏖️', mode: 'together', free: false, title: 'Beach or river day', blurb: 'Swim, build something silly in the sand and stay for the sunset.' },
  { id: 'hike', emoji: '🥾', mode: 'together', free: true, title: 'Easy morning hike', blurb: 'Pick a short trail, bring water and fruit, and reward yourselves with a big breakfast.' },
  { id: 'letters', emoji: '💌', mode: 'together', free: true, title: 'Write each other a letter', blurb: 'Ten minutes, no peeking. Read them out loud, or save them to open on your next monthsary.' },
  { id: 'memories', emoji: '🖼️', mode: 'together', free: true, title: 'Memory lane night', blurb: 'Scroll through old photos together and tell the story behind your five favorites.' },
  { id: 'market', emoji: '🥭', mode: 'together', free: false, title: 'Palengke date', blurb: 'Shop for the ingredients of one dish at the market, then cook it. Bargaining is half the fun.' },

  // long distance
  { id: 'movie-sync', emoji: '🍿', mode: 'ldr', free: true, title: 'Movie night in sync', blurb: 'Start the same film at the same second on a video call. Pause together for snack breaks.' },
  { id: 'same-food', emoji: '🥡', mode: 'ldr', free: false, title: 'Order the same food', blurb: 'Both order the same meal and eat together on video. Compare whose arrived colder.' },
  { id: 'cook-call', emoji: '👩‍🍳', mode: 'ldr', free: false, title: 'Cook the same recipe on a call', blurb: 'Same recipe, two kitchens. Taste test each other\'s results on camera.' },
  { id: 'surprise', emoji: '🎁', mode: 'ldr', free: false, title: 'Send a surprise delivery', blurb: 'Their favorite snack or a bouquet, arriving mid-week. Ask a friend to film the reaction.' },
  { id: 'stars-call', emoji: '🔭', mode: 'ldr', free: true, title: 'Same sky tonight', blurb: 'Go outside at the same time, look at the moon, and tell each other what you wish for.' },
  { id: 'playlist', emoji: '🎧', mode: 'ldr', free: true, title: 'Build a playlist for each other', blurb: 'Ten songs each that remind you of the other. Listen to them together, one at a time.' },
  { id: 'museum', emoji: '🏛️', mode: 'ldr', free: true, title: 'Virtual museum tour', blurb: 'Many museums and landmarks have free online tours. Wander through one together on a call.' },
  { id: 'plan-visit', emoji: '✈️', mode: 'ldr', free: true, title: 'Plan your next visit', blurb: 'Pick a date, make a countdown and build the dream itinerary hour by hour.' },
  { id: 'game-night', emoji: '🎮', mode: 'ldr', free: true, title: 'PairPlay game night', blurb: 'Open a long-distance room and play a few rounds of Would You Rather or Trivia.' },
  { id: 'sleep-call', emoji: '🌙', mode: 'ldr', free: true, title: 'Fall asleep on a call', blurb: 'Bedtime stories, a slow chat about your day, then phones on pillows until one of you snores.' },
  { id: 'show-around', emoji: '🏠', mode: 'ldr', free: true, title: 'Give each other a home tour', blurb: 'Show your room, your favorite corner and the mug you always use. Introduce the pets.' },
  { id: 'q-and-a', emoji: '🗣️', mode: 'ldr', free: true, title: '36 questions to fall closer', blurb: 'Take turns asking the daily question or the deep-talk deck, and answer honestly.' },
]

export const IDEA_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'together', label: 'Together' },
  { key: 'ldr', label: 'Long distance' },
  { key: 'free', label: 'Free' },
]

export const ideasFor = (filter = 'all') =>
  filter === 'all' ? DATE_IDEAS : filter === 'free' ? DATE_IDEAS.filter((i) => i.free) : DATE_IDEAS.filter((i) => i.mode === filter)

/** A stable "idea of the day": the same for both partners on the same date. `shift` steps to the next idea. */
export function ideaOfTheDay(dateString, filter = 'all', shift = 0) {
  const list = ideasFor(filter)
  const [y, m, d] = dateString.split('-').map(Number)
  const dayNumber = Math.floor(Date.UTC(y, m - 1, d) / 86400000)
  return list[(((dayNumber + shift) % list.length) + list.length) % list.length]
}

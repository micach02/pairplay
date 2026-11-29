// Bisaya-flavored UI strings (Cebuano). English is the default and the fallback for any missing key.
// NOTE: these are friendly, everyday phrasings. A native Bisaya speaker should review them before launch.
export const STRINGS = {
  // navigation
  'nav.home': ['Home', 'Balay'],
  'nav.games': ['Games', 'Mga Dula'],
  'nav.daily': ['Daily Question', 'Pangutana Karon'],
  'nav.daily.short': ['Daily', 'Karon'],
  'nav.challenges': ['Challenges', 'Mga Hagit'],
  'nav.notes': ['Love Notes', 'Mga Sulat sa Gugma'],
  'nav.notes.short': ['Notes', 'Sulat'],
  'nav.memories': ['Our Memories', 'Atong Handumanan'],
  'nav.memories.short': ['Memories', 'Handumanan'],
  'nav.calendar': ['Calendar', 'Kalendaryo'],
  'nav.favorites': ['Favorites', 'Mga Paborito'],
  'nav.notifications': ['Notifications', 'Mga Pahibalo'],
  'nav.settings': ['Settings', 'Mga Setting'],
  'nav.more': ['More', 'Dugang'],
  'nav.play': ['Play', 'Dula'],

  // greetings
  'greet.morning': ['Good morning', 'Maayong buntag'],
  'greet.noon': ['Good afternoon', 'Maayong udto'],
  'greet.afternoon': ['Good afternoon', 'Maayong hapon'],
  'greet.evening': ['Good evening', 'Maayong gabii'],
  'greet.late': ['Still up', 'Puyat pa ka'],

  // dashboard
  'dash.play': ['Play together', 'Dula ta'],
  'dash.play.hint': ['Browse all games', 'Tan-awa ang tanang dula'],
  'dash.quick': ['Quick game', 'Dali nga dula'],
  'dash.quick.hint': ['Surprise me!', 'Sorpresa!'],
  'dash.daily': ['Daily question', 'Pangutana karon'],
  'dash.daily.hint': ['Answer & reveal', 'Tubaga ug i-reveal'],
  'dash.invite': ['Invite partner', 'Dapita ang palangga'],
  'dash.space': ['Our space', 'Atong balay'],
  'dash.space.hint': ['Manage your couple', 'Among duha'],

  // game room
  'room.lockIn': ['Lock in my answer', 'I-lock ang akong tubag'],
  'room.next': ['Next question', 'Sunod nga pangutana'],
  'room.results': ['See results', 'Tan-awa ang resulta'],
  'room.skip': ['Skip, no penalty', 'Laktawan, walay silot'],
  'room.match': ["It's a match!", 'Parehas mo!'],
  'room.different': ['Different picks', 'Lahi ang gipili'],
  'room.complete': ['Game complete!', 'Human na ang dula!'],
  'room.start': ['Start game', 'Sugdi ang dula'],
  'room.ready': ["I'm ready!", 'Andam na ko!'],
  'room.waiting': ['Waiting room', 'Paghulat'],
  'room.waitPartner': ['Waiting for your partner…', 'Naghulat sa imong palangga…'],
  'room.teamScore': ['Team score', 'Iskor sa duha'],
  'room.question': ['Question', 'Pangutana'],
  'room.of': ['of', 'sa'],
}

export const DEFAULT_LANG = 'en'
export const LANGS = [
  { value: 'en', label: 'English' },
  { value: 'ceb', label: 'Bisaya-flavored 🌴' },
]

export function translate(lang, key, fallback) {
  const entry = STRINGS[key]
  if (!entry) return fallback ?? key
  return (lang === 'ceb' ? entry[1] : entry[0]) ?? entry[0]
}

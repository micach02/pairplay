// Runs every e2e scenario group against ONE build and ONE browser.   npm run test:e2e
import { createKit } from './kit.mjs'
import roomScenarios from './scenarios/room.mjs'
import appScenarios from './scenarios/app.mjs'
import packScenarios from './scenarios/pack.mjs'
import occasionScenarios from './scenarios/occasions.mjs'
import memoryScenarios from './scenarios/memories.mjs'
import redesignScenarios from './scenarios/redesign.mjs'
import chatScenarios from './scenarios/chat.mjs'
import coupleSpaceScenarios from './scenarios/couplespace.mjs'
import notesScenarios from './scenarios/notes.mjs'
import dailyScenarios from './scenarios/daily.mjs'
import gameUiScenarios from './scenarios/gameui.mjs'

const kit = await createKit()
let failed = 1
try {
  console.log('\nRoom & multiplayer')
  await roomScenarios(kit)
  console.log('\nApp pages, pairing & daily activities')
  await appScenarios(kit)
  console.log('\nBisaya pack, 18+ gate & onboarding')
  await packScenarios(kit)
  console.log('\nLocked until paired, monthsaries & anniversaries')
  await occasionScenarios(kit)
  console.log('\nMemories on a phone & multi-photo upload')
  await memoryScenarios(kit)
  console.log('\nPage revamp: home, daily, calendar, notifications, settings, profile, couple')
  await redesignScenarios(kit)
  console.log('\nIn-game chat')
  await chatScenarios(kit)
  console.log('\nCouple space')
  await coupleSpaceScenarios(kit)
  console.log('\nLove notes')
  await notesScenarios(kit)
  console.log('\nDaily question')
  await dailyScenarios(kit)
  console.log('\nIn-game guidance')
  await gameUiScenarios(kit)
} catch (e) {
  kit.fail('harness', e)
} finally {
  failed = await kit.finish()
}
process.exit(failed ? 1 : 0)

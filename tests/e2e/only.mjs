// Run a single scenario file:  node tests/e2e/only.mjs chat [--skip-build]
import { createKit } from './kit.mjs'
const name = process.argv[2]
const mod = (await import(`./scenarios/${name}.mjs`)).default
const kit = await createKit({ skipBuild: process.argv.includes('--skip-build') })
let failed = 1
try { await mod(kit) } catch (e) { kit.fail('harness', e) } finally { failed = await kit.finish() }
process.exit(failed ? 1 : 0)

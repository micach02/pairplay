// GitHub Pages has no rewrite rules: any unknown path returns 404.html. Serving the app shell
// there lets deep links (/pairplay/room/ABC123, /pairplay/login …) boot the SPA router.
import fs from 'node:fs'
import path from 'node:path'
const dist = path.resolve(import.meta.dirname, '../dist')
fs.copyFileSync(path.join(dist, 'index.html'), path.join(dist, '404.html'))
fs.writeFileSync(path.join(dist, '.nojekyll'), '')
console.log('SPA fallback written: dist/404.html')

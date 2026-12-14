/**
 * Generates favicon and PWA icons from the shared logo geometry.
 * Run: npm run icons   (outputs are committed to public/icons)
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'
import { FULL_LOGO, SMALL_LOGO, logoSvg } from '../src/components/brand/logoGeometry.ts'

const OUT = new URL('../public/icons/', import.meta.url)
mkdirSync(OUT, { recursive: true })

const ABYSS = '#07111F'

function png(svg: string, width: number, file: string) {
  const data = new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng()
  writeFileSync(new URL(file, OUT), data)
  console.log(`wrote ${file} (${width}px)`)
}

// Favicon: simplified mark, transparent background, scales cleanly.
const favicon = logoSvg({ size: 64, padding: 0.04, options: SMALL_LOGO })
writeFileSync(new URL('favicon.svg', OUT), favicon)
console.log('wrote public/icons/favicon.svg')
png(logoSvg({ size: 64, padding: 0.04, options: SMALL_LOGO, background: ABYSS }), 32, 'favicon-32.png')

// App icons: full mark on solid Abyss Navy.
png(logoSvg({ size: 512, padding: 0.12, options: FULL_LOGO, background: ABYSS }), 192, 'icon-192.png')
png(logoSvg({ size: 512, padding: 0.12, options: FULL_LOGO, background: ABYSS }), 512, 'icon-512.png')
// Maskable: keep the mark inside the 80% safe zone.
png(logoSvg({ size: 512, padding: 0.22, options: FULL_LOGO, background: ABYSS }), 512, 'icon-maskable-512.png')
// iOS home screen (iOS applies its own corner mask; no transparency allowed).
png(logoSvg({ size: 512, padding: 0.16, options: FULL_LOGO, background: ABYSS }), 180, 'apple-touch-icon.png')

// Android app. The launcher cuts its own shape out of the middle of the
// foreground, so the mark stays inside the safe zone. Background colour:
// values/ic_launcher_background.xml.
const RES = '../../android/app/src/main/res/'
const transparent = logoSvg({ size: 512, padding: 0.27, options: FULL_LOGO })
const square = logoSvg({ size: 512, padding: 0.12, options: FULL_LOGO, background: ABYSS })
const round = logoSvg({ size: 512, padding: 0.17, options: FULL_LOGO, background: ABYSS })
  .replace('<rect width="512" height="512"', '<circle cx="256" cy="256" r="256"')
for (const [density, scale] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  png(transparent, 108 * scale, `${RES}mipmap-${density}/ic_launcher_foreground.png`)
  png(square, 48 * scale, `${RES}mipmap-${density}/ic_launcher.png`)
  png(round, 48 * scale, `${RES}mipmap-${density}/ic_launcher_round.png`)
}

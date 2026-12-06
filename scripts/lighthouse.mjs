import { mkdir, writeFile } from 'node:fs/promises'
import { arch, platform, release } from 'node:os'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
import lighthouse, { desktopConfig } from 'lighthouse'
import { preview } from 'vite'

const directory = 'lighthouse-reports'
const categories = ['performance', 'accessibility', 'best-practices', 'seo']
const metrics = ['largest-contentful-paint', 'cumulative-layout-shift', 'total-blocking-time']
const median = (values) => values.toSorted((a, b) => a - b)[1]

await mkdir(directory, { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4176, strictPort: true } })
const summary = {
  environment: { platform: platform(), release: release(), arch: arch(), node: process.version },
  results: [],
}

try {
  for (const [page, path] of Object.entries({ inicio: '/', detalhe: '/nft/jade' })) {
    for (const profile of ['mobile', 'desktop']) {
      const reports = []
      for (const repetition of [1, 2, 3]) {
        const filename = join(directory, `${page}-${profile}-${repetition}`)
        console.log(`Lighthouse · ${page} · ${profile} · ${repetition}/3`)
        const port = 9229
        const browser = await chromium.launch({
          channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome',
          args: [`--remote-debugging-port=${port}`],
        })
        try {
          const result = await lighthouse(new URL(path, 'http://127.0.0.1:4176').href, {
            port, logLevel: 'error', output: ['html', 'json'], onlyCategories: categories,
          }, profile === 'desktop' ? desktopConfig : undefined)
          if (!result) throw new Error('Lighthouse não retornou um relatório.')
          const { lhr, report: [html, json] } = result
          if (lhr.runtimeError) throw new Error(lhr.runtimeError.message)
          await Promise.all([writeFile(filename + '.report.html', html), writeFile(filename + '.report.json', json)])
          reports.push(lhr)
        } finally {
          await browser.close()
        }
      }
      summary.results.push({
        page,
        profile,
        version: reports[0].lighthouseVersion,
        browser: reports[0].environment.hostUserAgent,
        settings: reports[0].configSettings,
        scores: Object.fromEntries(categories.map((key) => [
          key, Math.round(median(reports.map((report) => report.categories[key].score)) * 100),
        ])),
        metrics: Object.fromEntries(metrics.map((key) => [
          key, median(reports.map((report) => report.audits[key].numericValue)),
        ])),
      })
    }
  }
  await writeFile(join(directory, 'summary.json'), JSON.stringify(summary, null, 2) + '\n')
  console.table(summary.results.map(({ page, profile, scores, metrics }) => ({ page, profile, ...scores, ...metrics })))
} finally {
  await server.close()
}

import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import type { FullConfig } from '@playwright/test'
import { build, preview } from 'vite'

const tsc = fileURLToPath(new URL('../node_modules/typescript/bin/tsc', import.meta.url))

export default async function setupPreview(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL
  if (!baseURL) throw new Error('Configure a URL base do preview no Playwright.')
  const { hostname, port } = new URL(baseURL)

  execFileSync(process.execPath, [tsc, '--noEmit'], { stdio: 'inherit' })
  await build()
  const server = await preview({ preview: { host: hostname, port: Number(port), strictPort: true } })

  return () => server.close()
}

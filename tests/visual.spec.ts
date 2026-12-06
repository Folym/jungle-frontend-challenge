import { expect, test } from '@playwright/test'
import { addNft, chooseWallet, registerWallet } from './checkout-helpers'

test.use({ channel: process.platform === 'win32' ? 'msedge' : undefined })
test.skip(process.platform !== 'win32', 'As referências visuais foram geradas com Edge no Windows.')

test('compara início, detalhe, carrinho e pagamento com as referências visuais', async ({ page }, testInfo) => {
  await page.setViewportSize(testInfo.project.name === 'mobile'
    ? { width: 390, height: 844 }
    : { width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.setFixedTime(new Date('2026-01-15T12:00:00Z'))
  const snapshot = { animations: 'disabled', fullPage: true, maxDiffPixelRatio: 0.001 } as const

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Emerald Ape #042' })).toBeVisible()
  await expect(page).toHaveScreenshot('inicio.png', snapshot)

  await page.goto('/nft/jade')
  await expect(page.getByRole('button', { name: 'Adicionar ao carrinho' })).toBeEnabled()
  await expect(page).toHaveScreenshot('detalhe.png', snapshot)

  await registerWallet(page)
  await addNft(page)
  await page.goto('/carrinho')
  await expect(page.getByText('1.202 ETH')).toBeVisible()
  await expect(page).toHaveScreenshot('carrinho.png', snapshot)

  await chooseWallet(page)
  await expect(page.getByRole('button', { name: 'Conectar carteira', exact: true })).toBeEnabled()
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    window.scrollTo(0, 0)
  })
  await expect(page).toHaveScreenshot('pagamento.png', snapshot)
})

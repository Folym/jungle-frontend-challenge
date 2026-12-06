import { expect, test } from '@playwright/test'
import { addNft, chooseWallet, registerWallet, review } from './checkout-helpers'

test('permite pular a navegação pelo teclado e mostra o foco', async ({ page }) => {
  await page.goto('/')
  const skip = page.getByRole('link', { name: 'Pular para o conteúdo' })
  await expect(skip).toBeAttached()
  await page.keyboard.press('Tab')
  await expect(skip).toBeFocused()
  await expect(skip).toHaveCSS('outline-style', 'solid')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
})

test('associa erros aos campos e contém o foco no diálogo de revisão', async ({ page }) => {
  await registerWallet(page)
  await addNft(page)
  await chooseWallet(page)
  await page.getByRole('button', { name: 'Conectar carteira', exact: true }).click()
  const trigger = page.getByRole('button', { name: 'Revisar pedido' })
  await expect(trigger).toBeEnabled()
  const email = page.getByRole('textbox', { name: 'E-mail', exact: true })
  await email.fill('inválido')
  await trigger.click()
  await expect(email).toBeFocused()
  await expect(email).toHaveAttribute('aria-invalid', 'true')
  await expect(email).toHaveAccessibleDescription('Informe um e-mail válido.')
  await email.fill('colecionador@example.com')
  await expect(email).toHaveAttribute('aria-invalid', 'false')
  await trigger.focus()
  await page.keyboard.press('Enter')

  const dialog = page.getByRole('dialog', { name: 'Revise seu pedido' })
  await expect(dialog).toBeVisible()
  for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab']) {
    await page.keyboard.press(key)
    expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
})

test('skeletons preservam proporções e respeitam movimento reduzido', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?rede=slow')
  const catalog = page.getByRole('status').filter({ hasText: 'Carregando NFTs' })
  await expect(catalog.locator('[data-slot="skeleton"]')).toHaveCount(18)
  const artwork = catalog.locator('.artwork').first()
  await expect(artwork).toHaveCSS('aspect-ratio', '1 / 1')
  expect(await artwork.evaluate((node) => getComputedStyle(node, '::after').animationName)).toBe('none')
  await expect(page.getByRole('heading', { name: 'Emerald Ape #042' })).toBeVisible()

  await page.goto('/nft/jade')
  const detail = page.getByRole('status').filter({ hasText: 'Carregando NFT' })
  await expect(detail.locator('.artwork')).toHaveCSS('aspect-ratio', '1 / 1')
  await expect(page.getByRole('heading', { name: 'Emerald Ape #042' })).toBeVisible()

  await page.goto('/carrinho')
  const summary = page.getByTestId('cart-summary-loading')
  await expect(summary).toBeVisible()
  await expect(summary.locator('[data-slot="skeleton"]')).toHaveCount(4)
  await expect(page.getByText('Seu carrinho está vazio.')).toBeVisible()
})

test('catálogo, detalhe, carrinho e revisão cabem em 320, 390, 414, 768 e 1440 px', async ({ page }, testInfo) => {
  async function verifyWidths(name: string) {
    for (const width of [320, 390, 414, 768, 1440]) {
      await page.setViewportSize({ width, height: 880 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth), name + ' ' + width).toBeLessThanOrEqual(width)
      if (width === 414 && testInfo.project.name === 'mobile' && name === 'revisão') {
        await page.screenshot({ path: testInfo.outputPath('revisao-mobile.png'), animations: 'disabled' })
      }
      if (width === 1440 && testInfo.project.name === 'desktop' && name === 'catálogo') {
        await page.screenshot({ path: testInfo.outputPath('catalogo-desktop.png'), animations: 'disabled' })
      }
    }
  }

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Todos os NFTs' })).toBeVisible()
  await verifyWidths('catálogo')
  await registerWallet(page)
  await addNft(page)
  await verifyWidths('detalhe')
  await page.getByRole('link', { name: 'Ver carrinho' }).click()
  await expect(page.getByRole('heading', { name: 'Carrinho de NFTs' })).toBeVisible()
  await verifyWidths('carrinho')
  await chooseWallet(page)
  await verifyWidths('pagamento')
  await review(page)
  await verifyWidths('revisão')
})

test('mantém os controles do checkout acessíveis no equivalente a zoom de 400%', async ({ page }) => {
  // Uma janela de 1280 × 1024 a 400% dispõe de 320 × 256 pixels CSS.
  await page.setViewportSize({ width: 320, height: 256 })
  await registerWallet(page)
  await addNft(page)
  await chooseWallet(page)

  const form = page.getByRole('main')
  await expect(form.getByLabel('Nome de exibição')).toHaveValue('Pessoa colecionadora')
  await expect(form.getByRole('radio', { name: /Minha carteira/ })).toBeChecked()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)

  await review(page)
  const dialog = page.getByRole('dialog', { name: 'Revise seu pedido' })
  const confirm = dialog.getByRole('button', { name: 'Confirmar compra' })
  await expect(confirm).toBeEnabled()
  await confirm.scrollIntoViewIfNeeded()
  await expect(confirm).toBeInViewport()
  await expect(dialog).toContainText('1.202 ETH')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})

test('miniaturas alternam entre a obra completa e o detalhe ampliado', async ({ page }) => {
  await page.goto('/nft/jade')
  const full = page.getByRole('button', { name: 'Obra completa' })
  const crop = page.getByRole('button', { name: 'Detalhe ampliado' })
  await expect(full).toHaveAttribute('aria-pressed', 'true')
  await crop.focus()
  await page.keyboard.press('Enter')
  await expect(crop).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('img', { name: 'Detalhe ampliado de Emerald Ape #042' })).toBeVisible()
  await full.click()
  await expect(full).toHaveAttribute('aria-pressed', 'true')
})

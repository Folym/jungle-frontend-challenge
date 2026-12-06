import { expect, test } from '@playwright/test'

test('trata acesso direto e recarregamento de um NFT inexistente', async ({ page }) => {
  await page.goto('/nft/inexistente')
  const missing = page.getByRole('heading', { name: 'NFT não encontrado' })
  await expect(missing).toBeVisible()
  await expect(page.getByRole('button', { name: 'Adicionar ao carrinho' })).toHaveCount(0)
  await page.reload()
  await expect(missing).toBeVisible()
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'KURIO' }).click()
  await expect(page.getByRole('heading', { name: 'Todos os NFTs' })).toBeVisible()
})

test('busca o catálogo e restaura o termo após recarregar', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Emerald Ape #042' })).toBeVisible()

  await page.getByRole('searchbox', { name: 'Buscar NFTs' }).fill('Sage')
  await expect(page).toHaveURL(/search=Sage/)
  await expect(page.getByRole('heading', { name: 'Sage Nomad #009' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Emerald Ape #042' })).toHaveCount(0)

  await page.reload()
  await expect(page.getByRole('searchbox', { name: 'Buscar NFTs' })).toHaveValue('Sage')
  await expect(page.getByRole('heading', { name: 'Sage Nomad #009' })).toBeVisible()

  await page.getByRole('searchbox', { name: 'Buscar NFTs' }).fill('inexistente')
  await expect(page.getByText('Nenhum NFT encontrado.')).toBeVisible()
})

test('preserva uma busca numérica em links diretos e ao recarregar', async ({ page }) => {
  await page.goto('/?search=552')
  const search = page.getByRole('searchbox', { name: 'Buscar NFTs' })
  await expect(search).toHaveValue('552')
  await expect(page.getByRole('heading', { name: 'Neon Vessel #552' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Emerald Ape #042' })).toHaveCount(0)

  await search.fill('207')
  await expect(page.getByRole('heading', { name: 'Golden Beat #207' })).toBeVisible()
  await page.reload()
  await expect(search).toHaveValue('207')
  await expect(page.getByRole('heading', { name: 'Golden Beat #207' })).toBeVisible()
})

test('combina filtros, ordena e restaura a paginação pelo histórico', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Próxima' }).click()
  await expect(page).toHaveURL(/page=2/)
  await expect(page.getByRole('heading', { name: 'Golden Signal #160' })).toBeVisible()
  await page.getByRole('combobox', { name: 'Coleção', exact: true }).selectOption('Colecionáveis')
  await expect(page).not.toHaveURL(/page=2/)
  await page.getByLabel('Somente disponíveis').check()
  await page.getByRole('combobox', { name: 'Ordenar por' }).selectOption('price-asc')
  await expect(page.locator('.nft-grid h3')).toHaveText(['Cosmic Bloom #118', 'Sage Nomad #009'])
  await page.reload()
  await expect(page.getByLabel('Somente disponíveis')).toBeChecked()
  await expect(page.getByRole('combobox', { name: 'Ordenar por' })).toHaveValue('price-asc')
  await page.goBack()
  await page.goBack()
  await page.goBack()
  await expect(page).toHaveURL(/page=2/)
  await expect(page.getByRole('heading', { name: 'Golden Signal #160' })).toBeVisible()
})

test('recomenda itens somente da coleção do NFT aberto e oculta a seção quando não há outros', async ({ page }) => {
  await page.goto('/nft/lua')
  const related = page.locator('.related-items')
  await expect(related.getByRole('heading', { name: 'Mais desta coleção' })).toBeVisible()
  await expect(related.getByRole('link')).toHaveCount(2)
  await expect(related.getByRole('link', { name: /Cosmic Bloom #118/ })).toBeVisible()
  await expect(related.getByRole('link', { name: /Violet Nomad #314/ })).toBeVisible()

  const singleton = page.waitForResponse((response) =>
    new URL(response.url()).pathname === '/api/nfts' &&
    new URL(response.url()).searchParams.get('collection') === 'Arte digital')
  await page.goto('/nft/jade')
  expect((await singleton).ok()).toBe(true)
  await expect(page.getByRole('heading', { name: 'Emerald Ape #042' })).toBeVisible()
  await expect(related).toHaveCount(0)
})

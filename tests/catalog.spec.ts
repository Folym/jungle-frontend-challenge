import { expect, test } from '@playwright/test'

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

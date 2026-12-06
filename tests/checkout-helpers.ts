import { expect, type Page } from '@playwright/test'

export async function addNft(page: Page, id = 'jade') {
  await page.goto(`/nft/${id}`)
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'NFT adicionado.' })).toBeVisible()
}

export async function registerWallet(page: Page) {
  await page.goto('/carteiras')
  await page.getByRole('button', { name: 'Continuar com Google' }).click()
  const primary = page.getByRole('form', { name: 'Carteira principal' })
  await primary.getByLabel('Apelido da carteira').fill('Minha carteira')
  await primary.getByRole('combobox', { name: 'Rede' }).selectOption('Ethereum')
  await primary.getByLabel('Endereço da carteira').fill('0x1111111111111111111111111111111111111111')
  await primary.getByRole('button', { name: 'Salvar carteira' }).click()
  await expect(primary.getByRole('status')).toHaveText('Carteira atualizada.')
}

export async function chooseWallet(page: Page) {
  await page.goto('/pagamento')
  await page.getByLabel('Nome de exibição').fill('Pessoa colecionadora')
  await page.getByLabel('E-mail', { exact: true }).fill('colecionador@example.com')
  await page.getByRole('combobox', { name: 'Rede', exact: true }).selectOption('Ethereum')
  await page.getByRole('radio', { name: 'Minha carteira' }).check()
}

export async function review(page: Page) {
  await page.getByRole('button', { name: 'Conectar carteira', exact: true }).click()
  await expect(page.getByText('Carteira conectada.')).toBeVisible()
  await page.getByRole('button', { name: 'Revisar pedido' }).click()
  await expect(page.getByRole('heading', { name: 'Revise seu pedido' })).toBeVisible()
}

export async function scenario(page: Page, mode: string) {
  await page.evaluate((value) => sessionStorage.setItem('kurio-checkout-scenario', value), mode)
}

import { expect, test } from '@playwright/test'

test('pede login antes de adicionar ao carrinho e aceita uma conta cadastrada', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: /Emerald Ape #042/ }).click()
  await expect(page.getByRole('heading', { name: 'Emerald Ape #042' })).toBeVisible()
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
  await expect(page).toHaveURL(/\/login\?/)
  await page.getByRole('link', { name: 'Crie uma conta', exact: true }).click()
  await page.getByLabel('Nome de usuário').fill('Colecionador')
  await page.getByLabel('E-mail').fill('colecionador@example.com')
  await page.getByLabel('Senha', { exact: true }).fill('kurio-local-123')
  await page.getByLabel('Confirmar senha').fill('kurio-local-123')
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Confirme seu e-mail' })).toBeVisible()
  await page.getByRole('link', { name: 'Voltar ao login' }).click()
  await page.getByLabel('E-mail').fill('colecionador@example.com')
  await page.getByLabel('Senha', { exact: true }).fill('kurio-local-123')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Confirme seu e-mail' })).toBeVisible()
  await page.getByRole('button', { name: 'Abrir caixa de entrada simulada' }).click()
  await page.getByRole('button', { name: 'Reenviar código' }).click()
  await expect(page.getByText('Novo código disponível na caixa de entrada.')).toBeVisible()
  const code = (await page.getByTestId('email-code').innerText()).trim()
  const verification = page.getByRole('textbox', { name: 'Código de confirmação' })
  await verification.fill(code === '000000' ? '000001' : '000000')
  await page.getByRole('button', { name: 'Confirmar e-mail' }).click()
  await expect(page.getByRole('alert')).toHaveText('Código incorreto.')
  await verification.fill(code)
  await page.getByRole('button', { name: 'Confirmar e-mail' }).click()
  await expect(page.getByText('E-mail confirmado. Entre com seu e-mail e senha.')).toBeVisible()
  await page.reload()
  await page.getByLabel('E-mail').fill('colecionador@example.com')
  await page.getByLabel('Senha', { exact: true }).fill('senha-incorreta')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('E-mail ou senha incorretos.')
  await page.getByLabel('Senha', { exact: true }).fill('kurio-local-123')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL(/\/nft\/jade$/)
  await page.getByRole('spinbutton', { name: 'Quantidade' }).fill('2')
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
  await page.getByRole('link', { name: 'Ver carrinho' }).click()
  await page.reload()
  await expect(page.getByText('2.38 ETH')).toBeVisible()
  await page.getByRole('link', { name: 'Ir para pagamento' }).click()
  await expect(page.getByRole('heading', { name: 'Pagamento' })).toBeVisible()
  const checkoutUsername = page.getByLabel('Nome de usuário')
  await expect(checkoutUsername).toHaveValue('Colecionador')
  await expect(checkoutUsername).not.toBeEditable()
  await page.getByRole('button', { name: 'Sair', exact: true }).click()
  await page.goto('/pagamento')
  await expect(page).toHaveURL(/\/login\?/)
})

for (const provider of ['Google', 'Facebook']) {
  test(`retoma o pagamento depois de entrar com ${provider} simulado`, async ({ page }) => {
    await page.goto('/pagamento')
    await expect(page).toHaveURL(/\/login\?/)
    await page.getByRole('button', { name: `Continuar com ${provider}` }).click()
    await expect(page.getByRole('heading', { name: 'Pagamento' })).toBeVisible()
    await expect(page.getByLabel('Nome de usuário')).toHaveValue(`Colecionador ${provider}`)
  })
}

test('abre diretamente as telas de conta e confirmação', async ({ page }) => {
  const routes = [
    ['/login', 'Entrar'],
    ['/cadastro', 'Criar conta'],
    ['/perfil', 'Perfil do colecionador'],
    ['/carteiras', 'Carteiras'],
    ['/confirmacao', 'Confirmação de pedido'],
  ] as const

  for (const [path, title] of routes) {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible()
  }
})

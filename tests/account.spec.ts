import { pbkdf2Sync } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

async function socialLogin(page: Page, provider: 'Google' | 'Facebook') {
  await page.getByRole('button', { name: `Continuar com ${provider}` }).click()
}

async function makeAvatar(page: Page, type = 'image/png') {
  return page.evaluate((mimeType) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 8
    const context = canvas.getContext('2d')!
    context.fillStyle = '#bd774e'
    context.fillRect(0, 0, 8, 8)
    return canvas.toDataURL(mimeType)
  }, type)
}

test('logout em outra aba mantém o redirecionamento com barra final na rota privada', async ({ page, context }) => {
  await page.goto('/pagamento/')
  await socialLogin(page, 'Google')
  await expect(page.getByRole('button', { name: 'Sair', exact: true })).toBeVisible()
  await page.goto('/pagamento/')
  await expect(page.getByRole('heading', { name: 'Perfil do colecionador' })).toBeVisible()

  const other = await context.newPage()
  await other.goto('/')
  await other.getByRole('button', { name: 'Sair', exact: true }).click()
  await expect(page).toHaveURL(/\/login\?/)
  expect(new URL(page.url()).searchParams.get('next')).toBe('/pagamento')
})

test('API de cadastro retorna erro de validação para JSON malformado', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Emerald Ape #042' })).toBeVisible()
  const response = await page.evaluate(async () => {
    const result = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{',
    })
    return { status: result.status, body: await result.json() }
  })
  expect(response.status).toBe(400)
  expect(response.body.message).toContain('Informe um nome')
})

test('retoma pagamento com carrinho e rascunho após expiração', async ({ page }) => {
  const start = new Date('2026-06-01T12:00:00Z')
  await page.clock.install({ time: start })
  await page.goto('/nft/jade')
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
  await page.getByRole('link', { name: 'Ver carrinho' }).click()
  await page.getByRole('link', { name: 'Ir para pagamento' }).click()
  await socialLogin(page, 'Google')
  await expect(page.getByText('1.19 ETH', { exact: true })).toBeVisible()
  const name = page.getByLabel('Nome de exibição', { exact: true })
  const notes = page.getByRole('textbox', { name: 'Observação do colecionador (opcional)', exact: true })
  const network = page.getByRole('combobox', { name: 'Rede', exact: true })
  await name.fill('Colecionadora de teste')
  await notes.fill('Observação de teste')
  await network.selectOption('Polygon')

  await page.clock.setSystemTime(new Date(start.getTime() + 61 * 60 * 1000))
  const expired = page.waitForResponse((response) =>
    response.url().endsWith('/api/auth/session') && response.status() === 401)
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expired
  await expect(page.getByText('Sua sessão expirou. Entre novamente para continuar.')).toBeVisible()
  await expect(page.getByText('Você saiu em outra aba.', { exact: false })).toHaveCount(0)
  expect(new URL(page.url()).searchParams.get('next')).toBe('/pagamento')
  await socialLogin(page, 'Facebook')
  await expect(name).toHaveValue('')
  await expect(notes).toHaveValue('')
  await page.goto('/login?next=%2Fpagamento')
  await socialLogin(page, 'Google')
  await expect(page.getByText('1.19 ETH', { exact: true })).toBeVisible()
  await expect(name).toHaveValue('Colecionadora de teste')
  await expect(notes).toHaveValue('Observação de teste')
  await expect(network).toHaveValue('Polygon')
  await page.reload()
  await expect(notes).toHaveValue('Observação de teste')

  await page.getByRole('button', { name: 'Sair', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Sair', exact: true })).toHaveCount(0)
  await page.goto('/pagamento')
  await socialLogin(page, 'Google')
  await expect(name).toHaveValue('')
  await expect(notes).toHaveValue('')
})

test('salva perfil e avatar, mantém favoritos privados e permite removê-los', async ({ page }) => {
  await page.goto('/nft/jade')
  await page.getByRole('link', { name: 'Entre para favoritar' }).click()
  await socialLogin(page, 'Google')
  await page.getByRole('button', { name: 'Adicionar aos favoritos' }).click()
  await expect(page.getByRole('button', { name: 'Remover dos favoritos' })).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Remover dos favoritos' })).toBeEnabled()
  await page.goto('/perfil')
  await page.getByLabel('Nome de exibição').fill('Minha coleção')
  await page.getByLabel('Nome ENS').fill('invalido')
  await page.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(page.getByRole('alert')).toContainText('ENS')
  await page.getByLabel('Nome ENS').fill('colecionador.eth')
  await page.getByLabel('Avatar', { exact: true }).setInputFiles({
    name: 'avatar.png',
    mimeType: 'image/png',
    buffer: Buffer.from((await makeAvatar(page)).split(',')[1], 'base64'),
  })
  await expect(page.getByRole('img', { name: 'Avatar do colecionador' })).toBeVisible()
  await page.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(page.getByText('Perfil atualizado.')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Nome de exibição')).toHaveValue('Minha coleção')
  await expect(page.getByRole('img', { name: 'Avatar do colecionador' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Emerald Ape #042' })).toBeVisible()
  await page.getByRole('button', { name: 'Sair', exact: true }).click()
  await page.goto('/perfil')
  await socialLogin(page, 'Facebook')
  await expect(page.getByLabel('Nome de exibição')).toHaveValue('Colecionador Facebook')
  await expect(page.getByText('Você ainda não tem favoritos.')).toBeVisible()
  await page.getByRole('button', { name: 'Sair', exact: true }).click()
  await page.goto('/perfil')
  await socialLogin(page, 'Google')
  await page.getByRole('link', { name: 'Emerald Ape #042' }).click()
  await page.getByRole('button', { name: 'Remover dos favoritos' }).click()
  await expect(page.getByText('Favorito removido.')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Adicionar aos favoritos' })).toBeEnabled()
})

test('cadastra, valida e edita as duas carteiras', async ({ page }) => {
  await page.goto('/carteiras')
  await socialLogin(page, 'Google')
  const primary = page.getByRole('form', { name: 'Carteira principal' })
  const secondary = page.getByRole('form', { name: 'Carteira secundária' })
  const address = '0x1111111111111111111111111111111111111111'
  await primary.getByLabel('Apelido da carteira').fill('Minha carteira')
  await primary.getByRole('combobox', { name: 'Rede' }).selectOption('Ethereum')
  await primary.getByLabel('Endereço da carteira').fill('inválido')
  await primary.getByRole('button', { name: 'Salvar carteira' }).click()
  await expect(primary.getByRole('alert')).toContainText('endereço válido')
  await primary.getByLabel('Endereço da carteira').fill(address)
  await primary.getByRole('button', { name: 'Salvar carteira' }).click()
  await expect(primary.getByRole('status')).toHaveText('Carteira atualizada.')
  await secondary.getByLabel('Apelido da carteira').fill('Segunda carteira')
  await secondary.getByRole('combobox', { name: 'Rede' }).selectOption('Ethereum')
  await secondary.getByLabel('Endereço da carteira').fill(address)
  await secondary.getByRole('button', { name: 'Salvar carteira' }).click()
  await expect(secondary.getByRole('alert')).toContainText('já está cadastrado')
  await secondary.getByLabel('Endereço da carteira').fill('0x2222222222222222222222222222222222222222')
  await secondary.getByRole('button', { name: 'Salvar carteira' }).click()
  await expect(secondary.getByRole('status')).toHaveText('Carteira atualizada.')
  await page.reload()
  await expect(primary.getByLabel('Endereço da carteira')).toHaveValue(address)
  await expect(secondary.getByLabel('Apelido da carteira')).toHaveValue('Segunda carteira')
  await secondary.getByLabel('Apelido da carteira').fill('Reserva')
  await secondary.getByRole('button', { name: 'Salvar carteira' }).click()
  await expect(secondary.getByRole('status')).toHaveText('Carteira atualizada.')
  await page.reload()
  await expect(secondary.getByLabel('Apelido da carteira')).toHaveValue('Reserva')
  await secondary.getByRole('combobox', { name: 'Rede' }).selectOption('Solana')
  await secondary.getByLabel('Endereço da carteira').fill('z'.repeat(32))
  await secondary.getByRole('button', { name: 'Salvar carteira' }).click()
  await expect(secondary.getByRole('alert')).toContainText('endereço válido')
  const solanaAddress = 'DxQ6RYwhfmX66AQCf3B8aL4P9EivuXnf8HQBkFZwZZFJ'
  await secondary.getByLabel('Endereço da carteira').fill(solanaAddress)
  await secondary.getByRole('button', { name: 'Salvar carteira' }).click()
  await expect(secondary.getByRole('status')).toHaveText('Carteira atualizada.')
  await page.reload()
  await expect(secondary.getByLabel('Endereço da carteira')).toHaveValue(solanaAddress)
})

test('recupera uma tentativa de favoritar rejeitada por sessão expirada', async ({ page }) => {
  const start = new Date('2026-06-01T12:00:00Z')
  await page.clock.install({ time: start })
  await page.goto('/nft/jade')
  await page.getByRole('link', { name: 'Entre para favoritar' }).click()
  await socialLogin(page, 'Google')
  const favorite = page.getByRole('button', { name: 'Adicionar aos favoritos' })
  await expect(favorite).toBeEnabled()
  // Avança a data sem disparar o temporizador, para exercitar a rejeição pelo MSW.
  await page.clock.setSystemTime(new Date(start.getTime() + 61 * 60 * 1000))
  const failure = page.waitForResponse((response) =>
    response.url().endsWith('/api/favorites/jade') && response.request().method() === 'PUT')
  await favorite.click()
  expect((await failure).status()).toBe(401)
  await page.getByRole('link', { name: 'Entre para favoritar' }).click()
  await socialLogin(page, 'Google')
  await favorite.click()
  await expect(page.getByRole('button', { name: 'Remover dos favoritos' })).toHaveAttribute('aria-pressed', 'true')
})

test('bloqueia senha longa no cadastro e aceita senha legada na troca', async ({ page }) => {
  const password = 'a'.repeat(129)
  const salt = Buffer.alloc(16, 7)
  const passwordHash = [...pbkdf2Sync(password, salt, 600_000, 32, 'sha256')]
  const email = 'legado@example.com'

  await page.goto('/cadastro')
  await expect(page.getByLabel('Senha', { exact: true })).toHaveAttribute('maxlength', '128')
  const response = await page.evaluate(async ({ email, password }) => {
    const result = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Colecionador legado', email, password }),
    })
    return { status: result.status, message: (await result.json()).message }
  }, { email, password })
  expect(response.status).toBe(400)
  expect(response.message).toContain('8 a 128')

  await page.evaluate(({ email, salt, passwordHash }) => {
    localStorage.setItem('kurio-test-accounts', JSON.stringify([{
      id: 'legacy-test-account', username: 'Colecionador legado', email, salt, passwordHash, verifiedAt: Date.now(),
    }]))
  }, { email, salt: [...salt], passwordHash })
  await page.goto('/perfil')
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await page.getByLabel('Senha atual').fill(password)
  await page.getByLabel('Nova senha', { exact: true }).fill('nova-senha-123')
  await page.getByLabel('Confirmar nova senha').fill('nova-senha-123')
  await page.getByRole('button', { name: 'Alterar senha' }).click()
  await expect(page.getByText('Senha alterada.')).toBeVisible()
})

test('logout invalida rascunhos de pagamento nas outras abas', async ({ page, context }) => {
  await page.goto('/pagamento')
  await socialLogin(page, 'Google')
  const name = page.getByRole('textbox', { name: 'Nome de exibição', exact: true })
  await name.fill('Rascunho da primeira aba')
  const saved = await page.evaluate(() => {
    const session = JSON.parse(localStorage.getItem('kurio-test-session')!)
    const key = `kurio-payment-draft:${session.user.id}`
    return { key, raw: sessionStorage.getItem(key)! }
  })

  const other = await context.newPage()
  await other.goto('/perfil')
  await expect(other.getByRole('heading', { name: 'Perfil do colecionador' })).toBeVisible()
  await other.getByRole('button', { name: 'Sair', exact: true }).click()
  await expect(page).toHaveURL(/\/login\?/)
  await expect(page.getByText('Você saiu em outra aba. Entre novamente para continuar.')).toBeVisible()
  await expect(page.getByText('Sua sessão expirou.', { exact: false })).toHaveCount(0)
  await expect.poll(() => page.evaluate((key) => sessionStorage.getItem(key), saved.key)).toBeNull()

  // Reproduz uma aba suspensa que ainda tem a versão anterior do rascunho.
  await page.evaluate(({ key, raw }) => sessionStorage.setItem(key, raw), saved)
  await socialLogin(page, 'Google')
  await expect(name).toHaveValue('')
  expect(await page.evaluate((key) => sessionStorage.getItem(key), saved.key)).toBeNull()
  await name.fill('Novo rascunho')
  await page.reload()
  await expect(name).toHaveValue('Novo rascunho')
})

test('rejeita avatar inválido no formulário e na API sem substituir a imagem válida', async ({ page }) => {
  await page.goto('/perfil')
  await socialLogin(page, 'Google')
  const avatarInput = page.getByLabel('Avatar', { exact: true })
  const image = page.getByRole('img', { name: 'Avatar do colecionador' })
  const png = await makeAvatar(page)
  const pngBytes = Buffer.from(png.split(',')[1], 'base64')
  await avatarInput.setInputFiles({ name: 'avatar.png', mimeType: 'image/png', buffer: pngBytes })
  await expect(image).toHaveAttribute('src', png)
  await page.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(page.getByText('Perfil atualizado.')).toBeVisible()

  const malformed = [
    Buffer.from('Texto identificado como PNG'),
    pngBytes.subarray(0, pngBytes.length - 12),
    Buffer.concat([pngBytes.subarray(0, 8), pngBytes.subarray(-12)]),
  ]
  for (const bytes of malformed) {
    await avatarInput.setInputFiles({ name: 'inválido.png', mimeType: 'image/png', buffer: bytes })
    await expect(page.getByRole('alert')).toHaveText('O arquivo não contém uma imagem válida ou está corrompido.')
    await expect(image).toHaveAttribute('src', png)
    const result = await page.evaluate(async (avatar) => {
      const token = JSON.parse(localStorage.getItem('kurio-test-session')!).token
      const path = '/api/profile'
      const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }
      const profile = await (await fetch(path, { headers })).json()
      const update = await fetch(path, { method: 'PATCH', headers, body: JSON.stringify({ ...profile, avatar }) })
      return { status: update.status, message: (await update.json()).message }
    }, 'data:image/png;base64,' + bytes.toString('base64'))
    expect(result.status).toBe(400)
    expect(result.message).toContain('imagem PNG, JPEG ou WebP válida')
  }
  await page.reload()
  await expect(image).toHaveAttribute('src', png)
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(8)

  for (const type of ['image/jpeg', 'image/webp']) {
    const data = await makeAvatar(page, type)
    expect(data).toMatch(new RegExp('^data:' + type + ';base64,'))
    await avatarInput.setInputFiles({ name: 'novo-avatar.' + type.split('/')[1], mimeType: type, buffer: Buffer.from(data.split(',')[1], 'base64') })
    await expect(image).toHaveAttribute('src', data)
    await page.getByRole('button', { name: 'Salvar alterações' }).click()
    await expect(page.getByText('Perfil atualizado.')).toBeVisible()
    await page.reload()
    await expect(image).toHaveAttribute('src', data)
  }
})

test('perfil com avatar legado corrompido permite salvar outros campos', async ({ page }) => {
  await page.goto('/perfil')
  await socialLogin(page, 'Google')
  const name = page.getByLabel('Nome de exibição')
  await expect(name).toHaveValue('Colecionador Google')

  await page.evaluate(() => {
    const session = JSON.parse(localStorage.getItem('kurio-test-session')!)
    const key = 'kurio-test-accounts'
    const accounts = JSON.parse(localStorage.getItem(key)!)
    const account = accounts.find((entry: { id: string }) => entry.id === session.user.id)
    account.profile = { displayName: account.username, ens: '', avatar: 'data:image/png;base64,AAAA' }
    localStorage.setItem(key, JSON.stringify(accounts))
  })

  await page.reload()
  await expect(name).toHaveValue('Colecionador Google')
  await expect(page.getByRole('img', { name: 'Avatar do colecionador' })).toHaveCount(0)
  await name.fill('Nome atualizado')
  await page.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(page.getByText('Perfil atualizado.')).toBeVisible()
  await page.reload()
  await expect(name).toHaveValue('Nome atualizado')
  await expect(page.getByRole('img', { name: 'Avatar do colecionador' })).toHaveCount(0)
})

test('preserva o avatar salvo em outra aba ao editar só o nome e aceita remoção explícita', async ({ page, context }) => {
  await page.goto('/perfil')
  await socialLogin(page, 'Google')
  const name = page.getByLabel('Nome de exibição')
  await expect(name).toHaveValue('Colecionador Google')

  const other = await context.newPage()
  await other.goto('/perfil')
  const avatar = await makeAvatar(other)
  await other.getByLabel('Avatar', { exact: true }).setInputFiles({
    name: 'avatar.png', mimeType: 'image/png', buffer: Buffer.from(avatar.split(',')[1], 'base64'),
  })
  await expect(other.getByRole('img', { name: 'Avatar do colecionador' })).toHaveAttribute('src', avatar)
  await other.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(other.getByText('Perfil atualizado.')).toBeVisible()

  await name.fill('Nome editado na primeira aba')
  const update = page.waitForRequest((request) => request.method() === 'PATCH' && request.url().endsWith('/api/profile'))
  await page.getByRole('button', { name: 'Salvar alterações' }).click()
  expect((await update).postDataJSON()).toEqual({ displayName: 'Nome editado na primeira aba' })
  await expect(page.getByText('Perfil atualizado.')).toBeVisible()

  for (const tab of [page, other]) {
    await tab.reload()
    await expect(tab.getByLabel('Nome de exibição')).toHaveValue('Nome editado na primeira aba')
    await expect(tab.getByRole('img', { name: 'Avatar do colecionador' })).toHaveAttribute('src', avatar)
  }

  await page.getByRole('button', { name: 'Remover avatar' }).click()
  const remove = page.waitForRequest((request) => request.method() === 'PATCH' && request.url().endsWith('/api/profile'))
  await page.getByRole('button', { name: 'Salvar alterações' }).click()
  expect((await remove).postDataJSON()).toEqual({ avatar: null })
  await expect(page.getByText('Perfil atualizado.')).toBeVisible()
  await other.reload()
  await expect(other.getByLabel('Nome de exibição')).toHaveValue('Nome editado na primeira aba')
  await expect(other.getByRole('img', { name: 'Avatar do colecionador' })).toHaveCount(0)
})

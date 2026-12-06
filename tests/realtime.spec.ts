import { expect, test, type Page } from '@playwright/test'
import { addNft, chooseWallet, registerWallet, review, scenario } from './checkout-helpers'

async function control(page: Page, action: Record<string, unknown>) {
  return page.evaluate(async (body) => {
    const session = JSON.parse(localStorage.getItem('kurio-test-session') ?? 'null')
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (session?.token) headers.Authorization = 'Bearer ' + session.token
    const response = await fetch('/api/mock/realtime', { method: 'POST', headers, body: JSON.stringify(body) })
    return { status: response.status, update: response.status === 200 ? await response.json() : null }
  }, action)
}

test('recebe mudanças via Socket.IO e exige nova cotação no checkout', async ({ page }) => {
  await registerWallet(page)
  await addNft(page)
  await page.getByRole('link', { name: 'Ver carrinho' }).click()
  await expect(page.getByText('1.202 ETH', { exact: true })).toBeVisible()
  const older = await control(page, { action: 'nft', id: 'jade', price: '1.24' })
  await expect(page.getByText('1.252 ETH', { exact: true })).toBeVisible()
  const price = await control(page, { action: 'nft', id: 'jade', price: '1.29' })
  expect(price.status).toBe(200)
  await expect(page.getByText('O preço ou a disponibilidade de um NFT do carrinho mudou.')).toBeVisible()
  await expect(page.getByText('1.302 ETH', { exact: true })).toBeVisible()

  let extraRefreshes = 0
  const countCart = (request: { url(): string }) => {
    if (new URL(request.url()).pathname === '/api/cart') extraRefreshes++
  }
  page.on('request', countCart)
  await control(page, { action: 'replay', update: price.update })
  await control(page, { action: 'replay', update: older.update })
  await control(page, { action: 'replay', update: price.update })
  const refresh = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/cart')
  await control(page, { action: 'nft', id: 'jade', price: '1.29' })
  await refresh
  expect(extraRefreshes).toBe(1)
  page.off('request', countCart)

  await chooseWallet(page)
  await review(page)
  await expect(page.getByText('1.302 ETH', { exact: true })).toBeVisible()
  expect((await control(page, { action: 'nft', id: 'jade', price: '1.39' })).status).toBe(200)
  await expect(page.getByRole('alert')).toContainText('O preço ou a disponibilidade mudou.')
  await expect(page.getByRole('button', { name: 'Confirmar compra' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Revisar pedido' }).click()
  await expect(page.getByText('1.402 ETH', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Confirmar compra' }).click()
  await expect(page.getByRole('heading', { name: 'Pedido confirmado' })).toBeVisible()
})

test('reconcilia o carrinho pela API depois de perder uma atualização durante desconexão', async ({ page }) => {
  await addNft(page)
  await page.getByRole('link', { name: 'Ver carrinho' }).click()
  await expect(page.getByText('1.202 ETH', { exact: true })).toBeVisible()
  await control(page, { action: 'nft', id: 'jade', price: '1.29' })
  await expect(page.getByText('1.302 ETH', { exact: true })).toBeVisible()
  expect((await control(page, { action: 'disconnect', duration: 1400 })).status).toBe(204)
  expect((await control(page, { action: 'nft', id: 'jade', price: '1.49' })).status).toBe(200)
  await expect(page.getByText('1.502 ETH', { exact: true })).toBeVisible()
})

test('atualiza pedido pendente por evento e recupera a confirmação após desconectar', async ({ page }) => {
  await registerWallet(page)
  await addNft(page)
  await chooseWallet(page)
  await scenario(page, 'pending')
  await review(page)
  await page.getByRole('button', { name: 'Confirmar compra' }).click()
  await expect(page.getByRole('heading', { name: 'Pedido pendente' })).toBeVisible()
  const reconnecting = page.getByText('Conexão em tempo real interrompida.', { exact: false })
  await expect(reconnecting).toHaveCount(0)
  const orderId = new URL(page.url()).searchParams.get('pedido')
  expect((await control(page, { action: 'finish-order', id: orderId })).status).toBe(204)
  await expect(page.getByRole('heading', { name: 'Pedido confirmado' })).toBeVisible()

  await addNft(page, 'lua')
  await chooseWallet(page)
  await review(page)
  await page.getByRole('button', { name: 'Confirmar compra' }).click()
  await expect(page.getByRole('heading', { name: 'Pedido pendente' })).toBeVisible()
  const nextOrderId = new URL(page.url()).searchParams.get('pedido')
  expect((await control(page, { action: 'disconnect', duration: 1200 })).status).toBe(204)
  await expect(reconnecting).toBeVisible()
  expect((await control(page, { action: 'finish-order', id: nextOrderId })).status).toBe(204)
  await expect(page.getByRole('heading', { name: 'Pedido confirmado' })).toBeVisible()
  expect(new URL(page.url()).searchParams.get('pedido')).toBe(nextOrderId)
})

test('catálogo recupera o carregamento após falhas de rede configuradas', async ({ page }) => {
  await page.goto('/?rede=offline')
  await expect(page.getByRole('alert')).toContainText('Não foi possível carregar o catálogo.')
  async function setNetwork(mode: string) {
    expect(await page.evaluate(async (value) => (await fetch('/api/mock/network', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: value }),
    })).status, mode)).toBe(204)
  }
  await setNetwork('server-error')
  const unavailable = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/nfts' && response.status() === 503)
  await page.getByRole('button', { name: 'Tentar novamente' }).click()
  await unavailable
  await expect(page.getByRole('alert')).toBeVisible()
  await setNetwork('timeout')
  const timedOut = page.waitForEvent('requestfailed', { predicate: (request) => new URL(request.url()).pathname === '/api/nfts' })
  await page.getByRole('button', { name: 'Tentar novamente' }).click()
  await timedOut
  await expect(page.getByRole('alert')).toBeVisible()
  await setNetwork('slow')
  await page.getByRole('button', { name: 'Tentar novamente' }).click()
  await expect(page.getByText('Carregando NFTs')).toBeAttached()
  await expect(page.getByRole('heading', { name: 'Emerald Ape #042' })).toBeVisible()
})

test('reconectar descarta revisão após perder evento de edição esgotada', async ({ page }) => {
  await registerWallet(page)
  await addNft(page)
  await chooseWallet(page)
  await review(page)
  expect((await control(page, { action: 'disconnect', duration: 1250 })).status).toBe(204)
  expect((await control(page, { action: 'nft', id: 'jade', editionId: '1', stock: 0 })).status).toBe(200)
  await expect(page.getByRole('alert')).toContainText('Conexão restabelecida.')
  await expect(page.getByRole('button', { name: 'Confirmar compra' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Revisar pedido' }).click()
  await expect(page.getByText('O estoque mudou. Ajuste os itens do carrinho antes de continuar.')).toBeVisible()
})

test('evento de pedido da sessão anterior não atualiza o recibo da nova conta', async ({ page }) => {
  const start = new Date('2026-06-01T12:00:00Z')
  await page.clock.install({ time: start })
  await registerWallet(page)
  await addNft(page)
  await chooseWallet(page)
  await scenario(page, 'pending')
  await review(page)
  await page.getByRole('button', { name: 'Confirmar compra' }).click()
  await expect(page.getByRole('heading', { name: 'Pedido pendente' })).toBeVisible()
  const orderUrl = new URL(page.url())
  await page.goto('/')
  await page.getByRole('button', { name: 'Sair', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Sair', exact: true })).toHaveCount(0)
  await page.goto(orderUrl.href)
  await page.getByRole('button', { name: 'Continuar com Facebook' }).click()
  await expect(page.getByRole('alert')).toContainText('Pedido não encontrado.')

  let receiptRequests = 0
  page.on('request', (request) => {
    if (request.url().endsWith('/api/orders/' + orderUrl.searchParams.get('pedido'))) receiptRequests++
  })
  await page.clock.setSystemTime(new Date(start.getTime() + 60_000))
  expect((await control(page, { action: 'nft', id: 'jade', price: '1.29' })).status).toBe(200)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kurio-orders') ?? '[]')[0].order.status)).toBe('confirmed')
  expect(receiptRequests).toBe(0)
  await expect(page.getByRole('alert')).toContainText('Pedido não encontrado.')
})

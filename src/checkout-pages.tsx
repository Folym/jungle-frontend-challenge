import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import axios from 'axios'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { walletNetworks, type Wallet, type WalletSlot, type Wallets } from './account'
import { accountApi, useSession } from './account-api'
import { cartQuery } from './cart'
import { parseCollector, type CheckoutFailure, type Collector, type Network, type Order, type OrderRequest, type Quote, type QuoteRequest } from './checkout'
import { readPaymentDraft, savePaymentDraft } from './payment-draft'
import { readSession, type LocalUser } from './session'
import { useRealtime } from './realtime'
import { Button } from './components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from './components/ui/dialog'
import { Input } from './components/ui/input'
import { Skeleton } from './components/ui/skeleton'

const couponKey = 'kurio-coupon'

function storedCoupon() {
  return sessionStorage.getItem(couponKey) ?? ''
}

function message(error: unknown) {
  return axios.isAxiosError<{ message?: string }>(error)
    ? error.response?.data?.message ?? 'Não foi possível concluir a operação. Tente novamente.'
    : 'Não foi possível concluir a operação. Tente novamente.'
}

async function quoteFor(request: QuoteRequest, signal?: AbortSignal) {
  return (await accountApi.post<Quote>('/api/quote', request, { signal })).data
}

function Summary({ quote, subtotal }: { quote?: Quote; subtotal?: string }) {
  return (
    <dl className="quote-summary">
      {subtotal !== undefined && <div><dt>Subtotal</dt><dd>{subtotal} ETH</dd></div>}
      {quote && (
        <>
          <div><dt>Desconto</dt><dd>{quote.discount} ETH</dd></div>
          <div><dt>Taxa de rede</dt><dd>{quote.fee} ETH</dd></div>
          <div className="quote-total"><dt>Total</dt><dd>{quote.total} ETH</dd></div>
        </>
      )}
    </dl>
  )
}

export function CartQuote({ itemsKey, subtotal }: { itemsKey: string; subtotal: string }) {
  const userId = useSession()?.id
  const [coupon, setCoupon] = useState(storedCoupon)
  const [input, setInput] = useState(coupon)
  const [notification, setNotification] = useState('')
  const client = useQueryClient()
  const hasItems = Boolean(itemsKey)
  const quoteKey = ['quote', userId, itemsKey, subtotal, coupon] as const
  const quote = useQuery({
    queryKey: quoteKey,
    queryFn: ({ signal }) => quoteFor({ coupon, network: 'Ethereum' }, signal),
    enabled: hasItems,
    retry: false,
  })
  const validQuote = hasItems && quote.isSuccess ? quote.data : undefined
  const apply = useMutation({
    mutationFn: (code: string) => quoteFor({ coupon: code, network: 'Ethereum' }),
    onSuccess(data) {
      if (readSession()?.id !== userId) return
      setCoupon(data.request.coupon)
      setInput(data.request.coupon)
      sessionStorage.setItem(couponKey, data.request.coupon)
      setNotification('Cupom aplicado.')
      client.setQueryData(['quote', userId, itemsKey, subtotal, data.request.coupon], data)
    },
  })

  function removeCoupon() {
    apply.reset()
    sessionStorage.removeItem(couponKey)
    setInput('')
    setCoupon('')
    setNotification('Cupom removido.')
  }

  function applyCoupon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!hasItems || !input.trim() || apply.isPending) return
    setNotification('')
    apply.mutate(input)
  }

  return (
    <>
      {(hasItems || coupon) && (
        <form className="coupon-form" onSubmit={applyCoupon}>
          <label className="field">Cupom<Input value={input} onChange={(event) => setInput(event.target.value)} maxLength={24} /></label>
          <div className="checkout-actions">
            <Button type="submit" variant="ghost" disabled={!hasItems || !input.trim() || apply.isPending}>Aplicar cupom</Button>
            {coupon && <button type="button" className="text-button" disabled={apply.isPending} onClick={removeCoupon}>Remover cupom</button>}
          </div>
          {apply.isError && <p role="alert">{message(apply.error)}</p>}
        </form>
      )}
      {notification && <p role="status">{notification}</p>}
      {hasItems && quote.isPending && (
        <div role="status" className="grid gap-3">
          <span className="sr-only">Calculando cotação…</span>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-5 w-full" />
        </div>
      )}
      {quote.isError && (
        <div role="alert">
          <p>{message(quote.error)}</p>
          <button type="button" className="text-button" onClick={() => void quote.refetch()}>Tentar novamente</button>
        </div>
      )}
      {validQuote && <p className="muted">Taxa estimada na rede Ethereum.</p>}
      <Summary quote={validQuote} subtotal={validQuote?.subtotal ?? subtotal} />
    </>
  )
}

interface Attempt {
  key: string
  request: OrderRequest
  orderId?: string
}

function attemptKey(userId: string) {
  return `kurio-order-attempt:${userId}`
}

function readAttempt(userId: string): Attempt | null {
  try {
    return JSON.parse(sessionStorage.getItem(attemptKey(userId)) ?? 'null')
  } catch {
    return null
  }
}

function saveAttempt(userId: string, attempt: Attempt | null) {
  if (attempt) sessionStorage.setItem(attemptKey(userId), JSON.stringify(attempt))
  else sessionStorage.removeItem(attemptKey(userId))
}

export function PaymentPage() {
  const user = useSession()
  return user && <PaymentForm key={user.id} user={user} />
}

function PaymentForm({ user }: { user: LocalUser }) {
  const { nftUpdate, reconnections } = useRealtime()
  const seenNftUpdate = useRef(nftUpdate?.id)
  const seenReconnections = useRef(reconnections)
  const navigate = useNavigate()
  const client = useQueryClient()
  const cart = useQuery(cartQuery())
  const wallets = useQuery({
    queryKey: ['wallets', user.id],
    queryFn: async ({ signal }) => (await accountApi.get<Wallets>('/api/wallets', { signal })).data,
    retry: false,
  })
  const [{ values: draft, logoutVersion }] = useState(() => readPaymentDraft(user.id))
  const [network, setNetwork] = useState<Network | ''>(() => walletNetworks.find((item) => item === draft.network) ?? '')
  const [slot, setSlot] = useState<WalletSlot | ''>(() => draft.walletSlot === 'primary' || draft.walletSlot === 'secondary' ? draft.walletSlot : '')
  const [connected, setConnected] = useState<Wallet>()
  const [attempt, setAttempt] = useState(() => readAttempt(user.id))
  const activeAttempt = useRef(attempt)
  const [review, setReview] = useState<{ quote: Quote; collector: Collector }>()
  const [notice, setNotice] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const fieldId = useId()
  const reviewButton = useRef<HTMLButtonElement>(null)
  const wallet = slot ? wallets.data?.[slot] : undefined
  const selectedWallet = wallet?.network === network ? wallet : undefined
  const isConnected = selectedWallet && connected?.address === selectedWallet.address && connected?.network === selectedWallet.network
  const request: QuoteRequest | undefined = network && slot && selectedWallet
    ? { coupon: storedCoupon(), network, walletSlot: slot } : undefined

  const connection = useMutation({
    mutationKey: ['private', user.id, 'connection'],
    mutationFn: async (values: QuoteRequest | null) => {
      if (values) return (await accountApi.post<Wallet>('/api/checkout/connection', values)).data
      await accountApi.delete('/api/checkout/connection')
      return undefined
    },
    onSuccess: setConnected,
  })
  const prepare = useMutation({
    mutationKey: ['private', user.id, 'review'],
    mutationFn: async ({ request: values, collector }: { request: QuoteRequest; collector: Collector }) =>
      ({ quote: await quoteFor(values), collector }),
    onSuccess: setReview,
  })
  const recovery = useQuery({
    queryKey: ['order-recovery', user.id, attempt?.key],
    queryFn: async ({ signal }) => {
      const path = attempt ? `/api/orders/attempts/${encodeURIComponent(attempt.key)}` : '/api/orders/pending'
      try {
        return (await accountApi.get<Order | null>(path, { signal })).data
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 404 && attempt) return null
        throw error
      }
    },
    retry: false,
  })

  async function openOrder(order: Order, attempted: Attempt | null) {
    if (readSession()?.id !== user.id) return
    if (attempted) saveAttempt(user.id, { ...attempted, orderId: order.id })
    await navigate({ to: '/confirmacao', search: { pedido: order.id }, replace: true })
  }

  const purchase = useMutation({
    mutationKey: ['private', user.id, 'order'],
    mutationFn: async (active: Attempt) => {
      try {
        return (await accountApi.post<Order>('/api/orders', active.request, {
          headers: { 'Idempotency-Key': active.key }, timeout: 2000,
        })).data
      } catch (error) {
        if (!axios.isAxiosError(error) || error.response) throw error
        return (await accountApi.get<Order>(`/api/orders/attempts/${encodeURIComponent(active.key)}`)).data
      }
    },
    onSuccess: openOrder,
    onError(error) {
      if (readSession()?.id !== user.id || !axios.isAxiosError<CheckoutFailure>(error)) return
      const status = error.response?.status
      const orderId = error.response?.data?.orderId
      if (status === 409 && orderId) {
        saveAttempt(user.id, null)
        void navigate({ to: '/confirmacao', search: { pedido: orderId }, replace: true })
      } else if (status === 409 || status === 422 || status === 400) {
        if (error.response?.data?.code === 'WALLET_DISCONNECTED') {
          setConnected(undefined)
          connection.reset()
        }
        setNotice(message(error))
        setReview(undefined)
        activeAttempt.current = null
        setAttempt(null)
        saveAttempt(user.id, null)
        void client.invalidateQueries({ queryKey: ['cart', user.id] })
        void client.invalidateQueries({ queryKey: ['catalog'] })
        void client.invalidateQueries({ queryKey: ['nft'] })
      }
    },
  })

  useEffect(() => {
    const order = recovery.data
    if (!order || purchase.isPending || readSession()?.id !== user.id) return
    if (attempt) saveAttempt(user.id, { ...attempt, orderId: order.id })
    void navigate({ to: '/confirmacao', search: { pedido: order.id }, replace: true })
  }, [attempt, navigate, purchase.isPending, recovery.data, user.id])

  useEffect(() => {
    const reconnected = reconnections > seenReconnections.current
    seenReconnections.current = reconnections
    const newUpdate = nftUpdate && nftUpdate.id !== seenNftUpdate.current ? nftUpdate : undefined
    seenNftUpdate.current = nftUpdate?.id
    if (!attempt && review && (reconnected || review.quote.items.some(({ nftId }) => nftId === newUpdate?.resourceId))) {
      setReview(undefined)
      setNotice(reconnected ? 'Conexão restabelecida. Revise a cotação novamente.' : 'O preço ou a disponibilidade mudou. Revise a cotação novamente.')
    }
  }, [attempt, nftUpdate, reconnections, review])

  function showReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (attempt || prepare.isPending) return
    const data = new FormData(event.currentTarget)
    const collector = parseCollector(Object.fromEntries(data))
    if (!collector && String(data.get('displayName') ?? '').trim().length < 2) {
      setFieldErrors({ displayName: 'Informe um nome com pelo menos dois caracteres.' })
      const field = event.currentTarget.elements.namedItem('displayName')
      if (field instanceof HTMLInputElement) field.focus()
      return
    }
    if (!collector && String(data.get('ens') ?? '').trim()) {
      setFieldErrors({ ens: 'Informe um nome ENS no formato nome.eth.' })
      const field = event.currentTarget.elements.namedItem('ens')
      if (field instanceof HTMLInputElement) field.focus()
      return
    }
    if (!collector || !request || !isConnected) {
      setNotice('Confira os dados do colecionador, o nome ENS e a carteira conectada antes de continuar.')
      return
    }
    setNotice('')
    setFieldErrors({})
    prepare.mutate({ request, collector })
  }

  function confirm() {
    if (!review || activeAttempt.current || purchase.isPending) return
    const next = { key: crypto.randomUUID(), request: {
      quoteId: review.quote.id, quoteRequest: review.quote.request, collector: review.collector,
    } }
    activeAttempt.current = next
    saveAttempt(user.id, next)
    setAttempt(next)
    purchase.mutate(next)
  }

  const busy = prepare.isPending || connection.isPending
  return (
    <main id="main-content" tabIndex={-1}>
      <p className="breadcrumb desktop-flow-breadcrumb"><Link to="/carrinho">Carrinho</Link> / Pagamento</p>
      <div className="mobile-flow-heading payment-flow-heading">
        <Link to="/carrinho" aria-label="Voltar ao carrinho">‹</Link>
        <h1>Pagamento</h1>
      </div>
      {notice && <p role="alert">{notice}</p>}
      {attempt && (
        <section className="panel" aria-label="Tentativa de compra">
          <p role="status">{purchase.isPending || recovery.isPending || recovery.data ? 'Verificando o pedido…' : 'Sua tentativa foi preservada.'}</p>
          {!purchase.isPending && !recovery.isPending && !recovery.data && (
            <>
              {purchase.isError && <p role="alert">{message(purchase.error)}</p>}
              {recovery.isError && <p role="alert">{message(recovery.error)}</p>}
              <button className="button" type="button" onClick={() => purchase.mutate(attempt)}>Tentar novamente com o mesmo pedido</button>
            </>
          )}
        </section>
      )}
      <Dialog open={Boolean(!attempt && review)} onOpenChange={(open) => { if (!open) setReview(undefined) }}>
        {review && (
          <DialogContent onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (!activeAttempt.current) reviewButton.current?.focus()
          }}>
            <DialogTitle>Revise seu pedido</DialogTitle>
            <DialogDescription>Confira os dados, os itens e o valor antes de confirmar.</DialogDescription>
            <p>{review.collector.displayName} · {review.collector.email}</p>
            <p>Carteira {review.quote.wallet?.nickname} · {review.quote.request.network}</p>
            <OrderItems quote={review.quote} />
            <Summary quote={review.quote} subtotal={review.quote.subtotal} />
            <div className="checkout-actions">
              <DialogClose asChild><Button variant="ghost">Voltar e editar</Button></DialogClose>
              <Button onClick={confirm}>Confirmar compra</Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
      <form hidden={Boolean(attempt)} className={attempt ? undefined : 'checkout-grid payment-grid'}
        onChange={(event) => {
          if (busy) return
          savePaymentDraft(user.id, logoutVersion, event.currentTarget)
          const field = event.target
          if (field instanceof HTMLInputElement && fieldErrors[field.name]) setFieldErrors((previous) => {
            const next = { ...previous }
            delete next[field.name]
            return next
          })
        }}
        onInvalid={(event) => {
          const field = event.target
          if (!(field instanceof HTMLInputElement)) return
          const message = field.name === 'email'
            ? 'Informe um e-mail válido.'
            : field.name === 'displayName' ? 'Informe um nome com pelo menos dois caracteres.' : undefined
          if (message) setFieldErrors((previous) => ({ ...previous, [field.name]: message }))
        }}
        onSubmit={showReview}>
        <section className="payment-profile">
          <h2>Perfil do colecionador</h2>
          <fieldset className="form-grid" disabled={busy}>
            <div className="field">
              <label htmlFor={fieldId + '-displayName'}>Nome de exibição</label>
              <Input id={fieldId + '-displayName'} name="displayName" required minLength={2} maxLength={80} defaultValue={draft.displayName}
                aria-invalid={Boolean(fieldErrors.displayName)} aria-describedby={fieldErrors.displayName ? fieldId + '-name-error' : undefined} />
              {fieldErrors.displayName && <span className="field-error" id={fieldId + '-name-error'}>{fieldErrors.displayName}</span>}
            </div>
            <label className="field">Nome de usuário<input value={user.username} readOnly /></label>
            <div className="field">
              <label htmlFor={fieldId + '-email'}>E-mail</label>
              <Input id={fieldId + '-email'} name="email" type="email" required maxLength={254} defaultValue={draft.email}
                aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? fieldId + '-email-error' : undefined} />
              {fieldErrors.email && <span className="field-error" id={fieldId + '-email-error'}>{fieldErrors.email}</span>}
            </div>
            <label className="field">Nome do perfil (opcional)<input name="profileName" maxLength={80} defaultValue={draft.profileName} /></label>
            <label className="field">Código de indicação (opcional)<input name="referralCode" maxLength={32} defaultValue={draft.referralCode} /></label>
            <div className="field">
              <label htmlFor={fieldId + '-ens'}>Nome ENS (opcional)</label>
              <Input id={fieldId + '-ens'} name="ens" maxLength={80} placeholder="nome.eth" defaultValue={draft.ens}
                aria-invalid={Boolean(fieldErrors.ens)} aria-describedby={fieldErrors.ens ? fieldId + '-ens-error' : undefined} />
              {fieldErrors.ens && <span className="field-error" id={fieldId + '-ens-error'}>{fieldErrors.ens}</span>}
            </div>
            <label className="field">Observação do colecionador (opcional)<textarea name="notes" rows={4} maxLength={500} defaultValue={draft.notes} /></label>
          </fieldset>
        </section>
        <aside className="payment-summary">
          <h2>Seus NFTs</h2>
          {cart.isPending && <div role="status" className="grid gap-3">
            <span className="sr-only">Carregando carrinho…</span>
            <Skeleton className="h-16 w-full" /><Skeleton className="h-5 w-full" />
          </div>}
          {cart.isError && <p role="alert">{message(cart.error)}</p>}
          {cart.data?.adjusted && <p role="status">Alguns itens do visitante foram ajustados ao estoque disponível.</p>}
          {cart.data?.items.map(({ nftId, editionId, nft, edition, quantity }) => (
            <div key={`${nftId}:${editionId}`} className="cart-item"><img src={nft.image} alt="" /><span>{nft.name} · Edição {edition.label} (× {quantity})</span></div>
          ))}
          {cart.data && <Summary subtotal={cart.data.subtotal} />}
          <h2>Carteira e rede</h2>
          <Link className="text-button" to="/carteiras">Gerenciar carteiras</Link>
          {wallets.isPending && <p role="status">Carregando carteiras…</p>}
          {wallets.isError && <p role="alert">{message(wallets.error)}</p>}
          {wallets.data && !Object.keys(wallets.data).length && <p>Cadastre uma carteira para continuar.</p>}
          <label className="field">Rede
            <select name="network" required value={network} disabled={busy} onChange={(event) => {
              const nextNetwork = walletNetworks.find((item) => item === event.target.value) ?? ''
              setNetwork(nextNetwork)
              if (wallet?.network !== nextNetwork) setSlot('')
              setConnected(undefined)
            }}>
              <option value="" disabled>Selecione uma rede</option>
              {walletNetworks.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          {wallets.data && Object.keys(wallets.data).length > 0 && (
            <fieldset className="wallet-options" disabled={busy}>
              <legend>Carteira cadastrada</legend>
              {(['secondary', 'primary'] as const).map((option) => {
                const entry = wallets.data[option]
                if (!entry) return null
                const differentNetwork = Boolean(network && network !== entry.network)
                return (
                  <label className="wallet-option-card" key={option}>
                    <input type="radio" name="walletSlot" value={option} checked={slot === option && !differentNetwork}
                      disabled={differentNetwork} onChange={() => {
                        setSlot(option)
                        setConnected(undefined)
                      }} />
                    <span>
                      <strong>{entry.nickname}</strong>
                      <span className="wallet-address">{entry.address}</span>
                      <span className="muted">Rede {entry.network}</span>
                    </span>
                  </label>
                )
              })}
            </fieldset>
          )}
          <button type="button" className="text-button" disabled={!request || busy}
            onClick={() => connection.mutate(isConnected ? null : request ?? null)}>
            {isConnected ? 'Desconectar carteira' : 'Conectar carteira'}
          </button>
          {connection.isPending && <p role="status">{connection.variables ? 'Conectando carteira…' : 'Desconectando carteira…'}</p>}
          {isConnected && <p role="status">Carteira conectada.</p>}
          {connection.isError && <p role="alert">{message(connection.error)}</p>}
          {prepare.isError && <p role="alert">{message(prepare.error)}</p>}
          <div className="checkout-actions">
            <Button ref={reviewButton} type="submit" disabled={!cart.data?.items.length || !isConnected || busy || recovery.isPending}>Revisar pedido</Button>
          </div>
        </aside>
      </form>
    </main>
  )
}

function OrderItems({ quote }: { quote: Quote }) {
  return (
    <ul>{quote.items.map((item) => (
      <li className="cart-item" key={`${item.nftId}:${item.editionId}`}>
        <img src={item.image} alt="" />
        <span>{item.name} · Edição {item.edition} (× {item.quantity}) · {item.price} ETH cada</span>
      </li>
    ))}</ul>
  )
}

export function ConfirmationPage({ orderId }: { orderId?: string }) {
  const user = useSession()
  return user && <Receipt key={user.id + ':' + orderId} userId={user.id} orderId={orderId} />
}

function Receipt({ userId, orderId }: { userId: string; orderId?: string }) {
  const { connected } = useRealtime()
  const client = useQueryClient()
  const order = useQuery({
    queryKey: ['order', userId, orderId],
    queryFn: async ({ signal }) => (await accountApi.get<Order>(`/api/orders/${encodeURIComponent(orderId ?? '')}`, { signal })).data,
    enabled: Boolean(orderId),
    retry: false,
    refetchInterval: ({ state }) => !connected && state.data?.status === 'pending' ? 1000 : false,
    refetchIntervalInBackground: true,
  })
  const data = order.data
  useEffect(() => {
    if (!data || data.status === 'pending') return
    if (readAttempt(userId)?.orderId === data.id) saveAttempt(userId, null)
    void client.invalidateQueries({ queryKey: ['cart', userId] })
    void client.invalidateQueries({ queryKey: ['catalog'] })
    void client.invalidateQueries({ queryKey: ['nft'] })
    void client.invalidateQueries({ queryKey: ['order-recovery', userId] })
  }, [client, data, userId])

  return (
    <main id="main-content" tabIndex={-1} className="receipt-page">
      <section className="panel receipt-panel">
        <h1>{data?.status === 'confirmed' ? 'Pedido confirmado' : data?.status === 'declined' ? 'Pagamento recusado' : data ? 'Pedido pendente' : 'Confirmação de pedido'}</h1>
        {!orderId && <p>Nenhum pedido confirmado.</p>}
        {orderId && order.isPending && <p role="status">Consultando pedido…</p>}
        {order.isError && (
          <div role="alert">
            <p>{message(order.error)}</p>
            <button className="text-button" type="button" onClick={() => void order.refetch()}>Tentar novamente</button>
          </div>
        )}
        {data?.status === 'pending' && <p role="status">Aguardando o resultado do pagamento simulado. Você pode recarregar esta página.</p>}
        {data?.status === 'pending' && !connected && <p role="status">Conexão em tempo real interrompida. Consultando o pedido pela API.</p>}
        {data?.status === 'declined' && <p role="alert">O pagamento simulado foi recusado. Seus itens continuam no carrinho.</p>}
        {data?.status === 'confirmed' && (
          <>
            <p>Transação simulada <code>{data.transaction}</code></p>
            <p>{data.collector.displayName} · {data.quote.request.network}</p>
            <OrderItems quote={data.quote} />
            <Summary quote={data.quote} subtotal={data.quote.subtotal} />
          </>
        )}
        <Button asChild><Link to="/carrinho">Voltar ao carrinho</Link></Button>
      </section>
    </main>
  )
}

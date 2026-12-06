import { useMutation, useQuery } from '@tanstack/react-query'
import { Link, Outlet, useLocation, useNavigate } from '@tanstack/react-router'
import axios from 'axios'
import { useEffect, useId, useState, type FormEvent } from 'react'
import { Catalog } from './catalog'
import { cartError, cartQuery, useCartMutation } from './cart'
import type { CatalogResult, Nft } from './market'
import { accountApi, useSession } from './account-api'
import { FavoriteButton } from './account-pages'
import { passwordMaxLength, passwordMinLength, validNewPassword } from './account'
import { clearPaymentDraft } from './payment-draft'
import { CartQuote } from './checkout-pages'
import { useRealtime } from './realtime'
import { Button } from './components/ui/button'
import { Input } from './components/ui/input'
import { Skeleton } from './components/ui/skeleton'
import { clearSession, googleOnlyAuth, readMockSession, readOAuthUser, saveSession, type AuthResult, type SocialProvider, type VerificationMessage } from './session'
import { authenticateWithPassword, realPasswordAuth, realSocialAuth, signOutSocialUser, startSocialSignIn, takeSocialError } from './social-auth'

export function StoreLayout() {
  const navigate = useNavigate()
  const path = useLocation({ select: (location) => location.pathname })
  const user = useSession()
  const logout = useMutation({
    mutationFn: async () => {
      const userId = user?.id
      const oauth = readOAuthUser()
      await navigate({ to: '/', search: { search: '' }, replace: true })
      if (!oauth) await accountApi.post('/api/auth/logout')
      if (oauth) {
        const previous = readMockSession()
        clearSession('logout')
        try {
          await signOutSocialUser()
        } catch (error) {
          if (previous) saveSession(previous)
          else clearSession()
          throw error
        }
      }
      if (userId) clearPaymentDraft(userId)
      if (!oauth) clearSession('logout')
    },
  })
  const auth = path === '/login' || path === '/cadastro' || path.startsWith('/confirmar-email/')
  const standalone = path === '/confirmacao'
  const account = path === '/perfil' || path === '/carteiras'
  return (
    <div className={auth ? 'auth-layout' : undefined}>
      <a className="skip-link" href="#main-content">Pular para o conteúdo</a>
      {!standalone && (
      <header className="store-header">
        <nav className="store-nav" aria-label="Navegação principal">
          <Link className="wordmark" to="/" search={{ search: '' }}>KURIO</Link>
          <Link to="/" search={{ search: '' }}>Início</Link>
          <Link to="/" hash="catalog-title" search={{ search: '' }}>Mercado</Link>
          <span className="editorial-link">Criadores</span>
          <span className="editorial-link">Aprenda</span>
          <div className="nav-actions">
            <Link to="/carrinho">Carrinho</Link>
            {user ? (
              <>
                <Link to="/perfil">{user.username}</Link>
                <button className="button" type="button" disabled={logout.isPending} onClick={() => logout.mutate()}>Sair</button>
                {logout.isError && <span role="alert">Não foi possível sair. Tente novamente.</span>}
              </>
            ) : <Link className="button" to="/login">Entrar</Link>}
          </div>
        </nav>
      </header>
      )}
      <Outlet />
      {!standalone && !auth && !account && (
      <footer className="store-footer">
        <div className="footer-benefits">
          {[
            ['W', 'Segurança da carteira', 'Proteja sua carteira e colecione arte digital verificada com confiança.'],
            ['C', 'Criadores em destaque', 'Conheça artistas, estúdios e comunidades que moldam a cultura digital.'],
            ['D', 'Alertas de lançamentos', 'Acompanhe os próximos lançamentos e novidades do mercado.'],
          ].map(([icon, title, description]) => (
            <section key={title}><span aria-hidden="true">{icon}</span><h2>{title}</h2><p>{description}</p></section>
          ))}
          <section><h2>Antecipe-se ao próximo lançamento</h2><p>Receba lançamentos selecionados, histórias de criadores e novidades do mercado.</p></section>
        </div>
        <div className="footer-contact">
          <Link className="wordmark" to="/" search={{ search: '' }}>KURIO</Link>
          <span>Feito para colecionadores, criadores e cultura</span>
          <span>contato@email.com</span>
          <span>+55 11 4002 8922</span>
        </div>
        <div className="footer-directory">
          <section>
            <h2>Meu perfil</h2>
            <ul>
              <li><Link to="/perfil">Meu perfil</Link></li>
              {['Minha coleção', 'Atividade', 'Estúdio do criador', 'Lista de interesse'].map((label) => <li key={label}>{label}</li>)}
            </ul>
          </section>
          <section>
            <h2>Central de ajuda</h2>
            <ul>
              <li>Central de ajuda</li>
              <li>Como comprar NFTs</li>
              <li><Link to="/carteiras">Carteira e segurança</Link></li>
              <li>Política do mercado</li>
              <li>Denunciar item</li>
            </ul>
          </section>
          <section>
            <h2>Coleções</h2>
            <ul>
              {['Arte digital', 'Fotografia', 'Música', 'Arte 3D', 'Utilidade'].map((collection) => (
                <li key={collection}><Link to="/" hash="catalog-title" search={{ search: collection }}>{collection}</Link></li>
              ))}
            </ul>
          </section>
          <section>
            <h2>Redes sociais</h2>
            <ul className="footer-social">
              {[
                ['Facebook', 'f'], ['Instagram', '◎'], ['X', '𝕏'],
                ['LinkedIn', 'in'], ['YouTube', '▶'],
              ].map(([label, icon]) => (
                <li key={label}><span className="sr-only">{label}</span><span aria-hidden="true">{icon}</span></li>
              ))}
            </ul>
            <h2>Carteiras compatíveis</h2>
            <p className="footer-wallets">MetaMask · WalletConnect · Coinbase</p>
          </section>
        </div>
        <p className="footer-copyright">© 2026 Kurio. Propriedade digital para todos.</p>
      </footer>
      )}
      {!standalone && !auth && (
        <nav className="mobile-nav" aria-label="Atalhos do marketplace">
          <Link to="/" search={{ search: '' }}><span aria-hidden="true">⌂</span>Início</Link>
          <Link to="/" hash="catalog-title" search={{ search: '' }}><span aria-hidden="true">◇</span>Mercado</Link>
          <Link to="/carrinho"><span aria-hidden="true">▣</span>Carrinho</Link>
          <Link to="/perfil"><span aria-hidden="true">◉</span>Perfil</Link>
        </nav>
      )}
    </div>
  )
}

export function DetailPage({ id }: { id: string }) {
  const nft = useQuery({
    queryKey: ['nft', id],
    queryFn: async ({ signal }) => (await axios.get<Nft>(`/api/nfts/${encodeURIComponent(id)}`, { signal })).data,
    retry: false,
  })
  const [quantity, setQuantity] = useState(1)
  const [editionId, setEditionId] = useState('1')
  const [galleryView, setGalleryView] = useState<'artwork' | 'crop'>('artwork')
  const add = useCartMutation()

  if (nft.isPending) return (
    <main id="main-content" tabIndex={-1}>
      <Skeleton className="mb-5 h-5 w-1/3" />
      <div className="page-grid" role="status">
        <span className="sr-only">Carregando NFT…</span>
        <div className="artwork-mat"><Skeleton className="artwork" /></div>
        <div className="grid content-start gap-4">
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-10 w-4/5" />
          <Skeleton className="h-5 w-1/4" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-11 w-2/3" />
        </div>
      </div>
    </main>
  )
  if (nft.isError) return <main id="main-content" tabIndex={-1}><h1>{axios.isAxiosError(nft.error) && nft.error.response?.status === 404 ? 'NFT não encontrado' : 'Não foi possível carregar o NFT'}</h1></main>

  const item = nft.data
  const edition = item.editions.find(({ id }) => id === editionId)
  return (
    <main id="main-content" tabIndex={-1}>
      <div className="mobile-flow-heading detail-mobile-heading">
        <Link to="/" search={{ search: '' }} aria-label="Voltar ao catálogo">‹</Link>
      </div>
      <p className="breadcrumb desktop-flow-breadcrumb"><Link to="/" search={{ search: '' }}>Início</Link> / Mercado</p>
      <div className="page-grid nft-detail-grid">
        <div className="detail-gallery">
          <div className="gallery-views" role="group" aria-label="Visualizações da obra">
            <button type="button" aria-label="Obra completa" aria-pressed={galleryView === 'artwork'} onClick={() => setGalleryView('artwork')}>
              <img src={item.image} alt="" />
            </button>
            <button type="button" aria-label="Detalhe ampliado" aria-pressed={galleryView === 'crop'} onClick={() => setGalleryView('crop')}>
              <img className="gallery-crop" src={item.image} alt="" />
            </button>
          </div>
          <div className="artwork-mat">
            <div className="gallery-image">
              <img className={galleryView === 'crop' ? 'artwork gallery-crop' : 'artwork'} src={item.image}
                alt={galleryView === 'crop' ? 'Detalhe ampliado de ' + item.name : item.name} />
            </div>
          </div>
        </div>
        <section>
          <h1>{item.name}</h1>
          <p className="price">{item.price} ETH</p>
          <h2>Sobre este NFT</h2>
          <p className="muted">Um colecionável digital da Kurio Editions, com arte desbloqueável e acesso para colecionadores.</p>
          <label className="field">Edição
            <select value={editionId} onChange={(event) => {
              setEditionId(event.target.value)
              setQuantity(1)
              add.reset()
            }}>
              {item.editions.map(({ id, label, stock }) => <option key={id} value={id}>{label}{stock === 0 ? ' · Esgotada' : ''}</option>)}
            </select>
          </label>
          {edition?.stock === 0 && <p role="status">Edição esgotada.</p>}
          <label className="field">Quantidade
            <input type="number" min="1" max={Math.max(1, edition?.stock ?? 0)} value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} />
          </label>
          <Button
            disabled={add.isPending || !Number.isInteger(quantity) || quantity < 1 || quantity > (edition?.stock ?? 0)}
            onClick={() => add.mutate({ mode: 'add', line: { nftId: item.id, editionId, quantity } })}>
            Adicionar ao carrinho
          </Button>
          {add.isSuccess && <p role="status">NFT adicionado. <Link to="/carrinho">Ver carrinho</Link></p>}
          {add.isError && <p role="alert">{cartError(add.error)}</p>}
          <FavoriteButton nftId={item.id} />
        </section>
      </div>
      <section className="detail-notes"><h2>Detalhes do NFT</h2><p>{item.name} faz parte da coleção {item.collection}.</p><p>ID do NFT: {item.id}</p></section>
      <RelatedItems title="Mais desta coleção" collection={item.collection} excludedId={id} />
    </main>
  )
}

export function CartPage() {
  const cart = useQuery(cartQuery())
  const { cartUpdate } = useRealtime()
  const update = useCartMutation()
  const items = cart.data?.items ?? []

  return (
    <main id="main-content" tabIndex={-1}>
      <p className="breadcrumb desktop-flow-breadcrumb"><Link to="/" search={{ search: '' }}>Início</Link> / Mercado / Carrinho</p>
      <div className="mobile-flow-heading cart-flow-heading">
        <Link to="/" search={{ search: '' }} aria-label="Voltar ao catálogo">‹</Link>
        <h1>Carrinho de NFTs</h1>
      </div>
      {cart.isPending && (
        <div className="checkout-grid" role="status">
          <span className="sr-only">Carregando carrinho…</span>
          <div className="panel cart-loading">
            {Array.from({ length: 2 }, (_, index) => (
              <div className="cart-loading-row" key={index}>
                <Skeleton className="size-16" />
                <Skeleton className="h-5 w-3/5" />
              </div>
            ))}
          </div>
          <div className="panel grid gap-4" data-testid="cart-summary-loading">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-11 w-2/3" />
          </div>
        </div>
      )}
      {cart.isError && (
        <div role="alert">
          <p>Não foi possível carregar o carrinho.</p>
          <button className="text-button" type="button" onClick={() => void cart.refetch()}>Tentar novamente</button>
        </div>
      )}
      {cartUpdate && items.some(({ nftId }) => nftId === cartUpdate.resourceId) && <p role="status">O preço ou a disponibilidade de um NFT do carrinho mudou.</p>}
      {cart.data?.adjusted && <p role="status">Alguns itens do visitante foram ajustados ao estoque disponível.</p>}
      {update.isError && <p role="alert">{cartError(update.error)}</p>}
      {cart.data && (
        <div className="checkout-grid">
          <section className="cart-items" aria-label="Itens do carrinho">
            {items.length === 0 && <p>Seu carrinho está vazio.</p>}
            {items.map(({ nft, edition, nftId, editionId, quantity }) => (
              <article className="cart-row" key={`${nftId}:${editionId}`}>
                <div className="cart-item">
                  <img src={nft.image} alt="" />
                  <div><h2>{nft.name}</h2><p className="cart-edition">Edição: {edition.label}</p><p>{nft.price} ETH</p></div>
                </div>
                <label className="field">Quantidade
                  <select value={quantity} disabled={update.isPending || edition.stock === 0}
                    onChange={(event) => update.mutate({ mode: 'set', line: { nftId, editionId, quantity: Number(event.target.value) } })}>
                    {Array.from({ length: Math.max(edition.stock, quantity) }, (_, index) => index + 1)
                      .map((amount) => <option key={amount} disabled={amount > edition.stock}>{amount}</option>)}
                  </select>
                </label>
                <button type="button" className="text-button" disabled={update.isPending}
                  onClick={() => update.mutate({ mode: 'set', line: { nftId, editionId, quantity: 0 } })}>Remover</button>
              </article>
            ))}
          </section>
          <aside className="panel cart-summary-panel">
            <h2>Resumo da carteira</h2>
            <CartQuote itemsKey={items.map(({ nftId, editionId, quantity }) => nftId + ':' + editionId + ':' + quantity).join(',')} subtotal={cart.data.subtotal} />
            {items.length > 0
              ? <Link className="button cart-checkout-button" to="/pagamento">Ir para pagamento</Link>
              : <Link className="button" to="/" search={{ search: '' }}>Explorar NFTs</Link>}
          </aside>
        </div>
      )}
      <RelatedItems title="Colecionadores também viram" />
    </main>
  )
}
function RelatedItems({ title, collection, excludedId }: { title: string; collection?: string; excludedId?: string }) {
  const items = useQuery({
    queryKey: ['catalog', 'related', collection],
    queryFn: async ({ signal }) => (await axios.get<CatalogResult>('/api/nfts', { params: { collection }, signal })).data.items,
  })
  const related = items.data?.filter((item) => item.id !== excludedId).slice(-5) ?? []
  if (!related.length) return null
  return (
    <section className="related-items">
      <h2>{title}</h2>
      <ul className="nft-grid">
        {related.map((item) => (
          <li key={item.id}>
            <Link className="catalog-card" to="/nft/$id" params={{ id: item.id }}>
              <div className="artwork-mat"><img className="artwork" src={item.image} alt="" loading="lazy" /></div>
              <span>{item.name}</span><strong className="price">{item.price} ETH</strong>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function AuthPage({ registration = false, next, registered, expired, loggedOut }: {
  registration?: boolean
  next?: string
  registered?: boolean
  expired?: boolean
  loggedOut?: boolean
}) {
  const navigate = useNavigate()
  const authErrorId = useId()
  const [validation, setValidation] = useState('')
  const [status, setStatus] = useState('')
  useEffect(() => {
    const message = takeSocialError()
    // oxlint-disable-next-line react/set-state-in-effect -- Consome uma única vez a mensagem do retorno OAuth após a montagem.
    if (message) setValidation(message)
  }, [])
  const auth = useMutation({
    gcTime: 0,
    mutationFn: async (values: { username?: string; email: string; password: string } | SocialProvider) => {
      if (typeof values === 'string') {
        if (realSocialAuth) {
          await startSocialSignIn(values, next)
          return null
        }
        return (await axios.post<AuthResult>(`/api/auth/social/${values}`)).data
      }
      if (realPasswordAuth) return authenticateWithPassword(values, registration, next)
      const action = registration ? 'register' : 'login'
      return (await axios.post<AuthResult>(`/api/auth/${action}`, values)).data
    },
    onSuccess: async (result) => {
      if (!result) return
      if ('pendingEmail' in result) {
        setStatus('Confira seu e-mail para confirmar a conta. Se abrir o link em outro navegador, volte ao login depois da confirmação.')
        return
      }
      if ('confirmationId' in result) {
        await navigate({
          to: '/confirmar-email/$id', params: { id: result.confirmationId }, search: { next }, replace: true,
        })
        return
      }
      if ('user' in result) {
        await signOutSocialUser()
        saveSession(result)
      }
      if (next) await navigate({ href: next, replace: true })
      else await navigate({ to: '/', search: { search: '' }, replace: true })
    },
  })
  const apiError = axios.isAxiosError<{ message?: string }>(auth.error)
    ? auth.error.response?.data?.message
    : auth.error instanceof Error ? auth.error.message : undefined
  const error = validation || (auth.isError ? apiError || 'Não foi possível continuar. Tente novamente.' : '')
  const title = registration ? 'Criar conta' : 'Entrar'

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (auth.isPending) return
    auth.reset()
    setValidation('')
    setStatus('')
    const values = new FormData(event.currentTarget)
    const username = String(values.get('username') ?? '').trim()
    const password = String(values.get('password') ?? '')
    if (registration && username.length < 2) {
      setValidation('Informe um nome de usuário com pelo menos 2 caracteres.')
      return
    }
    if (registration && !validNewPassword(password)) {
      setValidation(`A senha deve ter de ${passwordMinLength} a ${passwordMaxLength} caracteres.`)
      return
    }
    if (registration && password !== values.get('confirmation')) {
      setValidation('As senhas precisam ser iguais.')
      return
    }
    auth.mutate({
      username: registration ? username : undefined,
      email: String(values.get('email') ?? '').trim(),
      password,
    })
  }

  return (
    <>
    <div className="auth-backdrop" inert><Catalog filters={{}} onChange={() => {}} decorative /></div>
    <main id="main-content" tabIndex={-1} className="auth-page">
      <section className="panel auth-panel">
        <Link className="auth-close" to="/" search={{ search: '' }} aria-label="Fechar">×</Link>
        <Link className="auth-wordmark wordmark" to="/" search={{ search: '' }}>KURIO</Link>
        {!googleOnlyAuth && <nav className="auth-tabs" aria-label="Acesso à conta">
          <Link to="/login" search={{ next }}>Entrar</Link>
          <Link to="/cadastro" search={{ next }}>Criar conta</Link>
        </nav>}
        <h1>{title}</h1>
        {googleOnlyAuth && error && <p role="alert">{error}</p>}
        {loggedOut && <p role="status">Você saiu em outra aba. Entre novamente para continuar.</p>}
        {!loggedOut && expired && <p role="status">Sua sessão expirou. Entre novamente para continuar.</p>}
        {registered && <p role="status">E-mail confirmado. Entre com seu e-mail e senha.</p>}
        {status && <p role="status">{status}</p>}
        {!googleOnlyAuth && <form onSubmit={submit} aria-describedby={error ? authErrorId : undefined}>
          {registration && <label className="field">Nome de usuário
            <Input name="username" autoComplete="nickname" required minLength={2} />
          </label>}
          <label className="field">E-mail
            <Input name="email" type="email" aria-describedby={error ? authErrorId : undefined} autoComplete="username" placeholder="Digite seu e-mail" required />
          </label>
          <label className="field">Senha
            <Input name="password" type="password" aria-describedby={error ? authErrorId : undefined} autoComplete={registration ? 'new-password' : 'current-password'} required minLength={registration ? passwordMinLength : undefined} maxLength={registration ? passwordMaxLength : undefined} />
          </label>
          {registration && <label className="field">Confirmar senha
            <Input name="confirmation" type="password" aria-describedby={error ? authErrorId : undefined} autoComplete="new-password" required minLength={passwordMinLength} maxLength={passwordMaxLength} />
          </label>}
          {error && <p role="alert" id={authErrorId}>{error}</p>}
          <Button type="submit" disabled={auth.isPending}>{auth.isPending ? 'Aguarde…' : title}</Button>
        </form>}
        {(!realPasswordAuth || realSocialAuth) && <div className="social-auth" aria-label="Acesso com Google e Facebook">
          {!googleOnlyAuth && <p>Ou continue com</p>}
          {([
            { provider: 'google', label: 'Google', icon: 'G' },
            { provider: 'facebook', label: 'Facebook', icon: 'f' },
          ] as const).filter(({ provider }) => !googleOnlyAuth || provider === 'google').map(({ provider, label, icon }) => (
            <button key={provider} type="button" className={`social-button social-${provider}`} disabled={auth.isPending} onClick={() => {
              setValidation('')
              auth.mutate(provider)
            }}>{provider === 'google'
              ? <img src="/google-sign-in.svg" alt="" width="32" height="32" />
              : <span aria-hidden="true">{icon}</span>}Continuar com {label}</button>
          ))}
          {!realSocialAuth && <small>Os provedores usam contas simuladas neste desafio.</small>}
        </div>}
        {!googleOnlyAuth && <p className="auth-switch">{registration ? 'Já tem uma conta? ' : 'Novo na Kurio? '}<Link to={registration ? '/login' : '/cadastro'} search={{ next }}>{registration ? 'Entre' : 'Crie uma conta'}</Link></p>}
      </section>
    </main>
    </>
  )
}

export function EmailVerificationPage({ id, next }: { id: string; next?: string }) {
  const navigate = useNavigate()
  const [showInbox, setShowInbox] = useState(false)
  const [notice, setNotice] = useState('')
  const endpoint = `/api/auth/confirmation/${encodeURIComponent(id)}`
  const inbox = useQuery({
    queryKey: ['confirmation', id],
    queryFn: async ({ signal }) => (await axios.get<VerificationMessage>(`${endpoint}/inbox`, { signal })).data,
    retry: false,
  })
  const action = useMutation({
    mutationFn: async (code: string | undefined) => {
      if (code === undefined) {
        await axios.post(`${endpoint}/resend`)
        await inbox.refetch()
        setNotice('Novo código disponível na caixa de entrada.')
        return
      }
      await axios.post(endpoint, { code })
      await navigate({ to: '/login', search: { next, registered: true }, replace: true })
    },
  })
  const error = axios.isAxiosError<{ message?: string }>(action.error)
    ? action.error.response?.data?.message ?? 'Não foi possível confirmar o e-mail.'
    : 'Não foi possível confirmar o e-mail.'

  return (
    <main id="main-content" tabIndex={-1} className="auth-page verification-page">
      <section className="panel auth-panel">
        <h1>Confirme seu e-mail</h1>
        {inbox.isPending && <p role="status">Carregando confirmação…</p>}
        {inbox.isError && <p role="alert">Nenhuma confirmação pendente.</p>}
        {inbox.data && (
          <>
            <p>Digite o código de seis dígitos para confirmar <strong>{inbox.data.email}</strong>.</p>
            <form onSubmit={(event) => {
              event.preventDefault()
              setNotice('')
              action.mutate(String(new FormData(event.currentTarget).get('code') ?? '').trim())
            }}>
              <label className="field">Código de confirmação
                <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
              </label>
              <button className="button" disabled={action.isPending}>Confirmar e-mail</button>
            </form>
            <div className="verification-actions">
              <button type="button" className="text-button" aria-expanded={showInbox} onClick={() => setShowInbox(!showInbox)}>
                {showInbox ? 'Ocultar caixa de entrada' : 'Abrir caixa de entrada simulada'}
              </button>
              <button type="button" className="text-button" disabled={action.isPending} onClick={() => {
                setNotice('')
                action.mutate(undefined)
              }}>Reenviar código</button>
            </div>
            {showInbox && <p className="verification-inbox">Código recebido: <strong data-testid="email-code">{inbox.data.code}</strong>. Válido por 10 minutos.</p>}
            {notice && <p role="status">{notice}</p>}
          </>
        )}
        {action.isError && <p role="alert">{error}</p>}
        <Link to="/login" search={{ next }}>Voltar ao login</Link>
      </section>
    </main>
  )
}

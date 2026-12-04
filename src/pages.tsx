import { useMutation, useQuery } from '@tanstack/react-query'
import { Link, Outlet, useLocation, useNavigate } from '@tanstack/react-router'
import axios from 'axios'
import { useEffect, useState, type FormEvent, type HTMLInputTypeAttribute, type ReactNode } from 'react'
import { Catalog, type Nft } from './catalog'
import { clearSession, readSession, saveSession, type AuthResult, type SocialProvider, type VerificationMessage } from './session'
import { authenticateWithPassword, realPasswordAuth, realSocialAuth, signOutSocialUser, startSocialSignIn, takeSocialError } from './social-auth'

export function StoreLayout() {
  const navigate = useNavigate()
  const path = useLocation({ select: (location) => location.pathname })
  const user = readSession()
  const logout = useMutation({
    mutationFn: async () => {
      await signOutSocialUser()
      clearSession()
      await navigate({ to: '/', search: { search: '' }, replace: true })
    },
  })
  const auth = path === '/login' || path === '/cadastro' || path.startsWith('/confirmar-email/')
  const standalone = path === '/confirmacao'
  const account = path === '/perfil' || path === '/carteiras'
  return (
    <div className={auth ? 'auth-layout' : undefined}>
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
  const navigate = useNavigate()
  const path = useLocation({ select: (location) => location.pathname })
  const nft = useQuery({
    queryKey: ['nft', id],
    queryFn: async ({ signal }) => (await axios.get<Nft>(`/api/nfts/${encodeURIComponent(id)}`, { signal })).data,
    retry: false,
  })
  const [quantity, setQuantity] = useState(1)
  const [added, setAdded] = useState(false)

  if (nft.isPending) return <main><p role="status">Carregando NFT…</p></main>
  if (nft.isError) return <main><h1>{axios.isAxiosError(nft.error) && nft.error.response?.status === 404 ? 'NFT não encontrado' : 'Não foi possível carregar o NFT'}</h1></main>

  const item = nft.data
  return (
    <main>
      <p className="breadcrumb"><Link to="/" search={{ search: '' }}>Início</Link> / Mercado</p>
      <div className="page-grid">
        <div className="detail-gallery">
          <div className="artwork-mat"><img className="artwork" src={item.image} alt={item.name} /></div>
        </div>
        <section>
          <p className="eyebrow">{item.collection}</p>
          <h1>{item.name}</h1>
          <p className="price">{item.price} ETH</p>
          <h2>Sobre este NFT</h2>
          <p className="muted">Um colecionável digital da Kurio Editions, com arte desbloqueável e acesso para colecionadores.</p>
          <p className="eyebrow">Edição: 1/50</p>
          <label className="field">Quantidade
            <input type="number" min="1" max="10" value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} />
          </label>
          <button className="button" disabled={!Number.isInteger(quantity) || quantity < 1 || quantity > 10} onClick={() => {
            if (!readSession()) {
              void navigate({ to: '/login', search: { next: path } })
              return
            }
            const cart = readCart()
            const previous = cart.find((entry) => entry.id === item.id)
            if (previous) previous.quantity = Math.min(10, previous.quantity + quantity)
            else cart.push({ ...item, quantity })
            writeCart(cart)
            setAdded(true)
          }}>Adicionar ao carrinho</button>
          {added && <p role="status">NFT adicionado. <Link to="/carrinho">Ver carrinho</Link></p>}
        </section>
      </div>
      <section className="detail-notes"><h2>Detalhes do NFT</h2><p>{item.name} faz parte da coleção {item.collection}.</p></section>
      <RelatedItems title="Mais desta coleção" excludedId={id} />
    </main>
  )
}

interface CartItem extends Nft { quantity: number }
const cartKey = 'kurio-cart-preview'

function readCart(): CartItem[] {
  const user = readSession()
  if (!user) return []
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(`${cartKey}:${user.id}`) ?? '[]')
    return Array.isArray(stored) ? stored : []
  } catch {
    return []
  }
}

function writeCart(cart: CartItem[]) {
  const user = readSession()
  if (user) localStorage.setItem(`${cartKey}:${user.id}`, JSON.stringify(cart))
}

function totalEth(cart: CartItem[]) {
  const scale = 10n ** 18n
  const sum = cart.reduce((total, { price, quantity }) => {
    const [whole, fractional = ''] = price.split('.')
    return total + (BigInt(whole) * scale + BigInt(fractional.padEnd(18, '0'))) * BigInt(quantity)
  }, 0n)
  const fraction = (sum % scale).toString().padStart(18, '0').replace(/0+$/, '')
  return fraction ? `${sum / scale}.${fraction}` : String(sum / scale)
}

export function CartPage() {
  const [cart, setCart] = useState(readCart)
  function changeQuantity(id: string, quantity: number) {
    const next = quantity === 0
      ? cart.filter((entry) => entry.id !== id)
      : cart.map((entry) => entry.id === id ? { ...entry, quantity } : entry)
    writeCart(next)
    setCart(next)
  }

  return (
    <main>
      <p className="breadcrumb"><Link to="/" search={{ search: '' }}>Início</Link> / Mercado / Carrinho</p>
      <h1 className="mobile-page-title">Carrinho de NFTs</h1>
      <div className="checkout-grid">
        <section className="panel" aria-label="Itens do carrinho">
          {cart.length === 0 && <p>Seu carrinho está vazio.</p>}
          {cart.map((entry) => (
            <article className="cart-row" key={entry.id}>
              <div className="cart-item">
                {entry.image && <img src={entry.image} alt="" />}
                <div><h2>{entry.name}</h2><p>{entry.price} ETH</p></div>
              </div>
              <label className="field">Quantidade
                <select value={entry.quantity} onChange={(event) => changeQuantity(entry.id, Number(event.target.value))}>
                  {Array.from({ length: 10 }, (_, index) => index + 1).map((quantity) => <option key={quantity}>{quantity}</option>)}
                </select>
              </label>
              <button type="button" className="text-button" onClick={() => changeQuantity(entry.id, 0)}>Remover</button>
            </article>
          ))}
        </section>
        <aside className="panel">
          <h2>Resumo da carteira</h2>
          <p className="summary-total"><span>Subtotal</span><strong>{totalEth(cart)} ETH</strong></p>
          {cart.length > 0
            ? <Link className="button" to="/pagamento">Ir para pagamento</Link>
            : <Link className="button" to="/" search={{ search: '' }}>Explorar NFTs</Link>}
        </aside>
      </div>
      <RelatedItems title="Colecionadores também viram" />
    </main>
  )
}

function RelatedItems({ title, excludedId }: { title: string; excludedId?: string }) {
  const items = useQuery({
    queryKey: ['catalog', ''],
    queryFn: async ({ signal }) => (await axios.get<Nft[]>('/api/nfts', { signal })).data,
  })
  if (!items.data?.length) return null
  return (
    <section className="related-items">
      <h2>{title}</h2>
      <ul className="nft-grid">
        {items.data.filter((item) => item.id !== excludedId).slice(-5).map((item) => (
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

function Field({ label, type = 'text', placeholder }: { label: string; type?: HTMLInputTypeAttribute; placeholder?: string }) {
  return <label className="field">{label}<input type={type} placeholder={placeholder} /></label>
}

function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <main className="account-grid">
      <aside className="panel account-menu">
        <h2>Meu perfil</h2>
        <Link to="/perfil">Dados do perfil</Link>
        <Link to="/carteiras">Carteiras</Link>
      </aside>
      <section>{children}</section>
    </main>
  )
}

export function AuthPage({ registration = false, next, registered }: {
  registration?: boolean
  next?: string
  registered?: boolean
}) {
  const navigate = useNavigate()
  const [validation, setValidation] = useState('')
  const [status, setStatus] = useState('')
  useEffect(() => {
    const message = takeSocialError()
    if (message) setValidation(message)
  }, [])
  const auth = useMutation({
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
        saveSession(result.user)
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
    <div className="auth-backdrop" inert><Catalog search="" onSearch={() => {}} /></div>
    <main className="auth-page">
      <section className="panel auth-panel">
        <Link className="auth-close" to="/" search={{ search: '' }} aria-label="Fechar">×</Link>
        <Link className="auth-wordmark wordmark" to="/" search={{ search: '' }}>KURIO</Link>
        <nav className="auth-tabs" aria-label="Acesso à conta">
          <Link to="/login" search={{ next }}>Entrar</Link>
          <Link to="/cadastro" search={{ next }}>Criar conta</Link>
        </nav>
        <h1>{title}</h1>
        {registered && <p role="status">E-mail confirmado. Entre com seu e-mail e senha.</p>}
        {status && <p role="status">{status}</p>}
        <form onSubmit={submit}>
          {registration && <label className="field">Nome de usuário
            <input name="username" autoComplete="nickname" required minLength={2} />
          </label>}
          <label className="field">E-mail
            <input name="email" type="email" autoComplete="username" placeholder="Digite seu e-mail" required />
          </label>
          <label className="field">Senha
            <input name="password" type="password" autoComplete={registration ? 'new-password' : 'current-password'} required minLength={registration ? 8 : undefined} />
          </label>
          {registration && <label className="field">Confirmar senha
            <input name="confirmation" type="password" autoComplete="new-password" required />
          </label>}
          {error && <p role="alert">{error}</p>}
          <button className="button" type="submit" disabled={auth.isPending}>{auth.isPending ? 'Aguarde…' : title}</button>
        </form>
        {(!realPasswordAuth || realSocialAuth) && <div className="social-auth" aria-label="Acesso com Google e Facebook">
          <p>Ou continue com</p>
          {([
            { provider: 'google', label: 'Google', icon: 'G' },
            { provider: 'facebook', label: 'Facebook', icon: 'f' },
          ] as const).map(({ provider, label, icon }) => (
            <button key={provider} type="button" className={`social-button social-${provider}`} disabled={auth.isPending} onClick={() => {
              setValidation('')
              auth.mutate(provider)
            }}>{provider === 'google'
              ? <img src="/google-sign-in.svg" alt="" width="32" height="32" />
              : <span aria-hidden="true">{icon}</span>}Continuar com {label}</button>
          ))}
          {!realSocialAuth && <small>Os provedores usam contas simuladas neste desafio.</small>}
        </div>}
        <p className="auth-switch">{registration ? 'Já tem uma conta? ' : 'Novo na Kurio? '}<Link to={registration ? '/login' : '/cadastro'} search={{ next }}>{registration ? 'Entre' : 'Crie uma conta'}</Link></p>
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
    <main className="auth-page verification-page">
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

export function PaymentPage() {
  const user = readSession()
  const cart = readCart()
  return (
    <main>
      <p className="breadcrumb"><Link to="/" search={{ search: '' }}>Início</Link> / Mercado / Pagamento</p>
      <h1>Pagamento</h1>
      <div className="checkout-grid payment-grid">
        <section className="panel">
          <h2>Perfil do colecionador</h2>
          <div className="form-grid">
            <Field label="Nome de exibição" />
            <label className="field">Nome de usuário
              <input value={user?.username ?? ''} readOnly />
            </label>
            <NetworkField /><Field label="Nome do perfil" />
            <Field label="Endereço da carteira" placeholder="Endereço 0x da carteira" />
            <Field label="Carteira secundária (opcional)" />
            <Field label="Tipo de carteira" /><Field label="Código de indicação" />
            <Field label="E-mail" type="email" /><Field label="Nome ENS" />
            <label className="field">Observação do colecionador (opcional)<textarea rows={4} /></label>
          </div>
        </section>
        <aside className="panel">
          <h2>Seus NFTs</h2>
          {cart.map((item) => (
            <div key={item.id} className="cart-item">{item.image && <img src={item.image} alt="" />}<span>{item.name} (× {item.quantity})</span></div>
          ))}
          <p className="summary-total"><span>Subtotal</span><strong>{totalEth(cart)} ETH</strong></p>
          <h2>Carteira e rede</h2>
          <Link to="/carteiras">Gerenciar carteiras</Link>
          {['WalletConnect', 'MetaMask', 'Coinbase Wallet'].map((wallet) => (
            <label className="wallet-option" key={wallet}><input type="radio" name="payment-wallet" value={wallet} /> {wallet}</label>
          ))}
          <button className="button" disabled>Confirmar compra</button>
        </aside>
      </div>
    </main>
  )
}

export function ConfirmationPage() {
  return (
    <main className="receipt-page">
      <section className="panel receipt-panel">
        <Link className="auth-close" to="/" search={{ search: '' }} aria-label="Fechar">×</Link>
        <h1>Confirmação de pedido</h1>
        <p>Nenhum pedido confirmado.</p>
        <Link className="button" to="/" search={{ search: '' }}>Voltar ao início</Link>
      </section>
    </main>
  )
}

export function ProfilePage() {
  return (
    <AccountLayout>
      <h1>Perfil do colecionador</h1>
      <div className="form-grid">
        <Field label="Nome de exibição" /><Field label="Nome de usuário" />
        <Field label="E-mail" type="email" /><Field label="Nome ENS" />
        <Field label="Apelido da carteira" /><Field label="Avatar" type="file" />
      </div>
      <h2>Alterar senha</h2>
      <Field label="Senha atual" type="password" />
      <Field label="Nova senha" type="password" />
      <Field label="Confirmar nova senha" type="password" />
      <button className="button" disabled>Salvar alterações</button>
    </AccountLayout>
  )
}

export function WalletsPage() {
  return (
    <AccountLayout>
      <h1>Carteiras</h1>
      <h2>Carteira principal</h2>
      <p className="muted">Estas carteiras ficam disponíveis no pagamento e para receber NFTs comprados.</p>
      <div className="form-grid">
        <Field label="Nome de exibição" /><Field label="Apelido da carteira" />
        <NetworkField /><Field label="Nome do perfil" />
        <Field label="Endereço da carteira" /><Field label="ENS ou carteira secundária (opcional)" />
        <Field label="Tipo de carteira" /><Field label="Código de indicação" />
        <Field label="E-mail" type="email" /><Field label="Nome ENS" />
      </div>
      <button className="button" disabled>Salvar carteira</button>
      <h2 className="mt-8">Carteira secundária</h2>
      <p className="muted">Você ainda não adicionou uma carteira secundária.</p>
    </AccountLayout>
  )
}

function NetworkField() {
  return <label className="field">Rede
    <select defaultValue="">
      <option value="" disabled>Selecione uma rede</option>
      <option>Ethereum</option><option>Polygon</option><option>Solana</option>
    </select>
  </label>
}

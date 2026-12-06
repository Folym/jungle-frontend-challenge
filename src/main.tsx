import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRootRoute, createRoute, createRouter, defaultParseSearch, Link, redirect, RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Catalog } from './catalog'
import { parseCatalogSearch } from './market'
import { AuthPage, CartPage, DetailPage, EmailVerificationPage, StoreLayout } from './pages'
import { authSearch, clearSession, googleOnlyAuth, readMockSession, readSession, sessionEndReason, subscribeSession } from './session'
import { useSession, validateSession } from './account-api'
import { ProfilePage, WalletsPage } from './account-pages'
import { ConfirmationPage, PaymentPage } from './checkout-pages'
import { initializeSocialAuth, realPasswordAuth } from './social-auth'
import { RealtimeProvider } from './realtime'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-700.css'
import './styles.css'

const rootRoute = createRootRoute({
  component: StoreLayout,
  notFoundComponent: () => (
    <main id="main-content" tabIndex={-1}>
      <h1>Página não encontrada</h1>
      <Link to="/" search={{ search: '' }}>Voltar ao início</Link>
    </main>
  ),
})

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  validateSearch: parseCatalogSearch,
  component: function CatalogRoute() {
    const filters = indexRoute.useSearch()
    const navigate = indexRoute.useNavigate()
    return <Catalog filters={filters} onChange={(changes) => void navigate({ search: (previous) => ({ ...previous, page: undefined, ...changes }) })} />
  },
})

const detailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/nft/$id',
  component: function NftRoute() {
    const { id } = detailRoute.useParams()
    const userId = useSession()?.id
    return <DetailPage key={id + ':' + (userId ?? 'guest')} id={id} />
  },
})
async function requireSession({ location }: { location: { pathname: string; searchStr: string } }) {
  const hadSession = Boolean(readSession())
  if (await validateSession()) return
  const reason = hadSession ? sessionEndReason() : undefined
  throw redirect({
    to: '/login',
    search: { next: location.pathname + location.searchStr, expired: reason === 'expired' || undefined, loggedOut: reason === 'logout' || undefined },
  })
}

const cartRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/carrinho',
  component: function CartRoute() {
    const userId = useSession()?.id
    return <CartPage key={userId ?? 'guest'} />
  },
})
const paymentRoute = createRoute({ getParentRoute: () => rootRoute, path: '/pagamento', beforeLoad: requireSession, component: PaymentPage })
const confirmationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/confirmacao',
  validateSearch: (search: Record<string, unknown>): { pedido?: string } => ({
    pedido: typeof search.pedido === 'string' && /^[a-f0-9-]{36}$/.test(search.pedido) ? search.pedido : undefined,
  }),
  beforeLoad: requireSession,
  component: function OrderRoute() {
    return <ConfirmationPage orderId={confirmationRoute.useSearch().pedido} />
  },
})
const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  validateSearch: authSearch,
  component: function LoginRoute() {
    const { next, registered, expired, loggedOut } = loginRoute.useSearch()
    return <AuthPage next={next} registered={registered} expired={expired} loggedOut={loggedOut} />
  },
})
const registrationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/cadastro',
  validateSearch: authSearch,
  beforeLoad: ({ search }) => {
    if (googleOnlyAuth) throw redirect({ to: '/login', search: { next: search.next } })
  },
  component: function RegistrationRoute() {
    return <AuthPage registration next={registrationRoute.useSearch().next} />
  },
})
const emailVerificationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/confirmar-email/$id',
  validateSearch: authSearch,
  beforeLoad: ({ search }) => {
    if (realPasswordAuth || googleOnlyAuth) throw redirect({ to: '/login', search: { next: search.next } })
  },
  component: function EmailVerificationRoute() {
    const { id } = emailVerificationRoute.useParams()
    const { next } = emailVerificationRoute.useSearch()
    return <EmailVerificationPage key={id} id={id} next={next} />
  },
})
const profileRoute = createRoute({ getParentRoute: () => rootRoute, path: '/perfil', beforeLoad: requireSession, component: ProfilePage })
const walletsRoute = createRoute({ getParentRoute: () => rootRoute, path: '/carteiras', beforeLoad: requireSession, component: WalletsPage })

const router = createRouter({
  parseSearch: (query) => {
    const parsed = defaultParseSearch(query) as Record<string, unknown>
    const terms = new URLSearchParams(query).getAll('search')
    if (terms.length === 1 && typeof parsed.search !== 'string') parsed.search = terms[0]
    return parsed
  },
  routeTree: rootRoute.addChildren([
    indexRoute, detailRoute, cartRoute, paymentRoute, confirmationRoute,
    loginRoute, registrationRoute, emailVerificationRoute, profileRoute, walletsRoute,
  ]),
})
const queryClient = new QueryClient()
const privateQueries = new Set(['cart', 'profile', 'wallets', 'favorites', 'quote', 'order', 'order-recovery'])
const privateRoutes = new Set(['/pagamento', '/perfil', '/carteiras', '/confirmacao'])
let previousUser = readSession()?.id
let expiryTimer: number | undefined

function synchronizeSession() {
  const userId = readSession()?.id
  if (previousUser && previousUser !== userId) {
    const oldUser = previousUser
    const filters = { predicate: ({ queryKey }: { queryKey: readonly unknown[] }) =>
      privateQueries.has(String(queryKey[0])) && queryKey[1] === oldUser }
    void queryClient.cancelQueries(filters)
    queryClient.removeQueries(filters)
    const mutations = queryClient.getMutationCache()
    for (const mutation of mutations.findAll({ mutationKey: ['private', oldUser] })) mutations.remove(mutation)
    const next = router.state.location.pathname.replace(/\/+$/, '')
    if (!userId && privateRoutes.has(next)) {
      const reason = sessionEndReason()
      void router.navigate({
        to: '/login',
        search: {
          next: next + router.state.location.searchStr,
          expired: reason === 'expired' || undefined,
          loggedOut: reason === 'logout' || undefined,
        },
        replace: true,
      })
    }
  }
  previousUser = userId
  scheduleSessionExpiry()
}

function checkSession() {
  const session = readMockSession()
  if (!session) return
  void validateSession().catch(() => {
    if (Date.now() >= session.expiresAt && readMockSession()?.token === session.token) clearSession('expired')
  }).finally(scheduleSessionExpiry)
}

function scheduleSessionExpiry() {
  window.clearTimeout(expiryTimer)
  const session = readMockSession()
  if (session) expiryTimer = window.setTimeout(checkSession, Math.max(25, session.expiresAt - Date.now()))
}

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

const container = document.getElementById('root')
if (!container) throw new Error('Elemento raiz ausente')

async function start(element: HTMLElement) {
  if (!(await initializeSocialAuth())) return
  if (import.meta.env.VITE_ENABLE_MOCKS !== 'false') {
    const { worker } = await import('./mocks/worker')
    await worker.start()
  }

  // Engine.IO reads the WebSocket constructor when its module loads.
  const createSocket = import.meta.env.VITE_ENABLE_MOCKS !== 'false' || import.meta.env.VITE_SOCKET_URL
    ? (await import('socket.io-client')).io
    : undefined

  synchronizeSession()
  subscribeSession(synchronizeSession)
  window.addEventListener('focus', checkSession)
  createRoot(element).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RealtimeProvider createSocket={createSocket}>
          <RouterProvider router={router} />
        </RealtimeProvider>
      </QueryClientProvider>
    </StrictMode>,
  )
}

void start(container).catch((error: unknown) => {
  console.error(error)
  container.setAttribute('role', 'alert')
  container.textContent = 'Não foi possível iniciar o marketplace.'
})

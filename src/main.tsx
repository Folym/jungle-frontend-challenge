import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRootRoute, createRoute, createRouter, Link, redirect, RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Catalog } from './catalog'
import { AuthPage, CartPage, ConfirmationPage, DetailPage, EmailVerificationPage, PaymentPage, ProfilePage, StoreLayout, WalletsPage } from './pages'
import { authSearch, readSession } from './session'
import { initializeSocialAuth, realPasswordAuth } from './social-auth'
import './styles.css'

const rootRoute = createRootRoute({
  component: StoreLayout,
  notFoundComponent: () => (
    <main>
      <h1>Página não encontrada</h1>
      <Link to="/" search={{ search: '' }}>Voltar ao início</Link>
    </main>
  ),
})

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  validateSearch: (params: Record<string, unknown>) => ({
    search: typeof params.search === 'string' ? params.search : '',
  }),
  component: function CatalogRoute() {
    const { search } = indexRoute.useSearch()
    const navigate = indexRoute.useNavigate()
    return <Catalog search={search} onSearch={(value) => void navigate({ search: { search: value }, replace: true })} />
  },
})

const detailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/nft/$id',
  component: function NftRoute() {
    const { id } = detailRoute.useParams()
    return <DetailPage key={id} id={id} />
  },
})
function requireSession({ location }: { location: { pathname: string } }) {
  if (!readSession()) throw redirect({ to: '/login', search: { next: location.pathname } })
}

const cartRoute = createRoute({ getParentRoute: () => rootRoute, path: '/carrinho', beforeLoad: requireSession, component: CartPage })
const paymentRoute = createRoute({ getParentRoute: () => rootRoute, path: '/pagamento', beforeLoad: requireSession, component: PaymentPage })
const confirmationRoute = createRoute({ getParentRoute: () => rootRoute, path: '/confirmacao', component: ConfirmationPage })
const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  validateSearch: authSearch,
  component: function LoginRoute() {
    const { next, registered } = loginRoute.useSearch()
    return <AuthPage next={next} registered={registered} />
  },
})
const registrationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/cadastro',
  validateSearch: authSearch,
  component: function RegistrationRoute() {
    return <AuthPage registration next={registrationRoute.useSearch().next} />
  },
})
const emailVerificationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/confirmar-email/$id',
  validateSearch: authSearch,
  beforeLoad: ({ search }) => {
    if (realPasswordAuth) throw redirect({ to: '/login', search: { next: search.next } })
  },
  component: function EmailVerificationRoute() {
    const { id } = emailVerificationRoute.useParams()
    const { next } = emailVerificationRoute.useSearch()
    return <EmailVerificationPage key={id} id={id} next={next} />
  },
})
const profileRoute = createRoute({ getParentRoute: () => rootRoute, path: '/perfil', component: ProfilePage })
const walletsRoute = createRoute({ getParentRoute: () => rootRoute, path: '/carteiras', component: WalletsPage })

const router = createRouter({
  routeTree: rootRoute.addChildren([
    indexRoute, detailRoute, cartRoute, paymentRoute, confirmationRoute,
    loginRoute, registrationRoute, emailVerificationRoute, profileRoute, walletsRoute,
  ]),
})
const queryClient = new QueryClient()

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

  createRoot(element).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  )
}

void start(container).catch((error: unknown) => {
  console.error(error)
  container.setAttribute('role', 'alert')
  container.textContent = 'Não foi possível iniciar o marketplace.'
})

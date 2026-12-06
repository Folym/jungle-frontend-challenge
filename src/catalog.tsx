import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import axios from 'axios'
import { useId } from 'react'
import { Button } from './components/ui/button'
import { Input } from './components/ui/input'
import { Skeleton } from './components/ui/skeleton'
import type { CatalogResult, CatalogSearch } from './market'

export function Catalog({ filters, onChange, decorative = false }: {
  filters: CatalogSearch; onChange: (changes: CatalogSearch) => void; decorative?: boolean
}) {
  const searchId = useId()
  const catalog = useQuery({
    queryKey: ['catalog', filters],
    retry: false,
    queryFn: async ({ signal }) => {
      const { data } = await axios.get<CatalogResult>('/api/nfts', { params: filters, signal, timeout: 2400 })
      return data
    },
  })
  const result = catalog.data
  const art = '/nfts/emerald.jpg'
  const renderSearch = (variant: 'mobile' | 'desktop') => (
    <div className={`catalog-search-${variant}`}>
      <label htmlFor={`${searchId}-${variant}`} className={variant === 'mobile' ? 'sr-only' : undefined}>Buscar NFTs</label>
      <Input
        id={`${searchId}-${variant}`}
        className="market-search"
        value={filters.search ?? ''}
        onChange={(event) => onChange({ search: event.target.value || undefined })}
        type="search"
        placeholder="Explorar coleções"
      />
    </div>
  )

  return (
    <main className="market-home" id={decorative ? undefined : 'main-content'} tabIndex={decorative ? undefined : -1}>
      {renderSearch('mobile')}
      <section className="market-hero page-grid">
        <div>
          <p className="hero-kicker">Bem-vindo à Kurio</p>
          <h1>Seja dono do futuro<br /> da arte digital</h1>
          <p>Descubra NFTs selecionados de criadores emergentes e consagrados. Colecione arte digital rara, apoie artistas e tenha uma parte da cultura da internet.</p>
          <a className="button" href="#catalog-title">Explorar</a>
        </div>
        <img className="artwork" src={art} alt="Emerald Ape com óculos redondos e jaqueta verde" />
      </section>
      <div className="market-grid">
        <aside className="market-sidebar" aria-label="Filtros do catálogo">
          <div className="panel catalog-filters">
            <label className="field">Coleção
              <select value={filters.collection ?? ''} onChange={(event) => onChange({ collection: event.target.value || undefined })}>
                <option value="">Todas</option>
                {['Arte digital', 'Música', 'Arte 3D', 'Colecionáveis'].map((collection) => <option key={collection}>{collection}</option>)}
              </select>
            </label>
            <label className="catalog-availability">
              <input type="checkbox" checked={filters.available ?? false} onChange={(event) => onChange({ available: event.target.checked || undefined })} />
              Somente disponíveis
            </label>
          </div>
          <div className="panel featured-nft">
            <h2>NFT em destaque</h2>
            <p>Oferta limitada</p>
            <Link to="/nft/$id" params={{ id: 'lua' }}>
              <img className="artwork" src="/nfts/sage.jpg" alt="Sage Nomad" loading="lazy" />
            </Link>
          </div>
        </aside>
        <section aria-labelledby="catalog-title">
          <h2 id="catalog-title" className="catalog-title">Todos os NFTs</h2>
          {renderSearch('desktop')}
          <div className="catalog-controls">
            <label className="field">Ordenar por
              <select value={filters.sort ?? ''} onChange={(event) => {
                const value = event.target.value
                onChange({ sort: value === 'price-asc' || value === 'price-desc' ? value : undefined })
              }}>
                <option value="">Destaques</option>
                <option value="price-asc">Menor preço</option>
                <option value="price-desc">Maior preço</option>
              </select>
            </label>
          </div>
          {catalog.isFetching && !catalog.isPending && <p role="status">Atualizando catálogo…</p>}
          {catalog.isPending && (
            <div role="status">
              <span className="sr-only">Carregando NFTs</span>
              <div className="nft-grid">
                {Array.from({ length: 6 }, (_, index) => (
                  <div key={index} className="catalog-card">
                    <div className="artwork-mat"><Skeleton className="artwork" /></div>
                    <Skeleton className="h-4 w-4/5" />
                    <Skeleton className="h-4 w-1/3" />
                  </div>
                ))}
              </div>
            </div>
          )}
          {catalog.isError && (
            <div role="alert" className="mt-6">
              <p>Não foi possível carregar o catálogo.</p>
              <Button variant="ghost" className="mt-2 underline" onClick={() => void catalog.refetch()}>Tentar novamente</Button>
            </div>
          )}
          {catalog.data?.items.length === 0 && <p role="status" className="mt-6">Nenhum NFT encontrado.</p>}
          {catalog.data && catalog.data.items.length > 0 && (
            <ul className="nft-grid">
              {catalog.data.items.map((nft) => (
                <li key={nft.id}>
                  <Link className="catalog-card" to="/nft/$id" params={{ id: nft.id }}>
                    <div className="artwork-mat"><img className="artwork" src={nft.image} alt="" loading="lazy" /></div>
                    <h3>{nft.name}</h3>
                    <p className="price">{nft.price} ETH</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {result && result.pages > 1 && (
            <nav className="catalog-pagination" aria-label="Paginação do catálogo">
              <button type="button" disabled={result.page === 1} onClick={() => onChange({ page: result.page - 1 })}>Anterior</button>
              <span>Página {result.page} de {result.pages}</span>
              <button type="button" disabled={result.page === result.pages} onClick={() => onChange({ page: result.page + 1 })}>Próxima</button>
            </nav>
          )}
        </section>
      </div>
      <div className="market-promos">
        <Link className="promo" to="/nft/$id" params={{ id: 'jade' }}>
          <img src={art} alt="" loading="lazy" />
          <div><h2>Lançamentos gênesis de edição limitada</h2><span className="button">Explorar →</span></div>
        </Link>
        <Link className="promo" to="/" hash="catalog-title" search={{ search: '' }}>
          <img src="/nfts/neon.jpg" alt="" loading="lazy" />
          <div><h2>Arte digital selecionada e muito mais</h2><span className="button">Explorar →</span></div>
        </Link>
      </div>
      <section className="journal">
        <h2>Diário da Cunhagem</h2>
        <p>Histórias, guias e insights para colecionadores sobre o universo da propriedade digital.</p>
        <div className="journal-grid">
          {[
            ['neon', 'Como funciona a propriedade de NFTs', 'Aprenda a colecionar, negociar e verificar ativos digitais.'],
            ['emerald', '10 artistas digitais para acompanhar', 'Conheça criadores que moldam a cultura digital.'],
            ['sage', 'Raridade, atributos e procedência', 'Entenda os atributos e a origem das peças da coleção.'],
            ['golden', 'Como proteger sua carteira', 'Proteja sua carteira, seus ativos e sua identidade.'],
          ].map(([image, title, description]) => (
            <article key={image}>
              <img src={`/nfts/${image}.jpg`} alt="" loading="lazy" />
              <h3>{title}</h3><p>{description}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  )
}

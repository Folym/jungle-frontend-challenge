import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import axios from 'axios'
import { useId } from 'react'

export interface Nft {
  id: string
  name: string
  collection: string
  price: string
  image: string
}

export function Catalog({ search, onSearch }: { search: string; onSearch: (value: string) => void }) {
  const searchId = useId()
  const catalog = useQuery({
    queryKey: ['catalog', search],
    queryFn: async ({ signal }) => {
      const { data } = await axios.get<Nft[]>('/api/nfts', { params: { search }, signal })
      return data
    },
  })
  const art = '/nfts/emerald.jpg'
  const renderSearch = (variant: 'mobile' | 'desktop') => (
    <div className={`catalog-search-${variant}`}>
      <label htmlFor={`${searchId}-${variant}`} className={variant === 'mobile' ? 'sr-only' : undefined}>Buscar NFTs</label>
      <input
        id={`${searchId}-${variant}`}
        className="market-search"
        value={search}
        onChange={(event) => onSearch(event.target.value)}
        type="search"
        placeholder="Explorar coleções"
      />
    </div>
  )

  return (
    <main className="market-home">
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
        <aside className="market-sidebar">
          <div className="panel">
            <h2>Coleções</h2>
            {['Arte digital', 'Fotografia', 'Música', 'Arte 3D', 'Colecionáveis', 'Generativa', 'Jogos', 'Assinaturas', 'Utilidade'].map((collection) => (
              <button className="collection-filter" key={collection} onClick={() => onSearch(search === collection ? '' : collection)} aria-pressed={search === collection}>{collection}</button>
            ))}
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
        {catalog.isPending && (
          <div role="status" className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <span className="sr-only">Carregando NFTs</span>
            {[1, 2, 3].map((item) => (
              <div key={item} aria-hidden="true" className="h-32 rounded-lg bg-stone-800 motion-safe:animate-pulse" />
            ))}
          </div>
        )}
        {catalog.isError && (
          <div role="alert" className="mt-6">
            <p>Não foi possível carregar o catálogo.</p>
            <button className="mt-2 underline" onClick={() => void catalog.refetch()}>Tentar novamente</button>
          </div>
        )}
        {catalog.data?.length === 0 && <p role="status" className="mt-6">Nenhum NFT encontrado.</p>}
        {catalog.data && catalog.data.length > 0 && (
          <ul className="nft-grid">
            {catalog.data.map((nft) => (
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

# Arquitetura da Kurio

## Interface e dados

O Vite serve a SPA em React e TypeScript. O TanStack Router resolve as rotas, valida os parâmetros de catálogo e consulta a API de sessão e direciona visitantes ao login ao abrir pagamento, perfil, carteiras ou confirmação. O destino de retorno é limitado às rotas internas previstas. O catálogo, o carrinho, o login e a confirmação de e-mail usam Axios para chamadas REST interceptadas pelo MSW no navegador.

O TanStack Query separa as consultas de catálogo pelos parâmetros da URL, detalhe por ID, carrinho por identidade e confirmação por ID. Perfil, carteiras e favoritos usam chaves com o ID da conta. Ao sair ou trocar de conta, consultas privadas são canceladas e removidas do cache, junto com as entradas de mutations da conta anterior. Axios recebe o sinal de cancelamento das consultas. Alterações de filtros, busca e ordenação voltam à primeira página, com cada estado navegável pelo histórico. O carrinho usa a resposta da API como referência. Alterações de quantidade e remoção atualizam o cache de forma otimista e restauram o estado anterior em caso de erro. As mutações do carrinho não são repetidas automaticamente. A confirmação de e-mail atualiza a caixa de entrada após reenvio do código.

## Contratos REST implementados

| Método e caminho | Entrada e resposta |
| --- | --- |
| `GET /api/nfts` | Aceita `search`, `collection`, `available`, `sort` (`price-asc` ou `price-desc`) e `page`. Retorna `{ items, page, pages }` com até seis NFTs e suas edições. Página acima do limite retorna a última página. |
| `GET /api/nfts/:id` | Retorna o NFT com IDs, rótulos e estoques das edições ou `404`. |
| `GET /api/cart` | Retorna `{ items, subtotal, adjusted }` do visitante ou usuário atual. Cada item identifica NFT, edição e quantidade. |
| `POST /api/cart/items` | Soma a quantidade informada em `{ nftId, editionId, quantity }` e retorna o carrinho atualizado. |
| `PATCH /api/cart/items/:nftId/:editionId` | Atualiza a quantidade do item existente e retorna o carrinho. |
| `DELETE /api/cart/items/:nftId/:editionId` | Remove a edição inteira e retorna o carrinho atualizado. |
| `POST /api/auth/register` | Recebe `username`, `email` e `password`. Retorna `201` com ID de confirmação, `400` para dados inválidos ou `409` para conflito. |
| `POST /api/auth/login` | Valida as credenciais. Retorna `{ user, token, expiresAt }` ou o ID de confirmação pendente. Credenciais incorretas retornam `401`. |
| `GET /api/auth/confirmation/:id/inbox` | Retorna destinatário, código e validade para a caixa de entrada simulada. |
| `POST /api/auth/confirmation/:id/resend` | Gera outro código para uma confirmação pendente. |
| `POST /api/auth/confirmation/:id` | Verifica o código e marca o e-mail como confirmado. Usa `400` para código inválido, `410` para expiração e `429` depois do limite de tentativas. |
| `POST /api/auth/social/:provider` | Inicia sessão com uma conta de demonstração do Google ou Facebook e retorna `{ user, token, expiresAt }`. O modo OAuth usa o SDK do Supabase e os provedores configurados. |
| `GET /api/auth/session` | Valida o token bearer e devolve o usuário atual e a expiração, ou `401`. |
| `POST /api/auth/logout` | Revoga o token informado e retorna `204`, inclusive ao repetir a chamada. |
| `GET /api/profile` e `PATCH /api/profile` | Consultam e editam o perfil da sessão atual. O PATCH aplica apenas os campos enviados ao registro mais recente da conta. Omissão de avatar preserva a imagem, e avatar nulo a remove. Aceita nome, nome de usuário, e-mail, ENS e avatar PNG, JPEG ou WebP de até 256 KiB. O formulário e o MSW conferem a assinatura e decodificam a imagem antes de aceitá-la. A consulta do perfil devolve avatar vazio quando a imagem salva em uma versão anterior é inválida. Contas de provedor conservam o e-mail do provedor. |
| `PATCH /api/profile/password` | Valida a senha atual e salva a nova derivação PBKDF2 com um salt novo. Contas de provedor recebem `403`. |
| `GET /api/wallets` e `PUT /api/wallets/:slot` | Consultam e gravam os slots `primary` e `secondary` da sessão atual. Aceitam apelido, Ethereum, Polygon ou Solana e endereço com formato correspondente. Endereços Solana precisam decodificar de Base58 para 32 bytes. Mesmo endereço na mesma rede em dois slots retorna `409`. |
| `GET /api/favorites`, `PUT /api/favorites/:nftId` e `DELETE /api/favorites/:nftId` | Consultam, adicionam e removem favoritos da sessão atual. Inclusão e remoção são idempotentes. |
| `POST /api/quote` | Recebe `{ coupon, network, walletSlot? }` e retorna itens, desconto, taxa e total em ETH. Cotações com carteira duram cinco minutos. Cupom inválido ou expirado retorna `422`. |
| `POST /api/checkout/connection` e `DELETE /api/checkout/connection` | Conectam ou desconectam uma carteira cadastrada no mock. A conexão exige rede correspondente e fica vinculada à sessão. |
| `POST /api/orders` | Recebe `{ quoteId, quoteRequest, collector }` e o cabeçalho `Idempotency-Key`. Uma nova chave válida retorna um pedido pendente. Repetir o mesmo conteúdo recupera o estado atual. Outra carga na mesma chave, cotação alterada ou estoque insuficiente retorna `409`. Uma conexão inválida retorna `422` com o código `WALLET_DISCONNECTED`, e o checkout volta a solicitar a conexão. |
| `GET /api/orders/:id`, `GET /api/orders/attempts/:key` e `GET /api/orders/pending` | Consultam o pedido da conta atual por ID, por chave ou recuperam um pedido pendente. Um pedido de outra conta retorna `404`. |

## Sessão, carrinho e valores

As contas simuladas são persistidas no navegador. O MSW deriva o hash da senha com PBKDF2 e salt individual. O código de confirmação tem validade de dez minutos e permite até cinco tentativas antes de exigir reenvio. O login simulado emite um token opaco de uma hora e guarda no navegador os dados que o MSW usa para validá-lo. A SPA envia o token bearer nas operações autenticadas, valida a sessão ao entrar em rotas privadas e verifica a expiração por temporizador. Um 401 para o token ativo encerra essa sessão. Ao expirar numa rota privada, o login recebe o caminho de retorno. O rascunho do pagamento fica por conta na aba atual. O logout explícito altera a versão do rascunho da conta em localStorage. As outras abas apagam versões antigas ao receber a alteração ou ao tentar restaurá-las depois. A sessão registra o motivo do encerramento para distinguir logout em outra aba de expiração no retorno ao login. Os dados já salvos da conta e do carrinho continuam persistidos. Favoritos exigem login e retomam o detalhe do NFT após autenticar. O cadastro e a nova senha exigem de 8 a 128 caracteres. Senhas anteriores maiores continuam válidas para entrar e podem ser trocadas. Alterar a senha mantém a sessão atual. O Supabase mantém as sessões de e-mail e senha e de OAuth quando esses modos estão habilitados. A confirmação por link e o retorno de OAuth usam PKCE em `/auth/callback`.

O MSW persiste o carrinho do visitante e os carrinhos das contas em chaves distintas. No primeiro acesso autenticado à API de carrinho, combina as linhas do visitante com as da conta por NFT e edição, respeita o estoque e esvazia o carrinho do visitante. Se o total ultrapassar o limite, ajusta a quantidade ao disponível e informa o ajuste na resposta. Carrinhos anteriores são migrados para a edição original ao primeiro acesso. Quantidades inválidas retornam 400, recursos inexistentes retornam 404 e quantidades acima do estoque retornam 409. O mock resolve os preços pelo catálogo e calcula o subtotal em ETH com 18 casas decimais usando BigInt. A cotação no carrinho estima a taxa para Ethereum. Antes de criar o pedido, o mock revalida o cupom, a rede, a carteira conectada, os preços e a disponibilidade.

## Pedidos e recuperação

O mock persiste o snapshot de itens, quantidades, preço unitário, taxas, desconto, total e carteira na criação. Ao observar o fim do processamento, o mock grava a confirmação ou a recusa como estado terminal. Consultas posteriores usam esse estado mesmo se o relógio voltar. Durante o estado pendente, o estoque fica reservado. A recusa libera o estoque; a confirmação mantém o consumo. Ao consultar o carrinho, o mock aplica as compras confirmadas uma vez por pedido e preserva linhas criadas depois do envio, incluindo uma edição removida e adicionada novamente. As operações de carrinho e criação usam o mesmo Web Lock quando disponível.

O cupom ativo fica na aba e pode ser removido mesmo quando uma nova cotação falha. O carrinho exibe desconto, taxa e total somente quando a consulta tem uma cotação válida. O cliente mantém a chave e o conteúdo da tentativa por conta na aba. Após timeout, consulta o pedido pela chave. Se precisar reenviar, reutiliza a mesma chave e os mesmos dados. O recibo usa o snapshot persistido, fica acessível por URL protegida e recebe mudanças do pedido por Socket.IO e consulta a API a cada segundo enquanto o pedido está pendente e o socket está indisponível.

## Tempo real

O cliente `socket.io-client` conecta por WebSocket no caminho `/kurio-realtime`. No modo simulado, o MSW intercepta a conexão e aplica o handshake e o heartbeat do Engine.IO 4, com frames Socket.IO de texto na namespace padrão. O cliente é carregado depois da inicialização do MSW, pois o Engine.IO captura o construtor de WebSocket ao importar seu módulo. O binding publicado tinha dependência declarada do MSW 2, enquanto a aplicação usa MSW 3.

`nft.updated` e `order.updated` transportam `{ id, resourceId, version }`. O mock grava o estado antes de publicar, e o cliente ignora versões duplicadas ou antigas. O preço e o estado do pedido chegam por consultas REST invalidadas pelo evento. Eventos de pedido só são enviados para a conta autenticada que possui o pedido. Uma troca de sessão fecha a conexão anterior e abre outra com a nova sessão.

Ao reconectar, o cliente revalida catálogo, detalhe, carrinho, cotação e pedidos ativos. A revisão do pagamento é descartada quando recebe evento de um de seus NFTs ou quando a conexão é restabelecida. A API revalida a cotação no envio. Durante indisponibilidade do socket, o recibo consulta a API periodicamente e recupera o resultado definitivo.

`POST /api/mock/realtime` permite gravar uma atualização de NFT, reproduzir um evento anterior, interromper o socket ou concluir um pedido pendente da conta autenticada para fins de teste. `POST /api/mock/network` configura uma condição de rede para a listagem. Esses controles existem apenas no worker simulado. Mudanças do catálogo e pedidos usam o armazenamento simulado já existente; a entrega entre abas é disparada pelo evento de armazenamento. O transporte simulado cobre WebSocket e eventos de texto, com suporte restrito à namespace padrão.

## Interface e acessibilidade

A interface usa componentes Button, Input, Skeleton e Dialog do shadcn/ui adaptados à paleta existente. A revisão de compra usa as primitivas Dialog do Radix para conter o foco, aceitar Escape e devolvê-lo ao botão de revisão. A ordem visual do formulário no mobile acompanha a ordem de navegação por teclado. O checkout associa mensagens de validação aos campos, e as rotas principais oferecem um atalho para o conteúdo.

A fonte IBM Plex Mono é empacotada localmente. Os skeletons do catálogo e do detalhe ocupam o espaço quadrado reservado às imagens. O carrinho reserva o espaço do resumo e das linhas enquanto carrega. A animação é desativada com `prefers-reduced-motion`.

## Limitações e desvios do Figma

- A comparação visual usa os PNGs exportados em `Arquivos/Desktop` (1440 px) e `Arquivos/Mobile` (414 px). Foram revisados os 15 quadros. Carrinho, detalhe, pagamento e autenticação receberam ajustes de composição. O detalhe oferece miniaturas da obra completa e de um recorte ampliado da mesma arte. Os filtros ficam na barra lateral no desktop e aparecem em linha no mobile. As carteiras cadastradas são selecionadas em cartões com controles de rádio. O catálogo e o detalhe usam os quatro assets disponíveis. A compra mantém a revisão acessível e usa dados reais do simulador. Perfil, carteiras e recibo mobile adaptam os quadros desktop.
- O pagamento usa as carteiras cadastradas e coleta os dados necessários para o pedido. A conexão, o pagamento e a referência de transação são simulados.
- A caixa de entrada é local e expõe o código apenas para exercitar o fluxo no mock. Ela não comprova acesso a uma caixa de e-mail externa.
- A conexão simulada usa WebSocket local interceptado. Long polling do Engine.IO, anexos binários e namespaces adicionais ficam fora do transporte do mock.
- O modo OAuth precisa de um projeto Supabase e de aplicativos dos provedores configurados. O modo simulado roda a partir de um checkout limpo sem essas credenciais. No modo Supabase, o mock usa a identidade já resolvida pelo SDK local, e-mail e senha continuam gerenciados pelo provedor. Sessões simuladas criadas antes do token exigem novo login.

# Jungle Gaming — Desafio Frontend

Kurio é um marketplace de NFTs em React e TypeScript para o desafio da Jungle Gaming. A versão atual cobre descoberta, carrinho e conta do colecionador, incluindo autenticação, perfil, carteiras e favoritos. O pagamento simulado gera pedidos e recibos. Alterações de preço, estoque e pedidos são recebidas por Socket.IO.

- [Aplicação publicada na Vercel](https://jungle-frontend-challenge-mu.vercel.app)
- [Enunciado oficial](https://github.com/junglegaming/frontend-challenge)
- [Layout de referência no Figma](https://www.figma.com/design/Ff0SksUi7UFtPWUO8kyNtw/Frontend-Challenge?node-id=0-1&p=f)
- [Arquitetura, contratos de API e limitações da versão](ARCHITECTURE.md)

## Como executar

Para rodar localmente, tenha Git, Node.js 24 e npm instalados. Se você já estiver na pasta do projeto, comece por `npm ci`.

```sh
git clone https://github.com/Folym/jungle-frontend-challenge.git
cd jungle-frontend-challenge
npm ci
npm run dev
```

Abra `http://localhost:5173` ou o endereço mostrado no terminal. Os dados, a autenticação e os pagamentos simulados já vêm ativos por padrão, sem precisar criar um arquivo `.env` ou configurar serviços externos. Para testar a compra, adicione um NFT ao carrinho e siga o [tutorial de uso](#tutorial-de-uso).

Para conferir o build de produção localmente, execute `npm run build` e depois `npm run preview`.

### Configuração

| Variável | Valor padrão | Uso |
| --- | --- | --- |
| `VITE_ENABLE_MOCKS` | `true` | Ativa os handlers MSW. Use `false` apenas quando houver uma API compatível. |
| `VITE_SOCIAL_AUTH` | `mock` | Use `google` para exigir login com Google ou `supabase` para oferecer Google e Facebook. |
| `VITE_PASSWORD_AUTH` | `mock` | Use `supabase` para ativar cadastro e login reais por e-mail e senha. |
| `VITE_SUPABASE_URL` | Vazio | URL pública do projeto Supabase. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Vazio | Chave pública do projeto Supabase. |

## Tutorial de uso

1. Na página inicial, busque por `Sage` ou combine coleção, disponibilidade e ordenação. Avance a página sem filtros e use Voltar e Avançar do navegador. Recarregue para conferir que a URL restaura os controles.
2. Como visitante, abra **Emerald Ape #042**, escolha a edição disponível e adicione o NFT. Em **Ver carrinho**, altere a quantidade e recarregue. Clique em **Ir para pagamento** para abrir o login.
3. Em **Crie uma conta**, use um nome, um e-mail fictício como `colecionador@example.com` e uma senha fictícia com pelo menos oito caracteres, como `kurio-local-123`. Abra a **caixa de entrada simulada** e confirme o código de seis dígitos.
4. Entre com as credenciais cadastradas. Ao retornar ao pagamento, confira que o carrinho do visitante foi incorporado ao da conta. Volte ao carrinho para alterar a quantidade ou remover um item.
5. Em **Carteiras**, cadastre um endereço fictício, como `0x1111111111111111111111111111111111111111` na rede Ethereum. Volte ao **Pagamento**, selecione a rede e a carteira cadastrada, conecte-a e preencha nome e e-mail. Use **Revisar pedido** e depois **Confirmar compra** para acompanhar o pedido e ver o recibo.
6. Use **Sair** no cabeçalho. Para exercitar outro caminho de autenticação, selecione **Continuar com Google** ou **Continuar com Facebook** no modo simulado.

No perfil, edite seus dados, escolha um avatar de até 256 KiB ou abra seus favoritos. No menu **Carteiras**, cadastre um endereço fictício para cada slot. A sessão simulada dura uma hora. Entre novamente após a expiração para retomar a rota privada e o carrinho.

Por padrão, os botões Google e Facebook usam contas distintas dos provedores simulados. A API simulada usa armazenamento local no navegador. A caixa local testa a verificação do código sem entregar mensagens a endereços reais.

### Cenários de compra

Use `KURIO10` para 10% de desconto e `EXPIRADO` para a rejeição de cupom expirado. Qualquer outro código retorna cupom inválido.

Abra `/?cenario=VALOR` diretamente na barra do navegador para selecionar um cenário do checkout na aba atual. Depois, siga o tutorial de compra.

| Valor | Resultado |
| --- | --- |
| `normal` | Confirma a compra no fluxo padrão. |
| `connection-refused` | Recusa a conexão da carteira. |
| `declined` | Recusa o pagamento e mantém os itens no carrinho. |
| `timeout` | Cria o pedido, atrasa a resposta além do timeout do cliente e permite recuperar a mesma tentativa. |
| `pending` | Mantém o pedido pendente por oito segundos. Abra ou recarregue o link do pedido durante esse intervalo. |
| `price-change` | Aumenta o preço do primeiro NFT na primeira confirmação e exige nova revisão. |
| `stock-change` | Esgota a primeira edição na primeira confirmação e bloqueia a compra. |

As mudanças simuladas de preço ou estoque persistem no catálogo. Limpe os dados do site para voltar aos preços e estoques iniciais antes de alternar entre esses dois cenários.

### Tempo real e condições de rede

A demonstração usa o cliente Socket.IO e intercepta o WebSocket no navegador com MSW. Use o Playwright para repetir os cenários de preço, edição, pedido, evento duplicado e reconexão.

Para testar manualmente, abra um item no carrinho e execute os exemplos abaixo no console do mesmo navegador. A alteração é gravada no mock antes do evento. Outras abas da mesma origem também recebem as atualizações.

```js
await fetch('/api/mock/realtime', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ action: 'nft', id: 'jade', price: '1.29' }),
})
```

Use `{ action: 'nft', id: 'jade', editionId: '1', stock: 0 }` para esgotar uma edição. Use `{ action: 'disconnect', duration: 1400 }` para interromper e restabelecer o socket na aba atual. No cenário `pending`, o pedido conclui em oito segundos. Recarregue a confirmação ou interrompa a conexão durante esse intervalo para verificar a recuperação.

Abra `/?rede=slow`, `/?rede=offline`, `/?rede=timeout` ou `/?rede=server-error` para simular uma condição de rede do catálogo. O cenário lento também permite inspecionar os skeletons do detalhe e do carrinho. Abra `/?rede=normal` para restaurar o cenário padrão na aba. As alterações simuladas de preço e estoque são removidas ao limpar os dados do site.

### Falhas e reset

- Busque por `inexistente` para ver o catálogo vazio. Acesse `/nft/inexistente` para ver o tratamento de NFT ausente.
- Tente entrar com a senha errada ou cadastrar novamente um e-mail já utilizado para verificar as mensagens de erro.
- Envie um código errado ou deixe passar dez minutos antes de confirmar. Use **Reenviar código** para gerar outro.
- Para reiniciar a demonstração, abra uma janela privada nova ou limpe os dados do site no navegador. A limpeza remove as contas, sessões e carrinhos daquela origem.

### Cadastro e login por e-mail com Supabase

1. No Supabase, habilite o provedor de e-mail e a confirmação de e-mail. Configure a URL do site e permita a URL exata de retorno, por exemplo `http://127.0.0.1:5173/auth/callback`.
2. Copie `.env.example` para `.env.local`, preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`, defina `VITE_PASSWORD_AUTH=supabase` e reinicie o Vite. Mantenha os mocks ativos para o catálogo.
3. Cadastre a conta e abra o link de confirmação no mesmo perfil do navegador para concluir o fluxo PKCE. Se confirmar em outro navegador, entre com e-mail e senha após a confirmação. Para enviar e-mails a usuários externos ao projeto, configure SMTP no Supabase.

As contas de demonstração ficam no navegador. Crie uma conta no Supabase para usar o modo real. Configure OAuth também se quiser exibir os botões sociais nesse modo.

### Google e Facebook com OAuth

Para exigir uma conta Google, configure o provedor Google no Supabase e defina `VITE_SOCIAL_AUTH=google` em `.env.local`. Configure a URL de retorno e as duas variáveis do Supabase descritas abaixo. O Kurio abre o seletor oficial de contas do Google e exibe nome e e-mail no perfil após o retorno.

1. No Supabase, ative Google e Facebook em **Authentication → Sign In / Providers**. Configure o ID e o segredo de cada provedor no painel e registre em ambos os provedores a URL de retorno exibida pelo Supabase. No Facebook, habilite a permissão de e-mail.
2. Adicione a URL exata de retorno do aplicativo à lista **Redirect URLs** do Supabase, por exemplo `http://127.0.0.1:5173/auth/callback`. No deploy, adicione também a URL HTTPS com o mesmo caminho e configure o host para servir a SPA nessa rota.
3. Copie `.env.example` para `.env.local`, configure `VITE_SOCIAL_AUTH=supabase`, `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`, e reinicie o Vite. Use a chave pública do projeto. Os segredos de Google e Facebook ficam no painel do Supabase.

O retorno usa OAuth com PKCE. Mantenha `VITE_SOCIAL_AUTH=mock` e `VITE_PASSWORD_AUTH=mock` para rodar os cenários locais e os testes sem credenciais externas.

## Comandos de verificação

| Comando | O que faz |
| --- | --- |
| `npm run typecheck` | Verifica os tipos TypeScript. |
| `npm run lint` | Verifica o código de aplicação, configuração e testes com Oxlint. |
| `npm run build` | Verifica os tipos e gera a versão otimizada em `dist/`. |
| `npm run preview` | Serve localmente a versão gerada pelo build. |
| `npx playwright install chromium` | Instala o navegador usado nos testes padrão. |
| `npm run test:e2e` | Testa o build em desktop e mobile e gera o relatório HTML em `playwright-report/`. |
| `npm run test:e2e -- tests/visual.spec.ts` | Compara início, detalhe, carrinho e pagamento com as oito referências PNG em Edge no Windows. |
| `npm run audit:lighthouse` | Audita início e detalhe no build de produção e gera relatórios HTML/JSON e medianas em `lighthouse-reports/`. |

### Regressão visual e Lighthouse

As PNG em `tests/visual.spec.ts-snapshots/` usam 1440 × 900 no desktop e 390 × 844 no mobile, com relógio fixo e dados simulados. Após revisar uma mudança visual intencional, atualize as referências no Windows com `npm run test:e2e -- tests/visual.spec.ts --update-snapshots`. Os testes funcionais também podem rodar em outras plataformas.

A auditoria usa Chrome instalado por padrão. Para usar Edge no PowerShell, defina `$env:PLAYWRIGHT_CHANNEL = 'msedge'` antes de rodar `npm run audit:lighthouse`. O script inicia um navegador limpo por rodada e executa três medições por página e perfil. O arquivo `lighthouse-reports/summary.json` registra versões, parâmetros, ambiente e medianas. LCP e TBT são registrados em milissegundos, e CLS é adimensional.

Medianas locais do build do commit `f377c72` com Lighthouse 13.7.0, Edge 158 em modo headless, Node.js 24.20.0 e Windows x64. Os mocks, o login simulado e os cenários padrão estavam ativos. O Lighthouse simulou a limitação de rede e CPU do perfil selecionado.

| Tela e perfil | Performance | Acessibilidade | Boas práticas | SEO | LCP (ms) | CLS | TBT (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Início mobile | 99 | 100 | 96 | 92 | 2.251 | 0,0029 | 24 |
| Início desktop | 100 | 100 | 96 | 92 | 694 | 0,0004 | 0 |
| Detalhe mobile | 97 | 100 | 96 | 92 | 2.651 | 0 | 14 |
| Detalhe desktop | 100 | 100 | 96 | 92 | 622 | 0,0149 | 0 |

As quatro combinações atingiram as metas do desafio. A auditoria local registrou um 404 para `favicon.ico` e recebeu a página da SPA ao solicitar `robots.txt`.

### Publicação

Para a demonstração na Vercel, use o preset Vite e configure `VITE_ENABLE_MOCKS=true`, `VITE_SOCIAL_AUTH=mock` e `VITE_PASSWORD_AUTH=mock`. O arquivo `vercel.json` configura o acesso direto às rotas. Após publicar, valide a abertura direta de `/nft/jade`, a atualização da página e o fluxo do carrinho.

## Escopo do desafio e estado da implementação

O desafio pede um marketplace responsivo com catálogo, detalhe, carrinho, pagamento e recibo, além de cadastro, login, perfil e carteiras. O Figma orienta a interface. O enunciado define os comportamentos, os cenários de avaliação e os entregáveis.

| Área | O que existe nesta versão e o que falta |
| --- | --- |
| Catálogo e detalhe | Busca, coleção, disponibilidade, ordenação e paginação na URL. Listagem e detalhe via REST simulado, com estoque por edição e favoritos para usuários autenticados. |
| Carrinho e compra | Carrinho via REST, cupom e cotação em ETH, conexão simulada, revisão, pedido idempotente e recibo com os valores confirmados. Alterações de preço e estoque revalidam o carrinho e a revisão do pedido. |
| Conta | Cadastro, confirmação de e-mail simulada, login, logout por API e expiração com retorno ao fluxo anterior. Perfil, avatar, senha, carteiras e favoritos persistem por conta. |
| Tempo real e mocks | Socket.IO via WebSocket interceptado pelo MSW. Eventos versionados de NFT e pedido, reconciliação REST ao reconectar e cenários determinísticos de rede e checkout. |
| Qualidade e entrega | Testes funcionais, referências de regressão visual, componentes shadcn/ui adaptados, navegação por teclado, skeletons e auditoria Lighthouse reproduzível. Publicação pendente. |

A entrega final pede uma URL pública com mocks ativos e acesso direto às rotas, testes funcionais e visuais e auditorias de início e detalhe. O enunciado define metas Lighthouse de 90 em Performance e SEO e 95 em Acessibilidade e Boas Práticas, com medianas de três medições por página e perfil.

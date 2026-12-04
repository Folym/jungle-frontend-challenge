# Jungle Gaming — Desafio Frontend

Kurio é um marketplace de NFTs em React e TypeScript para o desafio da Jungle Gaming. A versão atual cobre descoberta, cadastro, login e carrinho. As telas de pagamento, confirmação, perfil e carteiras estão em desenvolvimento.

- [Enunciado oficial](https://github.com/junglegaming/frontend-challenge)
- [Layout de referência no Figma](https://www.figma.com/design/Ff0SksUi7UFtPWUO8kyNtw/Frontend-Challenge?node-id=0-1&p=f)
- [Arquitetura, contratos de API e limitações da versão](ARCHITECTURE.md)

## Execução local

Com Node.js 24, npm e acesso ao repositório, abra um terminal e execute os comandos abaixo. Se você já estiver na pasta do projeto, comece por `npm ci`.

```sh
git clone https://github.com/Folym/jungle-frontend-challenge.git
cd jungle-frontend-challenge
npm ci
npm run dev
```

Abra o endereço mostrado no terminal, normalmente `http://localhost:5173`. Para usar a mesma conta ou recuperar o mesmo carrinho, volte ao mesmo endereço e porta no mesmo perfil do navegador.

### Configuração

| Variável | Valor padrão | Uso |
| --- | --- | --- |
| `VITE_ENABLE_MOCKS` | `true` | Ativa os handlers MSW. Use `false` apenas quando houver uma API compatível. |
| `VITE_SOCIAL_AUTH` | `mock` | Use `supabase` para ativar OAuth com provedores configurados. |
| `VITE_PASSWORD_AUTH` | `mock` | Use `supabase` para ativar cadastro e login reais por e-mail e senha. |
| `VITE_SUPABASE_URL` | Vazio | URL pública do projeto Supabase. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Vazio | Chave pública do projeto Supabase. |

## Tutorial de uso

1. Na página inicial, digite `Sage` em **Buscar NFTs** ou escolha uma coleção no desktop. Recarregue a página para conferir que a busca permanece na URL.
2. Abra **Emerald Ape #042** e clique em **Adicionar ao carrinho**. Se estiver como visitante, o aplicativo abrirá o login e guardará o destino para retornar ao NFT.
3. Em **Crie uma conta**, use um nome, um e-mail fictício como `colecionador@example.com` e uma senha fictícia com pelo menos oito caracteres, como `kurio-local-123`. Abra a **caixa de entrada simulada** e confirme o código de seis dígitos.
4. Entre com as credenciais que cadastrou. No detalhe do NFT, escolha a quantidade e clique novamente em **Adicionar ao carrinho**. Em **Ver carrinho**, altere a quantidade ou remova o item e recarregue a página para verificar a persistência.
5. Clique em **Ir para pagamento**. Confira o resumo e o nome de usuário preenchido pela conta conectada. A confirmação de compra ainda está desabilitada.
6. Use **Sair** no cabeçalho. Para exercitar outro caminho de autenticação, selecione **Continuar com Google** ou **Continuar com Facebook** no modo simulado.

Por padrão, os botões Google e Facebook usam contas distintas dos provedores simulados. A API simulada usa armazenamento local no navegador. A caixa local testa a verificação do código sem entregar mensagens a endereços reais.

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

1. No Supabase, ative Google e Facebook em **Authentication → Sign In / Providers**. Configure o ID e o segredo de cada provedor no painel e registre em ambos os provedores a URL de retorno exibida pelo Supabase. No Facebook, habilite a permissão de e-mail.
2. Adicione a URL exata de retorno do aplicativo à lista **Redirect URLs** do Supabase, por exemplo `http://127.0.0.1:5173/auth/callback`. No deploy, adicione também a URL HTTPS com o mesmo caminho e configure o host para servir a SPA nessa rota.
3. Copie `.env.example` para `.env.local`, configure `VITE_SOCIAL_AUTH=supabase`, `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`, e reinicie o Vite. Use a chave pública do projeto. Os segredos de Google e Facebook ficam no painel do Supabase.

O retorno usa OAuth com PKCE. Mantenha `VITE_SOCIAL_AUTH=mock` e `VITE_PASSWORD_AUTH=mock` para rodar os cenários locais e os testes sem credenciais externas.

## Comandos de verificação

| Comando | O que faz |
| --- | --- |
| `npm run typecheck` | Verifica os tipos TypeScript. |
| `npm run build` | Verifica os tipos e gera a versão otimizada em `dist/`. |
| `npm run preview` | Serve localmente a versão gerada pelo build. |
| `npx playwright install chromium` | Instala o navegador usado nos testes padrão. |
| `npm run test:e2e` | Testa o build em desktop e mobile e gera o relatório HTML em `playwright-report/`. |

## Escopo do desafio e estado da implementação

O desafio pede um marketplace responsivo com catálogo, detalhe, carrinho, pagamento e recibo, além de cadastro, login, perfil e carteiras. O Figma orienta a interface. O enunciado define os comportamentos, os cenários de avaliação e os entregáveis.

| Área | O que existe nesta versão e o que falta |
| --- | --- |
| Catálogo e detalhe | Busca na URL, filtro por coleção usando a busca, catálogo e detalhe via REST simulado. Faltam filtros combinados, paginação, ordenação e favoritos. |
| Carrinho e compra | Inclusão, remoção e quantidade com armazenamento por conta. Pagamento e recibo têm interface parcial. Faltam cotação, cupons, pedidos idempotentes e confirmação pelo mock. |
| Conta | Cadastro, verificação por código local, login, logout e opção de OAuth. Edição de perfil e carteiras ainda são interfaces de demonstração. |
| Tempo real e mocks | REST com MSW para catálogo e autenticação. Faltam integração Socket.IO e cenários determinísticos de falha e recuperação da compra. |
| Qualidade e entrega | Testes funcionais Playwright em desktop e mobile. Faltam regressão visual, auditorias Lighthouse documentadas, integração shadcn/ui e deploy público. |

A entrega final pede uma URL pública com mocks ativos e acesso direto às rotas, testes funcionais e visuais e auditorias de início e detalhe. O enunciado define metas Lighthouse de 90 em Performance e SEO e 95 em Acessibilidade e Boas Práticas, com medianas de três medições por página e perfil.

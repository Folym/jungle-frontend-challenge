# Arquitetura da Kurio

## Interface e dados

O Vite serve a SPA em React e TypeScript. O TanStack Router resolve as rotas, valida o termo de busca e direciona visitantes ao login ao abrir carrinho ou pagamento. O destino de retorno é limitado às rotas internas previstas. O catálogo, o login e a confirmação de e-mail usam Axios para chamadas REST interceptadas pelo MSW no navegador.

O TanStack Query usa chaves distintas para busca por termo, detalhe por ID e confirmação por ID. As consultas de catálogo e detalhe repassam o sinal de cancelamento ao Axios. A confirmação atualiza a caixa de entrada após reenvio do código. O catálogo mantém os padrões da biblioteca para cache e retentativa. A busca substitui a entrada atual do histórico a cada edição do termo.

## Contratos REST implementados

| Método e caminho | Entrada e resposta |
| --- | --- |
| `GET /api/nfts` | Parâmetro opcional `search`. Retorna uma lista com ID, nome, coleção, imagem e preço decimal em ETH. |
| `GET /api/nfts/:id` | Retorna o NFT pelo ID ou `404`. |
| `POST /api/auth/register` | Recebe `username`, `email` e `password`. Retorna `201` com ID de confirmação, `400` para dados inválidos ou `409` para conflito. |
| `POST /api/auth/login` | Recebe e-mail e senha. Retorna a conta confirmada ou o ID de confirmação pendente. Credenciais incorretas retornam `401`. |
| `GET /api/auth/confirmation/:id/inbox` | Retorna destinatário, código e validade para a caixa de entrada simulada. |
| `POST /api/auth/confirmation/:id/resend` | Gera outro código para uma confirmação pendente. |
| `POST /api/auth/confirmation/:id` | Verifica o código e marca o e-mail como confirmado. Usa `400` para código inválido, `410` para expiração e `429` depois do limite de tentativas. |
| `POST /api/auth/social/:provider` | Inicia sessão com uma conta de demonstração do Google ou Facebook. O modo OAuth usa o SDK do Supabase e os provedores configurados. |

## Sessão, carrinho e valores

As contas simuladas são persistidas no navegador. O MSW deriva o hash da senha com PBKDF2 e salt individual. O código de confirmação tem validade de dez minutos e permite até cinco tentativas antes de exigir reenvio. O acesso simulado cria uma sessão local após a confirmação. O Supabase mantém as sessões de e-mail e senha e de OAuth quando esses modos estão habilitados. A confirmação por link e o retorno de OAuth usam PKCE em `/auth/callback`.

O carrinho usa uma chave de armazenamento por conta. A quantidade é inteira, e o subtotal usa precisão de 18 casas decimais com `BigInt`. O pagamento exibe o nome da sessão como campo somente para leitura. A versão atual mantém o carrinho no cliente. Cotação, estoque e confirmação exigem contratos e estado de pedido na API simulada.

## Limitações e desvios do Figma

- A interface responsiva reutiliza quatro artes do Figma. Galeria, ícones, dimensões e estados de algumas telas ainda precisam de refinamento visual.
- As telas de perfil, carteiras e confirmação ainda não persistem edições nem processam pedidos. A confirmação da compra permanece desabilitada.
- A caixa de entrada é local e expõe o código apenas para exercitar o fluxo no mock. Ela não comprova acesso a uma caixa de e-mail externa.
- Os eventos de catálogo e pedido via Socket.IO e a reconciliação após reconexão ainda estão pendentes. A API simulada não cria recibos ou transações.
- O modo OAuth precisa de um projeto Supabase e de aplicativos dos provedores configurados. O modo simulado roda a partir de um checkout limpo sem essas credenciais.

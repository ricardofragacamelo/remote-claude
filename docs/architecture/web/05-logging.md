# Logging no browser

Mesmo schema de campos do backend e do mobile — é o que permite seguir um problema do clique
até o subprocesso do Claude. Leia [logging](../shared/03-logging.md) primeiro; aqui está só o
que é específico do browser.

Voltar para o [índice do web](README.md).

---

## `console.log` é proibido

Existe regra de lint (`no-console`) e ela **quebra o build**. O motivo não é estética: `console`
não tem nível, não tem estrutura, não tem correlação, e não pode ser enviado para lugar nenhum.

```ts
import { logger } from '@/shared/logging/logger'
logger.debug({ op: 'http.request', method, url, traceId }, 'http request')
```

---

## Configuração

`pino` no build de browser, em `src/shared/logging/logger.ts`.

| Ambiente | Nível | Saída |
|---|---|---|
| Desenvolvimento | `debug` | console, formatado e legível |
| Produção | `info` | console do navegador |
| Produção, com debug ligado | `debug` | idem |

O usuário consegue ligar `debug` em produção por uma flag na UI — reproduzir um bug de
permissão intermitente exige isso, e obrigar a publicar um build novo para investigar é
inaceitável.

**"Debug neste navegador"** ([plano 18 · D-12](../../plans/18-logs-and-diagnostics/decisions.md#d-12--debug-neste-navegador-prazo-e-alcance))
é essa flag: muda o nível do logger do web em execução, **para a aba** — guardado em
`sessionStorage`, nunca em `localStorage` —, com **prazo de 30 minutos**. Enquanto vale, a status bar
mostra o indicador com "desligar"; ao expirar ou ao fechar a aba, o nível volta ao do build. Vale para
qualquer usuário, operador ou não, porque as linhas vão para o console **deste** navegador e não saem
dele (abaixo). É diferente, de propósito, do nível do backend, que não tem prazo e é só do operador
([03-logging](../shared/03-logging.md#leitura-pelo-produto)): aquele atravessa a rede até o operador,
este não sai do navegador — e a ajuda da tela de logs diz a diferença. Mora em `src/shared/logging/browser-level.ts`
(`useBrowserLevel`): o prazo fica na chave `rc.tab.browserDebugUntil` do `sessionStorage`, uma
recarga da mesma aba retoma o tempo que falta, e o indicador é um item da status bar e uma marca na
entrada "Logs e diagnóstico" da navegação ([18 · D-33](../../plans/18-logs-and-diagnostics/decisions.md#d-32-a-d-38--decididas-na-execução-da-f2)).

### Nada sai do navegador

O log do web fica no console do navegador: nenhuma linha é enviada ao backend. O que liga um erro na
tela ao log do backend é o `traceId`, que o erro mostra e que o backend grava em toda linha da
requisição ([plano 05 · escopo reduzido](../../plans/05-hardening-operations/progress.md#escopo-reduzido-ou-adiado)).

---

## Campos

Os obrigatórios de [03-logging.md](../shared/03-logging.md), com `service: "web"`, mais:

| Campo | Conteúdo |
|---|---|
| `sessionId` | sessão do Claude, quando houver |
| `connectionId` | connection do WS |
| `route` | rota atual |
| `userId` | `sub` do token, nunca o e-mail |
| `appVersion` | versão do build |

`msg` em **inglês**, minúsculo, sem dado interpolado. Ver
[nomenclatura](../shared/01-language-and-naming.md).

---

## O que logar em `debug`

Toda borda de I/O, entrada **e** saída:

| `op` | Onde | Campos |
|---|---|---|
| `http.request` / `http.response` | interceptor do `api.ts` | método, url, status, `durationMs` |
| `ws.inbound` / `ws.outbound` | `wsClient` | `kind`, `type`, `seq`, payload truncado |
| `ws.connection` | `wsClient` | estado, `closeCode`, tentativa de reconexão |
| `auth.token` | fluxo OIDC | `sub`, `exp` — **nunca o token** |

Isso é responsabilidade do `api.ts` e do `wsClient`, **não** de cada service. Service que loga
o próprio I/O está duplicando o trabalho da camada de transporte.

---

## O que logar em outros níveis

- `info` — fato de negócio do ponto de vista do usuário: sessão aberta, permissão respondida,
  workspace trocado.
- `warn` — anomalia recuperada: reconexão, `gap: true` no replay, retry de requisição.
- `error` — erro não tratado, falha de render (error boundary), falha de mutação.

**Não** logue render, mudança de estado ou navegação em `info`. Isso é `debug`, e na maioria
dos casos é ruído até lá.

---

## Redação

Vale a lista de [03-logging.md](../shared/03-logging.md#redação-o-que-nunca-vai-para-o-log).
Específico do browser:

- **Nunca** logue access token, refresh token ou `code` do OIDC. Nem truncado.
- Conteúdo de prompt só em `debug`, truncado em 2 KB — pode conter segredo colado pelo usuário.
- Nunca logue o `input` completo de uma tool em `info`: pode conter caminho e conteúdo sensível.
  Em `debug`, truncado.
- Payload acima de 8 KB é truncado com `truncated: true`, nunca omitido em silêncio.
- **Bytes de terminal nunca** — nem as teclas (a senha do `sudo` iria junto), nem a saída, nem o
  snapshot de um reanexo: o canal do terminal loga tipo, `terminalId` e tamanho, e mais nada
  ([plano 12](../../plans/12-integrated-terminal/README.md), S-36).

---

## `traceId`

Nasce **aqui**, no clique do usuário. Vai no header `x-trace-id` (HTTP) e no campo `traceId`
(WS), e é o que amarra a ação ao que aconteceu no backend e no Claude.

Guarde o `traceId` da última operação com erro e **mostre na tela de erro** — é o que
transforma "deu erro" num relato investigável.

---

## Error boundary

Todo erro não capturado vira `logger.error` com o componente e o `traceId`, e renderiza
`<ErrorState>` traduzido. Tela branca é falha de observabilidade, não só de UX.

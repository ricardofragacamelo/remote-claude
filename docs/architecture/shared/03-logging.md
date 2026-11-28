# Logging estruturado

Regra absoluta: **nenhum `console.log`, nenhum `print()`.** Log é JSON estruturado, nas três
pontas, com o mesmo schema de campos.

Voltar para o [índice transversal](README.md).

---

## Por quê o mesmo schema nas três pontas

Um problema típico neste sistema nasce no celular, atravessa o WebSocket, entra no NestJS,
passa pelo Agent SDK e morre num processo do CLI. Sem `traceId` comum e nomes de campo
idênticos, correlacionar isso é arqueologia manual.

| Ponta | Biblioteca | Saída |
|---|---|---|
| Backend | `pino` | JSON em stdout (`pino-pretty` só em dev) |
| Web | `pino` (build de browser) | console do navegador |
| Mobile | `logging` (Dart oficial) + formatter JSON próprio | console do aparelho (`dart:developer`) |

**O log do cliente fica no cliente.** Nem o web nem o app enviam as próprias linhas ao backend: o
que junta um clique ao que o backend fez é o `traceId`, que viaja em toda requisição e em todo frame
e aparece nas linhas do backend. Decidido em 2026-09-27, quando o envio foi removido
([plano 05 · escopo reduzido](../../plans/05-hardening-operations/progress.md#escopo-reduzido-ou-adiado)).

Ver [ADR-009](00-decisions.md#adr-009--logging-estruturado-com-paridade-entre-as-três-pontas).

---

## Schema de campos

Campos obrigatórios em **todo** log:

| Campo | Tipo | Significado |
|---|---|---|
| `level` | string | `trace` `debug` `info` `warn` `error` `fatal` |
| `time` | ISO-8601 UTC | momento do evento |
| `msg` | string | **em inglês**, minúsculo, sem ponto final, sem interpolação de dado |
| `service` | string | `backend` · `web` · `mobile` |
| `module` | string | módulo de domínio: `session`, `permission`, `workspace`… |
| `op` | string | operação: `session.start`, `permission.resolve` |
| `traceId` | string (UUID) | **propagado por toda a cadeia** |

Condicionais — inclua sempre que existirem no contexto:

| Campo | Quando |
|---|---|
| `layer` | backend: `domain` · `application` · `adapter` · `infrastructure` |
| `sessionId` | qualquer coisa ligada a uma sessão do Claude |
| `connectionId` | qualquer coisa ligada a um socket |
| `userId`, `deviceId` | quando houver identidade |
| `durationMs` | toda operação que termina |
| `err` | erro — serializado pelo serializer, nunca `String(err)` |
| `httpStatus`, `errorCode` | quando a operação virou resposta de erro |

`msg` descreve o **fato**, o dado vai em campo próprio:

```jsonc
// ✅
{ "msg": "permission request resolved", "op": "permission.resolve",
  "decision": "deny", "toolName": "Bash", "sessionId": "..." }

// ❌ — dado embutido em string é ilegível para máquina
{ "msg": "Permissão Bash negada na sessão abc123." }
```

---

## Níveis — quando usar cada um

| Nível | Uso | Exemplo |
|---|---|---|
| `fatal` | O processo vai morrer | não conseguiu abrir o socket de escuta |
| `error` | Operação falhou e alguém precisa saber | Agent SDK morreu no meio do turno |
| `warn` | Anomalia recuperada | reconexão do WS; permission request expirou por timeout |
| `info` | Fato de negócio | sessão iniciada, permissão resolvida, workspace aberto |
| `debug` | **Todo I/O** — ver abaixo | payload de entrada e saída de cada borda |
| `trace` | Passo a passo dentro de um algoritmo | raro; ligue pontualmente |

`info` é para o operador entender o que aconteceu. Se o volume de `info` inviabiliza a
leitura, o evento provavelmente era `debug`.

---

## A regra do I/O em `debug`

**Toda entrada e toda saída de cada borda é logada em `debug`**, com payload. Sem exceção.

As bordas deste sistema:

| Borda | Direção | `op` |
|---|---|---|
| HTTP | request in / response out | `http.request` / `http.response` |
| WebSocket | frame in / frame out | `ws.inbound` / `ws.outbound` |
| Banco | query / result | `db.query` |
| Porta de motor | prompt enviado / mensagem recebida | `engine.input` / `engine.output` |
| Push | envio / retorno do provedor | `push.send` |

No backend isso é responsabilidade de **interceptor/middleware**, não de cada use case.
Use case que loga o próprio I/O está fazendo o trabalho da camada de fora.

Par obrigatório: toda entrada tem a saída correspondente, com o mesmo `traceId` e com
`durationMs` na saída. Entrada sem saída é operação pendurada — e isso precisa ser visível.

**A exceção declarada: quem lê o log não loga o que leu.** As rotas de `diagnostics` que leem o log
(`/diagnostics/logs*`) e o handler do `diag.logs.*` logam **só metadados** — contagem, cursor, filtro
sem o texto da busca, `followId`, `gap`, `durationMs` —, nunca o payload da resposta nem as linhas do
lote. Sem isso, cada consulta em `debug` gravaria no buffer as linhas que acabou de servir, a próxima
as leria de novo, e o log cresceria lendo a si mesmo ([Leitura pelo produto](#leitura-pelo-produto),
[18 · R-02](../../plans/18-logs-and-diagnostics/README.md#riscos-e-decisões-em-aberto)). O par
entrada/saída continua — com o metadado no lugar do payload.

---

## Redação (o que NUNCA vai para o log)

Este sistema tem acesso ao filesystem do usuário e a credenciais. A lista de redação é
configurada no logger, não deixada a critério de quem escreve o log:

- `~/.claude/.credentials.json`, qualquer `access_token`, `refresh_token`, `apiKey`
- `Authorization`, `Cookie`, `Set-Cookie`
- `password`, `secret`, `token`, `credential` (por nome de campo, em qualquer profundidade)
- Push tokens (registre só os 6 últimos caracteres)
- **Conteúdo de arquivo lido pela tool `Read`** — logue `path` e `bytes`, nunca o conteúdo
- **Corpo do prompt do usuário em `info`** — pode conter segredo; em `debug`, truncado em 2 KB
- **Nomes listados de um diretório** — a listagem do seletor loga caminho, contagem, `truncated` e
  duração, nunca os nomes: uma listagem no log é um mapa da máquina no log
  ([06 · B-07](../../plans/06-workbench/F1-directory-browse.md#b-07--port-workspacedirectorylister-e-o-adapter-fsopendir-))
- **O que não é segredo pelo nome e ainda assim não fica** — a rota marca o campo com
  `@OmitFromLog(...)` e o interceptor de I/O o substitui: os `params` de uma notificação, que podem
  levar um caminho, ficam fora do log como ficam fora do push
  ([06 · S-178](../../plans/06-workbench/scenarios.md))
- **O histórico lido pelo backend** — o leitor do transcript, a saída inteira de uma ferramenta e a
  imagem de um prompt logam id, contagem, tamanho e `truncated`, nunca o conteúdo; e o frame de saída
  `transcript.appended` sai do log do gateway com o `payload` de cada evento substituído, ficando o
  `type` e a contagem ([22 · S-27, S-33, S-72](../../plans/22-live-history/scenarios.md))
- **As teclas e a tela do terminal integrado** — `ws.inbound` de `terminal.input` e `ws.outbound` de
  `terminal.output`/`terminal.attached` substituem o campo pelo seu tamanho em bytes
  (`{ terminalId, bytes }`), nunca `data` nem `snapshot` — o mesmo vale para o frame que falha na
  validação do schema de cada comando, porque a redação roda **antes** dessa validação, no decode
  ([plano 12 · D-03, D-05](../../plans/12-integrated-terminal/decisions.md#d-03--o-que-a-trilha-grava),
  S-33…S-35). O logger do web nunca recebe o conteúdo do terminal, e por isso o envio de log do
  cliente para o backend também não — a feature não chama `logger.debug` com um campo `data`/
  `snapshot`, do mesmo jeito que nenhuma outra feature loga o corpo de um prompt em `info` (S-36).

Substitua por `"[REDACTED]"`. Payload grande é truncado em **8 KB** com
`"truncated": true` — nunca omitido em silêncio.


---

## Leitura pelo produto

Desde o [plano 18](../../plans/18-logs-and-diagnostics/README.md), o backend lê o próprio log de
volta e o serve ao **operador** ([08 · O operador](08-authentication.md#o-operador)) — uma tela do web
e do app, com filtros, rastreio por `traceId` e o seguir ao vivo. A linha que só vivia no stdout passa
a atravessar a rede; o que segue é o que isso exige.

**O buffer** ([18 · D-03](../../plans/18-logs-and-diagnostics/decisions.md#d-03--onde-os-logs-ficam-para-serem-lidos),
[D-10](../../plans/18-logs-and-diagnostics/decisions.md#d-10--volume-e-retenção-do-buffer)):

- um anel **em memória**, alimentado pelo mesmo destino do `pino` que escreve no stdout — recebe
  **exatamente** a linha serializada, já com a redação por nome e o corte de 8 KB. O stdout continua
  igual, na mesma ordem, e continua sendo o **registro durável**; o buffer some no reinício, e a tela
  diz "desde o reinício às HH:MM";
- teto em bytes (`RC_LOG_BUFFER_BYTES`, padrão 32 MB) e uma **reserva separada** de 4 MB só para
  `warn`/`error`/`fatal`, para que uma inundação de `debug` nunca expulse o último erro; teto de 16 KB
  por linha, que corta com `truncated: true` e nunca descarta em silêncio; o que sai por espaço soma
  `evicted`. `0` desliga, e a tela diz como ligar;
- o append é **síncrono, sem I/O e de custo constante** — está no caminho de toda linha do backend.
  Falha do buffer nunca chega ao logger nem à requisição: é contada, e a saúde a mostra.

**Redação na leitura.** Toda linha servida — página, facetas, rastreio, exportação, o lote do seguir
ao vivo — passa, além da redação por nome que o `pino` já fez na escrita, por uma redação por **forma
de texto** no `msg`, no `op` e em cada string dos campos: JWT, `Bearer …`, `token=…` e as formas da
lista acima viram `[REDACTED]`, e a linha diz quantas marcas leva (`redacted`). Antes do plano 18 a
linha nunca saía da máquina, e essa redação não existia. **O que a redação removeu não volta por
nenhum caminho** — nenhuma rota, parâmetro ou cabeçalho devolve a linha antes dela, e a tela não tem
"revelar".

**Quem lê o log não loga o que leu** — a exceção à [regra do I/O em `debug`](#a-regra-do-io-em-debug),
acima.

**Nível do backend em execução** ([18 · D-06](../../plans/18-logs-and-diagnostics/decisions.md#d-06--mudar-o-nível-do-backend-em-execução)):
o operador muda o nível do backend sem reiniciar, para reproduzir um defeito intermitente, e **sem
prazo** — fica até alguém voltar (`DELETE /diagnostics/log-level`) ou o processo reiniciar. O que
impede o nível elevado de ser esquecido é visibilidade, não expiração:

- **volta no reinício** — o processo nasce no `LOG_LEVEL`, e o nível em execução nunca é persistido;
- **trilha** — cada mudança efetiva e cada volta gravam `diagnostics.logLevelChanged` (quem, de, para);
- **indicador** permanente na status bar do operador enquanto o backend estiver acima do `LOG_LEVEL`,
  com "voltar" a um clique;
- **aviso na saúde** — `HEALTH_LOG_LEVEL_ELEVATED` em `warn` depois de
  `RC_LOG_LEVEL_ELEVATED_WARN_MINUTES` (padrão 60).

O nível vale também para os loggers filhos criados no boot: medido no `pino` 10, um filho sem nível
próprio segue o nível do raiz quando ele muda, e o controle só muda o raiz
([18 · D-25](../../plans/18-logs-and-diagnostics/decisions.md#d-25-a-d-31--decididas-na-execução-da-f1)).

**O seguir ao vivo** é o `diag.logs.*` do [protocolo WebSocket](05-websocket-protocol.md#acompanhar-o-log--diaglogs):
envia **em lotes**, com teto de linhas por frame e de frames por segundo por assinatura (500 e 4 —
[18 · D-27](../../plans/18-logs-and-diagnostics/decisions.md#d-25-a-d-31--decididas-na-execução-da-f1)),
e o que não cabe — ou o que a connection não drena — vira `gap` com contagem, nunca fila que cresce. Uma rajada
de log nunca atrasa um frame de sessão na mesma connection
([18 · R-08](../../plans/18-logs-and-diagnostics/README.md#riscos-e-decisões-em-aberto)).

**Exportar** é JSONL com os filtros da vista, a mesma redação, teto de 20 000 linhas ou 10 MB (corta e
diz), e grava `diagnostics.logsExported` na trilha antes do primeiro byte — com o filtro e a
contagem, nunca as linhas ([18 · D-07](../../plans/18-logs-and-diagnostics/decisions.md#d-07--exportação)).

---

## `traceId` — como propaga

1. Nasce no **cliente** (web ou mobile) quando a interação começa.
2. Viaja no header `x-trace-id` (HTTP) ou no campo `traceId` do envelope (WS).
3. O backend, se não receber, **gera** e devolve no `x-trace-id` da resposta.
4. Dentro do backend anda em `AsyncLocalStorage` — nunca passe `traceId` como parâmetro de
   função de domínio. Domínio não conhece observabilidade.
5. Todo evento WS emitido por causa de um comando carrega o `traceId` daquele comando.

Uma sessão do Claude gera muitos `traceId` (um por turno). O que amarra tudo é o `sessionId`.

O SDK roda o laço da sessão inteira no contexto assíncrono de quem a abriu, então o turno não
herda o seu trace sozinho: o runner guarda o `traceId` de cada `session.prompt` e o **adota**
quando o CLI abre o turno (`UserPromptSubmit`). Hooks, `canUseTool` e mensagens do stream rodam sob
ele; o hub carimba o trace em escopo em todo evento que publica; e a entrada da trilha grava o
mesmo — é o que leva de um registro da trilha ao log e ao evento
([03 · D-16](../../plans/03-rules-and-audit/decisions.md#d-16--o-traceid-é-o-do-turno)).

---

## Regras de erro

- `catch` sem log **e** sem re-lançar é proibido. Um dos dois, no mínimo.
- Logue o erro **onde ele é tratado**, não onde é lançado. Logar nos dois lugares duplica.
- Sempre use o serializer de erro (`err`), que preserva `stack`, `cause` e campos próprios.
  `String(err)` perde a causa raiz.
- Erro esperado de negócio (ex.: workspace não permitido) é `warn`, não `error`. `error` é
  para o que ninguém previu.

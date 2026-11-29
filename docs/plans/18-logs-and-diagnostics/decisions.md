# Plano 18 — Decisões em aberto e gaps

Toda decisão que este plano ainda não tomou, e todo gap que impede tomá-la. Existe para
**facilitar a decisão** — e para que nenhuma seja tomada por omissão, que é como um plano acaba
construído sobre uma resposta que ninguém deu.

Plano: [README.md](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Estado:** 🔲 aberta · 🔄 em análise · ✅ decidida · ⛔ travada por terceiro

Decisão em aberto **não** impede planejar; impede **começar a fase** que depende dela.

---

## F0 — Contrato

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-01 | A fronteira com o plano 05 · F1: este plano absorve a "tela de diagnóstico" de lá e deixa lá só a ingestão? | o que o 05 · F1 de fato entregou — verificado no código: está **concluída**, e a tela dela é a do **app** | B-01 | **Descartada em 2026-09-27**: o envio de log do web e do app saiu do plano 05 por decisão do usuário — não há ingestão para ler nem fronteira a traçar. O 05 · F1 ficou só com a tela de diagnóstico do app, que este plano não toca, e o visualizador mostra só o backend — ver [progresso](progress.md#decisões-tomadas-durante-a-execução) | ✅ |
| D-02 | Quem vê log de backend: o papel de operador | hoje só há usuários, e a autorização é local; quantas pessoas usam uma instalação | B-02, B-12 | **2026-11-28** · (a), decidido pelo usuário: lista de `sub` em configuração (`RC_OPERATOR_SUBS`, validada pelo schema do ambiente), lida no boot, vazia por padrão — falha fechado; o stack de desenvolvimento declara o usuário de teste. Nunca claim do provedor, nunca concedido por requisição (B-02, B-12) | ✅ |
| D-03 | Onde os logs ficam para o produto lê-los: memória, arquivo, tabela ou o coletor do stdout | volume real em `debug`; se alguém quer ler o que aconteceu antes do último reinício | B-03, B-09 | **2026-11-28** · (a), decidido pelo usuário: anel em memória alimentado pelo destino do `pino`; o stdout segue o registro durável; a tela diz "desde o reinício às HH:MM". Persistir em arquivo vai para o [plano 19](../19-distribution/README.md) (B-03, B-09) | ✅ |
| D-04 | Seguir ao vivo: long-poll HTTP, stream próprio no WebSocket, ou SSE | quanto atraso é aceitável num visualizador; custo de mudar o contrato nas três pontas | B-04, B-19 | **2026-11-28** · **(b), decidido pelo usuário, contra a recomendação**: stream próprio no WebSocket — `diag.logs.follow` → `diag.logs.following` → `diag.logs.appended`/`diag.logs.reset`, no molde do `transcript.*`. A consulta, as facetas, o rastreio e a exportação continuam HTTP. Muda o contrato nas três pontas, e o `pnpm test:e2e:mobile` entra no critério do plano. Desdobramento: o app ganha a tela de logs inteira ([D-18](#d-18--o-app-ganha-a-tela-de-logs)) (B-04, B-36, B-19, F4) | ✅ |
| D-05 | Busca: termos literais ou regex | se a regex no servidor pode ser limitada sem módulo nativo | B-04, B-13 | **2026-11-28** · (a), decidido pelo usuário: termos literais, sem caixa, vários, com `!` para excluir; nenhuma regex no servidor (B-04, B-13) | ✅ |
| D-06 | Mudar o nível do backend em execução: pode? Com que prazo? | se os loggers filhos criados no boot seguem o nível do raiz — não medido | B-04, B-15 | **2026-11-28** · **sim, sem prazo — decidido pelo usuário, contra a recomendação** (que era prazo obrigatório). Só o operador muda. O nível elevado fica até alguém voltar ou o processo reiniciar, com quatro salvaguardas escolhidas pelo usuário: **volta no reinício** (o processo nasce no `LOG_LEVEL`, o nível em execução não é persistido); **trilha** (`diagnostics.logLevelChanged`, quem, de, para); **indicador na status bar** para o operador enquanto o backend estiver acima do `LOG_LEVEL`, com "voltar"; **aviso na saúde** (`HEALTH_LOG_LEVEL_ELEVATED`, `warn` depois de um limiar configurável). O gap dos loggers filhos continua a medir no início da B-15 (B-03, B-04, B-15, B-21, B-25, R-05) | ✅ |
| D-07 | Exportação: formato, teto, e se vai para a trilha | tamanho útil de um recorte; se exportar log de backend é fato de auditoria | B-04, B-14 | **2026-11-28** · como recomendado, decidido pelo usuário: JSONL com os filtros da vista, teto de 20 000 linhas ou 10 MB (corta e diz), mesma redação da consulta, e toda exportação na trilha (`diagnostics.logsExported`, filtro e contagem, nunca as linhas) (B-04, B-14) | ✅ |
| D-08 | Logs e Saúde: uma entrada na navegação com duas sub-telas, ou duas entradas | como o plano 06 fecha a navegação | B-07 | **2026-11-28** · como recomendado, decidido pelo usuário: uma entrada "Logs e diagnóstico", duas sub-telas — `/diagnostics/logs` e `/diagnostics/health` —, e `/diagnostics` abre a saúde (B-07) | ✅ |
| D-09 | Quem vê o quê na saúde | que item revela a máquina (caminhos, processo, outras pessoas) | B-05, B-28 | **2026-11-28** · como recomendado, decidido pelo usuário: todo autenticado vê estado, explicação e o que fazer; o que revela a máquina (raiz alheia, pid, memória, sessões de outras pessoas, detalhes do provedor de identidade) só o operador vê, filtrado na resposta pelo backend (B-05, B-28) | ✅ |
| D-17 | Ajuste às diretivas do plano 28: o que da saúde e dos logs é núcleo, e o que é da extensão do Claude | — (as normas estão no [plano 28](../28-agent-neutral-core/README.md) e na [discovery 10](../../discovery/10-nucleo-canonico-e-agentes-isolados.md#9-planos-afetados)) | B-02, B-05, B-06, B-07, B-18, B-20, B-23, B-26, B-28, B-29, B-31 | 2026-10-10 · ajuste às diretivas do [plano 28](../28-agent-neutral-core/README.md) (isolamento, regras pelo dialeto, contrato canônico), pedido do usuário: os checks passivos e a sonda do Claude viram um `HealthCheck` registrado pela extensão `engines/claude/` no registro da [D-15](#d-15--a-fronteira-com-os-planos-07-12-e-13) (B-26); o núcleo ganha um item por motor pelo `describe()`, com os motivos neutros `HEALTH_AGENT_NOT_INSTALLED` e `HEALTH_AGENT_NOT_AUTHENTICATED` no lugar de `HEALTH_CLAUDE_CLI_MISSING` e `HEALTH_CLAUDE_NOT_LOGGED_IN` (B-06, B-26); a sonda sai de `POST /diagnostics/health/claude-probe` para `POST /engines/claude/diagnostics/probe`, e o kind `diagnostics.claudeProbed` vira `claude.diagnosticsProbed`, da extensão (B-05, B-06, B-26, B-28); a categoria "Claude" vira uma por motor de `GET /engines` (B-05, B-29); a camada "SDK" do rastreio vira "motor", e os filtros de `op` usam `engine.*` (B-18, B-20); textos com `{agent}` e `engines.claude.diagnostics.*` (B-02, B-07, B-23, B-29, B-31). 2026-10-10 (revisão dos gaps do 28): o usuário decidiu que nenhum kind de auditoria tem nome de motor ([28 · D-10](../28-agent-neutral-core/decisions.md#f6--extensões-isoladas)) — o da sonda é `engine.diagnosticsProbed`, com o motor no payload, e não `claude.diagnosticsProbed` (B-06, B-26, S-104); e que toda rota REST tem tipo gerado ([28 · D-09](../28-agent-neutral-core/decisions.md#f1--porta-de-motor-e-conversa)) — as rotas novas deste plano, as do núcleo e a `POST /engines/claude/diagnostics/probe` da extensão, nascem em `packages/contracts/schema/http/` (B-04, B-05) | ✅ |
| D-20 | Os schemas HTTP do F0 nascem sem `x-route` | o `pnpm contracts:check` recusa um schema cujo `x-route` nomeia rota que nenhum controller registra — e no F0 não há controller | B-04, B-05, B-14, B-26, B-28 | **2026-11-28** · decidido na execução da F0: os tipos das rotas novas (`DiagnosticsCapabilities`, `…LogPage`, `…LogFacets`, `…LogTrace`, `…LogLevel`, `…HealthReport` e o `DiagnosticsProbeOutcome` da extensão) existem desde a F0, gerados em TS e Dart, e o `x-route` de cada um entra **com o controller** — F1 (logs) e F3 (saúde e sonda). A exportação (NDJSON, sem corpo JSON) entra em `scripts/contracts-route-exceptions.json` na F1, como o `GET /files/raw` | ✅ |
| D-21 | Os detalhes do contrato que o texto da F0 deixava abertos | — (desdobramentos das D-04, D-06, D-09, D-14) | B-04, B-05, B-36 | **2026-11-28** · decidido na execução da F0: `GET /diagnostics/capabilities` troca o `until` (o nível não tem prazo, D-06) por `elevatedSince`, e `logLevel`/`buffer` saem **só para o operador**; `diag.logs.reset { reason: 'restarted' }` **segue** a assinatura da linha mais antiga (S-130), e só `disabled` a encerra — diferente do `transcript.reset`, que sempre encerra; `gap` é contagem inteira; a linha final de uma exportação cortada é `{ type: 'export.truncated', count, limit }`; o item de saúde tem `category` (`server`·`database`·`access`·`mobile`·`resources`·`engine`) e, no de motor, `engine: { id, displayName }`; a sonda responde com a forma do teste de modelo do plano 13 (`ModelCheckOutcome`: `result`, `model`, `latencyMs`, `costUsd`, `reason`, `at`) — é o mesmo prompt mínimo de verdade, e a forma não se declara duas vezes; o estado do nível (`LogLevelState`) e a contagem de uma faceta (`LogFacet`) são definições compartilhadas. A recusa da sonda a quem não é operador reusa o `diagnostics.error.operatorRequired` do núcleo (o operador é do núcleo); `RATE_LIMITED` mantém o `common.error.rateLimited` de todo limite, com `scope` `health` ou `claudeProbe`; o filtro inválido vai por `details[]`, e só o cursor ganha chave própria (`diagnostics.error.invalidCursor`) | ✅ |
| D-22 | As chaves de i18n com três partes | o teste do catálogo do web exige chave de exatamente três partes no núcleo e quatro sob `engines.<motor>` — `diagnostics.health.screen.title`, `diagnostics.help.logs.what`, `engines.claude.health.fix.install` reprovam | B-06, B-07 | **2026-11-28** · decidido na execução da F0: `diagnostics.health.*` e `diagnostics.logs.*` (cada tela), `diagnostics.help.*` (a ajuda da saúde, o prefixo que o plano 06 já usava) e `diagnostics.logsHelp.*`, `diagnostics.reason.*` e `diagnostics.fix.*` (os motivos de check), `diagnostics.error.*`; na extensão, `engines.claude.diagnostics.probeInProgress`, `engines.claude.health.fixInstall` e `…fixLogin`. A `fixKey` passou a contar, no `i18n:check`, como chave que o backend manda (S-02) | ✅ |
| D-23 | O que do app e do ambiente entra na F0 | chave de ARB sem uso e variável sem quem a leia não provam nada — e a primeira reprova o `i18n:check` | B-02, B-07 | **2026-11-28** · decidido na execução da F0: no app, a F0 registra a navegação em [mobile/04](../../architecture/mobile/04-ui.md) — a entrada "Logs e diagnóstico" das Pastas abre `/health`, Logs em `/logs`, e o `/diagnostics` do 05 · B-11 fica como está —, e as chaves de ARB e as mensagens de erro do app entram com as telas, na F4. No ambiente, entra só `RC_OPERATOR_SUBS` (B-02): `.env.example` traz o `sub` do `dev` do realm, e o stack do e2e declara o mesmo (`E2E_OPERATOR_SUB`); `RC_LOG_FOLLOW_MAX_PER_CONNECTION`, `RC_LOG_FOLLOW_MAX`, `RC_LOG_BUFFER_BYTES` e `RC_LOG_LEVEL_ELEVATED_WARN_MINUTES` estão nos normativos e entram no `.env.example` com o código que as lê (F1, F3). O kind `engine.diagnosticsProbed` já estava no CHECK desde a `0025` do plano 28: a `0036` acrescenta só os dois `diagnostics.*` | ✅ |
| D-24 | Como a tela de logs avisa o filtro descartado | o router valida a search e **reescreve o endereço** com o que ficou, antes de a tela montar — quando ela lê o endereço, o que caiu já não está lá | B-07 | **2026-11-28** · decidido na execução da F0: o `validateSearch` da rota (`validateLogsSearch`) lê a search e entrega o que descartou a um store da feature, e a tela mostra o aviso enquanto a vista é a que o link abriu; trocar um filtro ou sair da tela o apaga. `/diagnostics` redireciona (com `replace`) para `/diagnostics/health`, e a entrada da navegação continua apontando para `/diagnostics` | ✅ |

### D-01 — a fronteira com o plano 05 · F1

**Não se aplica mais — descartada em 2026-09-27.** A pergunta era como dividir o trabalho com o
05 · F1, que tinha entregado a ingestão `POST /logs` e os dois shippers do web e do app; a
recomendação era "o 05 escreve, o 18 lê", com as linhas do cliente entrando no buffer daqui.

Em 2026-09-27 o usuário decidiu que o envio de log do cliente ao backend não é necessário, e ele
saiu do código e do [plano 05](../05-hardening-operations/progress.md#escopo-reduzido-ou-adiado):
o endpoint, os shippers e a redação por forma de texto. A regra agora é a de
[03-logging](../../architecture/shared/03-logging.md#por-quê-o-mesmo-schema-nas-três-pontas) — **o
log do cliente fica no cliente**, e o que liga um erro na tela ao log do backend é o `traceId`. O
05 · F1 virou [Diagnóstico](../05-hardening-operations/F1-diagnostics.md), só com a tela do app que
liga `debug` em release, e este plano não a toca.

O que muda aqui: o visualizador mostra só as linhas do backend; a B-11 (as linhas do cliente no
buffer) e os cenários que só existiam para ela saíram
([progresso](progress.md#escopo-reduzido-ou-adiado)). Continua valendo a nota que a D-01 trazia: o
pressuposto da D-12 do [plano 06](../06-workbench/README.md) ("o 05 acrescenta os logs na tela")
está desatualizado — quem acrescenta é este plano.

### D-02 — quem vê log de backend: o papel de operador

Uma linha de backend em `debug` carrega o prompt de **qualquer** usuário (truncado em 2 KB), input
de tool e caminhos. Hoje o stdout só é lido por quem tem shell na máquina — e esse é, de fato, quem
opera. Não existe papel no sistema, e a regra de [autenticação](../../architecture/shared/08-authentication.md#identidade-e-o-modelo-local)
é que a autorização é **local**, nunca vinda do provedor.

Sem linhas de cliente (a D-01 descartada), não há mais o que mostrar a quem não opera: o
visualizador inteiro é do operador, e quem não é recebe a explicação, não uma lista vazia.

Opções:

- **(a)** lista de `sub` de operadores **em configuração** (variável `RC_OPERATOR_SUBS` validada
  pelo schema do ambiente, ou um campo no arquivo de configuração local), lida no boot, vazia por
  padrão; o stack de desenvolvimento declara o usuário de teste;
- **(b)** coluna de papel na tabela de usuários, com tela para conceder — e a pergunta de quem
  concede o primeiro;
- **(c)** todo usuário autenticado vê tudo — coerente com "uma máquina, um dono", incoerente com a
  allowlist, que já separa raízes por usuário;
- **(d)** claim do provedor (`roles`) — proibido pela regra acima.

**Recomendação:** (a). É o mesmo modelo da allowlist (configuração, não código; ninguém vira
operador por uma requisição), e vazio por padrão falha fechado. Conceder papel pela UI fica para
quando houver mais de um operador por instalação — hoje não há.

**Decidido em 2026-11-28:** (a), como recomendado.

### D-03 — onde os logs ficam para serem lidos

O log do backend vai para o stdout, com a retenção de quem o coleta
([03-logging](../../architecture/shared/03-logging.md)). O visualizador precisa de algo que o próprio
backend consiga consultar.

Opções:

- **(a)** **anel em memória** alimentado pelo mesmo destino do `pino` que escreve no stdout: consulta
  barata, sem I/O, some no reinício; o stdout continua sendo o registro durável;
- **(b)** arquivo JSONL rotativo num diretório de dados, com teto por tamanho e idade — sobrevive ao
  reinício, custa I/O no caminho de toda linha e uma política de disco;
- **(c)** tabela no Postgres — todo I/O em `debug` vira `INSERT`: o log passaria a ter o custo e o
  risco do banco, e o banco fora deixaria de ser logável;
- **(d)** ler o coletor do stdout (journald, arquivo do serviço) — depende de como o backend roda,
  que é do plano 19.

**Recomendação:** (a) agora, declarado na tela ("desde o reinício às HH:MM") e na ajuda. A (b) é
registrada como a evolução natural quando o [plano 19](../19-distribution/README.md) instalar o
backend como serviço — e é para lá que a pergunta vai, se continuar aberta no fim deste plano.

**Decidido em 2026-11-28:** (a), como recomendado.

### D-04 — seguir ao vivo: long-poll HTTP, stream no WebSocket, ou SSE

Opções:

- **(a)** **long-poll HTTP com cursor** — `GET /diagnostics/logs?after=<cursor>&wait=25`: responde
  assim que há linha nova ou ao fim da espera. Contrapressão natural (o cliente pede no ritmo dele),
  reusa autenticação, filtro e redação da consulta, e **não muda o contrato WS**;
- **(b)** stream próprio no WebSocket (`diag.logs.subscribe` → `diag.logs.appended`, `seq` próprio,
  sem replay) — latência menor, mas mudança de contrato nas três pontas (Dart incluso, e
  `test:e2e:mobile` no critério), e um canal de sessão dividindo banda com uma inundação de log;
- **(c)** SSE — o `EventSource` do navegador **não envia `Authorization`**, e token em query string é
  proibido ([AGENTS.md](../../../AGENTS.md#anti-padrões-que-serão-rejeitados-em-review)); exigiria
  `fetch` com stream, que é a (a) com mais código.

**Recomendação:** (a). Um visualizador de log tolera um segundo; o que não tolera é derrubar o canal
das sessões numa rajada.

**Decidido em 2026-11-28: (b), contra a recomendação.** O usuário escolheu o stream no WebSocket. O desenho segue o do `transcript.*` ([05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md#acompanhar-um-transcript--transcript)), que já resolveu os mesmos problemas: a página HTTP diz o último cursor e o `diag.logs.follow` parte dele (sem lacuna entre página e assinatura); o `ack` vem antes de tudo; `seq` é da assinatura, sem replay, e reconexão é reassinar; linhas que saíram do buffer antes de enviadas viram `gap` com contagem; teto de assinaturas por connection e no servidor. O que a recomendação temia passa a ser regra escrita: o envio é **em lotes** com teto de linhas por frame e de frames por segundo, e o que a connection não drena vira `gap`, nunca fila crescente — a rajada de log não pode atrasar um frame de sessão (R-08). Custo assumido: contrato nas três pontas, o Dart incluso, e `pnpm test:e2e:mobile` no critério. Desdobramento decidido junto: [D-18](#d-18--o-app-ganha-a-tela-de-logs).

### D-05 — busca: termos literais ou regex

Regex vinda do usuário, executada no event loop que também roda as sessões e o `canUseTool`, é
ReDoS: um padrão catastrófico trava o backend inteiro. O `RegExp` do Node não tem prazo.

Opções: **(a)** termos literais, sem caixa, vários, com `!` para excluir — o que o filtro do painel
Output do VS Code faz; **(b)** regex com RE2 (módulo nativo, impacto no plano 19); **(c)** regex num
`worker_thread` com prazo; **(d)** regex só no cliente, sobre o que já foi carregado — resultado
incompleto sem dizer.

**Recomendação:** (a). Cobre o uso real (achar um `op`, um id, uma palavra da mensagem) sem risco;
filtros estruturados (nível, módulo, `op`, trace, sessão, usuário) fazem o resto.

**Decidido em 2026-11-28:** (a), como recomendado.

### D-06 — mudar o nível do backend em execução

Reproduzir um defeito intermitente em produção precisa de `debug` sem reiniciar — a mesma razão que
fez o app ganhar o interruptor no plano 05. Mas nível elevado esquecido é vazamento lento
([05 · B-11](../05-hardening-operations/F1-diagnostics.md)).

**Gap:** no `pino`, o filho criado por `logger.child()` herda o nível **na criação**; mudar o raiz
depois pode não propagar aos filhos que os módulos criaram no boot. Medir antes da B-15 — se não
propagar, o controle precisa de um registro dos filhos ou de um nível lido por função.

**Recomendação:** sim, só o operador, com prazo obrigatório (padrão 15 min, teto 2 h), volta
sozinho, volta também no reinício (o processo nasce no `LOG_LEVEL`), e cada mudança efetiva vai para
a trilha (`diagnostics.logLevelChanged`).

**Decidido em 2026-11-28: sim, sem prazo — contra a recomendação.** O nível elevado fica até o operador voltar ou o processo reiniciar. O R-05 deixa de ser mitigado por expiração e passa a ser mitigado por **visibilidade**: volta no reinício (nunca persistido), trilha de cada mudança, indicador permanente na status bar do operador com "voltar", e um item da saúde em `warn` (`HEALTH_LOG_LEVEL_ELEVATED`) depois de `RC_LOG_LEVEL_ELEVATED_WARN_MINUTES` (padrão 60). O gap dos loggers filhos continua a medir no início da B-15.

### D-07 — exportação

**Recomendação:** JSONL (uma linha por registro, o mesmo formato da consulta), com os filtros da
vista, teto de 20 000 linhas ou 10 MB — acima, corta e diz; passa pela mesma redação da consulta; e
**toda exportação vai para a trilha** (`diagnostics.logsExported`, com filtro e contagem, nunca as
linhas): é o único jeito de log de todos os usuários sair da máquina num arquivo.

**Decidido em 2026-11-28:** como recomendado.

### D-08 — Logs e Saúde: uma entrada ou duas

O usuário pediu uma tela por assunto; o plano 06 reservou **uma** entrada, "Logs e diagnóstico",
em `/diagnostics`.

**Recomendação:** uma entrada na navegação, duas sub-telas com rota, moldura e ajuda próprias —
`/diagnostics/logs` e `/diagnostics/health` —, e `/diagnostics` abre a saúde (é o que responde "está
tudo bem?", e é onde o ping que o 06 pôs ali continua). São dois assuntos com o mesmo público; duas
entradas na navegação global disputariam espaço com Auditoria, Regras e Dispositivos sem ganho.

**Decidido em 2026-11-28:** como recomendado.

### D-09 — quem vê o quê na saúde

**Recomendação:** todo usuário autenticado vê o estado de cada item, a explicação e o que fazer — o
usuário que não consegue abrir sessão precisa saber que o banco caiu. O que **revela a máquina** só
o operador vê: caminho de raiz da allowlist que não é do usuário, pid e memória do processo, sessões
e contagens de outras pessoas, detalhes do provedor de identidade. O filtro é do backend, na
resposta — nunca a tela escondendo o que recebeu.

**Decidido em 2026-11-28:** como recomendado.

---

### D-17 — ajuste às diretivas do plano 28

O [plano 28](../28-agent-neutral-core/README.md) roda antes deste e muda **onde** e **em que forma**
ele constrói, não **o que** ele entrega. A linha de corte:

- **núcleo** (`diagnostics`, `/diagnostics/*`, `web/src/features/diagnostics/`): o executor, o
  registro e a tela; um item por motor habilitado, lido do `describe()` da porta de motor (instalado,
  versão, autenticado), com os motivos neutros `HEALTH_AGENT_*` e `params.engine`; a categoria é o
  motor, pelo `displayName` do `GET /engines`; as linhas da borda do motor são `engine.*`, com
  `engine` e `engineVersion`, e o rastreio chama a camada de "motor";
- **extensão do Claude** (`*/engines/claude/`, `web/src/engines/claude/diagnostics/`, chaves
  `engines.claude.diagnostics.*` e `engines.claude.health.*`): o `HealthCheck` com o que só o Claude
  tem (versão do SDK, caminho do CLI, `CLAUDE_CONFIG_DIR`), o "o que fazer" de instalação e login, e
  a sonda ativa com a sua rota (`POST /engines/claude/diagnostics/probe`), o seu `scope`
  (`claudeProbe`) e o seu kind de trilha (`engine.diagnosticsProbed`, com o motor no payload — nenhum
  kind leva nome de motor, [28 · D-10](../28-agent-neutral-core/decisions.md#f6--extensões-isoladas)).

Toda rota nova, do núcleo ou da extensão, nasce com o tipo gerado em `packages/contracts/schema/http/`
([28 · D-09](../28-agent-neutral-core/decisions.md#f1--porta-de-motor-e-conversa)).

A [D-15](#d-15--a-fronteira-com-os-planos-07-12-e-13) já desenhava o ponto de extensão certo: um
registro de checks com múltiplos provedores. A extensão do Claude é mais um provedor, como os planos
07, 12 e 13. A D-14 continua aberta — muda só o nome da rota e do kind.

### D-20 a D-24 — decididas na execução da F0

Decisões que a F0 tomou sozinha, porque o texto do plano não as fechava ou porque uma regra verificada
por máquina não deixava o texto valer como estava. Cada uma diz, na tabela acima, o gap e o resultado;
o efeito no plano está no [progresso](progress.md#decisões-tomadas-durante-a-execução).

- **D-20** — a ordem natural (o tipo antes do código) e o portão de rotas do plano 28 (o schema não
  nomeia rota inexistente) só cabem juntos se o `x-route` chegar com o controller.
- **D-21** — os campos que o texto da B-04 e da B-05 deixavam implícitos, ou que a D-06 tornou
  obsoletos (`until`), fechados no schema; o `reset` que segue (S-130) é a diferença deliberada para o
  `transcript.*`, porque o buffer recomeça e a assinatura continua tendo o que mandar.
- **D-22** — os nomes de chave que o texto da F0 sugeria passavam de três partes; a regra do catálogo é
  anterior ao plano e vale para todos.
- **D-23** — a F0 é contrato: o app ganha o normativo, não as chaves; o ambiente ganha a variável que a
  B-02 pede.
- **D-24** — "descartado com aviso" exigia lembrar o que o router viu antes de reescrever o endereço.

## F1 — Backend dos logs

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-10 | Volume e retenção do buffer: teto, reserva para `warn+`, teto por linha | bytes por minuto em `debug` durante uma sessão real com tools — não medido | B-09 | **2026-11-28** · como recomendado, decidido pelo usuário: `RC_LOG_BUFFER_BYTES` (padrão 32 MB) mais reserva separada de 4 MB para `warn+`, teto de 16 KB por linha, `0` desliga; a saúde avisa quando a janela guardada fica curta. A medição de bytes por minuto em `debug` continua útil para calibrar o limiar do aviso, não para escolher a forma (B-09, B-25) | ✅ |
| D-11 | Linha de cliente abaixo do `LOG_LEVEL` do backend: descartada ou gravada? | se um logger filho do `pino` pode ter nível **mais baixo** que o raiz no mesmo destino | B-11 | **Descartada em 2026-09-27**, junto com a B-11: as linhas do cliente não chegam mais ao backend — ver [D-01](#d-01--a-fronteira-com-o-plano-05--f1) | ✅ |
| D-25 | Como o nível em execução alcança os loggers filhos criados no boot (o gap da D-06) | se o filho do `pino` segue o nível do raiz depois de criado — **medido** no `pino` 10.3.1 | B-15 | **2026-11-28** · decidido na execução da F1: **segue**. Um filho criado por `logger.child()` sem nível próprio passa a usar o nível novo do raiz quando ele muda; o adapter (`PinoLogLevelControl`) só muda o `level` do raiz, sem registro de filhos nem nível lido por função. Hoje nenhum código do backend deriva filho; um teste unitário guarda a medição, para que uma troca de versão do `pino` que a quebre falhe a suíte (S-51) | ✅ |
| D-26 | O que a porta `LogStore` faz, e onde a consulta, as facetas e o rastreio vivem | a B-09 lista `query`, `facets`, `trace` na porta; a B-13 põe a redação "num lugar só, no use case" | B-09, B-13 | **2026-11-28** · decidido na execução da F1: a porta só **guarda e percorre** — `append`, `scan` (por cursor, nos dois sentidos, estável sob append), `lostAfter`, `stats` e a `epoch`. A consulta, as facetas, o rastreio, a exportação e o seguir passam todos pelo `LogReading` do use case, que é o único jeito de uma linha sair (redação por forma e por nome na leitura). Os **termos da busca casam na linha já redigida** — buscar o texto que a redação removeu não acha nada, ou a busca seria um oráculo do segredo, caractere a caractere | ✅ |
| D-27 | A mecânica do seguir ao vivo: tetos, ritmo, contrapressão e eco | os números de "teto de linhas por frame e de frames por segundo", e os padrões de `RC_LOG_FOLLOW_*`, não estavam escritos | B-36 | **2026-11-28** · decidido na execução da F1: **puxado, nunca empurrado** — nada roda no caminho de uma linha sendo escrita; quatro olhadas por segundo leem o que cada assinatura não viu. Até **500 linhas por frame** (o teto do contrato) e **4 frames por segundo**, e no máximo 20 000 linhas percorridas por olhada; o que o buffer ainda tem espera a próxima olhada, e o que saiu antes de ser enviado vira `gap`. Connection com mais de **1 MB** no `bufferedAmount` não recebe lote: a assinatura pula para a linha mais nova e soma o pulado no `gap` (S-129). `RC_LOG_FOLLOW_MAX_PER_CONNECTION`/`RC_LOG_FOLLOW_MAX` são opcionais, padrão **2** e **8** (tetos 16 e 64). A assinatura nunca recebe o **próprio eco** (as linhas `op: diag.logs.follow` e o `ws.outbound` de `diag.logs.*`) — sem isso cada lote causaria o próximo para sempre; a página continua mostrando-as. O `gap` de linhas despejadas conta todas, não só as que casariam (o filtro não se aplica ao que já saiu). Filtro inválido é recusado antes da pergunta do operador — erro de validação não carrega linha nenhuma | ✅ |
| D-28 | A forma da linha guardada e do cursor | o que é "cortar com `truncated`" numa linha JSON, e o que é a "época" | B-08, B-09 | **2026-11-28** · decidido na execução da F1: a linha é guardada como o texto que o `pino` escreveu, mais uma cabeça indexada (nível, hora, módulo, `op`, ids) — a memória fica perto dos bytes contados. Linha acima de 16 KB continua JSON: a cabeça, o começo do `msg` e o começo da linha original em `fields.cut`, com `truncated: true`. Linha que não é JSON fica `unparsed`, nível `info`, com a hora em que chegou. A reserva `warn+` é fixa em 4 MB, à parte do teto de `RC_LOG_BUFFER_BYTES`. O cursor é `<época>.<seq>` — época = início do processo em base 36; cursor desta época com `seq` além da última linha escrita é **forjado** (`INVALID_INPUT`), não "página vazia" | ✅ |
| D-29 | A exportação e a trilha que cai | o `limit` da linha `export.truncated` quando o corte é por bytes, e qual erro diz "trilha fora" | B-14, B-15 | **2026-11-28** · decidido na execução da F1: a exportação vai da mais antiga à mais nova e corta no fim; `limit` é o teto que cortou — `20000` (linhas) ou `10485760` (bytes). A trilha guarda `{ filter, count, truncated }`, com o filtro **sem o texto da busca** (só `searched: true`); o arquivo é `backend-log-<de>-<até>.ndjson`. Trilha fora na exportação ou na mudança de nível é `503` `SERVICE_UNAVAILABLE` com chave nova `diagnostics.error.trailUnavailable` e `Retry-After` de 5 s — nada é exportado, nem o nível muda. No nível: `elevatedSince` é desde quando saiu do configurado (não muda se o operador passa de `debug` a `trace`), `PUT` com o nível configurado também conta como volta, e as mudanças rodam em fila (o último vence, e o "de" da trilha é sempre o nível que de fato saiu) | ✅ |
| D-30 | Como uma rota declara "só metadados" ao interceptor de I/O, e o mesmo no socket | a B-10 pede a declaração por rota, testada | B-10, B-36 | **2026-11-28** · decidido na execução da F1: o decorator `@ReadsTheLog()` faz o `io-logging.interceptor` logar o caminho com `q` trocado por `[REDACTED]` e acrescentar `count` (as linhas servidas) ao `http.response` — o corpo da resposta nunca foi logado. No socket, o `framePayloadForLog` troca as `entries` de `diag.logs.appended` pela contagem e o `filter.q` de `diag.logs.follow` pela marca; o sink loga `followId`, `seq`, `lines` e `gap`, e não loga lote que não saiu | ✅ |
| D-31 | O logger das suítes de integração | a `startTestApp` substituía o `LOGGER` inteiro por um logger de teste — o tee, o buffer e o nível em execução nunca rodavam numa suíte | B-10, B-15 | **2026-11-28** · decidido na execução da F1: a suíte troca só o **destino** (`LOG_OUTPUT`, o lugar do stdout) pelo gravador; o logger raiz, o tee e o buffer são os do produto. O `LOG_LEVEL` das suítes passa a `trace`, o nível que o gravador já usava, para que nenhuma suíte perca linha, e o buffer das suítes é de 1 MB (`RC_LOG_BUFFER_BYTES`), para que a suíte que mede o heap depois de mil ciclos (07 · S-145) meça o próprio vazamento e não as linhas que logou; as suítes do plano 18 declaram os seus (`info`, 32 MB e 4 MB) | ✅ |

### D-10 — volume e retenção do buffer

**Gap:** medir, numa sessão real com o backend em `debug`, quantos bytes por minuto o log produz —
o I/O de toda borda sai com payload até 8 KB. O número decide quantos minutos o buffer guarda.

**Recomendação:** teto total configurável (`RC_LOG_BUFFER_BYTES`, padrão 32 MB) com uma **reserva
separada de 4 MB só para `warn`/`error`/`fatal`**, para que uma inundação de `debug` nunca expulse o
último erro; teto de 16 KB por linha no buffer (o payload já vem cortado em 8 KB, mas a linha inteira
não); `0` desliga, e a tela diz. A saúde avisa quando o buffer guarda menos que um limiar de minutos.

**Decidido em 2026-11-28:** como recomendado.

### D-11 — o nível das linhas do cliente contra o `LOG_LEVEL` do backend

**Descartada em 2026-09-27.** Medido no código em 2026-09-26: o sink da ingestão do plano 05
escrevia cada linha do cliente no logger raiz, e com o backend em `LOG_LEVEL=info` toda linha
`debug` do cliente era descartada pelo `pino`. A recomendação era um logger filho com nível próprio.
Com o envio de log do cliente removido ([D-01](#d-01--a-fronteira-com-o-plano-05--f1)), não há mais
linha de cliente chegando ao backend, e a pergunta deixa de existir. O `debug` que a tela do app
liga vai para o console do aparelho.

### D-25 a D-31 — decididas na execução da F1

Decisões que a F1 tomou sozinha, porque o texto da fase não as fechava ou porque uma medição as
respondia. Cada uma diz, na tabela acima, o gap e o resultado; o efeito no plano está no
[progresso](progress.md#decisões-tomadas-durante-a-execução).

- **D-25** — o gap da D-06, medido antes de escrever o adapter: o `pino` 10 já propaga o nível do raiz
  aos filhos sem nível próprio.
- **D-26** — "a regra que protege o segredo mora num lugar só": a porta não serve linha, só percorre;
  e a busca casa no que seria servido.
- **D-27** — os números do seguir que o texto deixava como "teto", e o eco que o texto não previa.
- **D-28** — o que "cortar" e "época" querem dizer numa linha JSON e num cursor opaco.
- **D-29** — o que a exportação e o nível fazem quando a trilha cai, e os detalhes que a D-07 e a
  D-06 não fixavam.
- **D-30** — a forma da declaração "só metadados", por rota e por frame.
- **D-31** — sem ela, nenhuma suíte de integração exercitaria o tee.

---

## F2 — Tela de logs

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-12 | "Debug neste navegador": por quanto tempo e em que alcance | se quem reproduz um defeito precisa do nível elevado fora da tela de logs | B-21 | **2026-11-28** · como recomendado, decidido pelo usuário: vale para a aba (`sessionStorage`), prazo de 30 min, indicador na status bar com "desligar", volta ao nível do build ao expirar ou fechar a aba; qualquer usuário. Difere de propósito da D-06 (sem prazo): estas linhas não saem do navegador, e a ajuda diz a diferença (B-21, B-23) | ✅ |
| D-32 | Onde a linha aberta aparece, e o que é "quebrar linha", numa lista virtualizada | a lista virtualizada calcula a janela com uma altura fixa por linha (`useVirtualRows`); uma linha que se abre ou quebra no lugar muda a altura e desfaz o cálculo de 20 000 linhas (S-59) | B-17, B-23 | **2026-11-28** · decidido na execução da F2: a linha aberta mostra o JSON num painel **abaixo da lista** a partir de `md` e numa folha de tela cheia abaixo dele — nunca no lugar; "quebrar linha" dá a toda linha a altura fixa de **três** linhas (`line-clamp-3`), e a mensagem inteira está no painel. A linha em foco do teclado é sempre desenhada, mesmo fora da janela. A folha abaixo de `md` abre com o foco no **título** da linha, não no primeiro botão: um botão com tooltip a mostraria no foco, e o primeiro `Esc` fecharia a tooltip em vez da folha — um `Esc` fecha a folha e devolve o foco à linha | ✅ |
| D-33 | Onde fica o indicador do nível elevado "em qualquer tela" (S-134) | a status bar do plano 06 só existe no workbench; as telas com moldura (Logs, Dispositivos…) não a têm | B-21 | **2026-11-28** · decidido na execução da F2: os dois indicadores (backend acima do `LOG_LEVEL`, só para o operador; "debug neste navegador", para quem o ligou) são **itens registrados na status bar**, com "voltar ao configurado" e "desligar" a um clique, **e** uma marca na entrada "Logs e diagnóstico" da navegação global, que está em toda tela — o mesmo par do plano 17 (item da status bar e badge da navegação) | ✅ |
| D-34 | Como o `TraceLink` do estado de erro comum sabe se mostra "ver nos logs" | o estado de erro mora em `shared/components/`, que nunca importa `features/` (web/02); quem sabe se a pessoa é operadora é a feature `diagnostics` | B-20 | **2026-11-28** · decidido na execução da F2: um store em `shared/hooks/useTraceDestination` guarda **o caminho** até as linhas de um trace; a feature `diagnostics` o oferece (`useLogsTraceLink`, montado pelo `ShellHosts`) só enquanto `GET /diagnostics/capabilities` diz `operator: true`, e o retira quando deixa de ser. Sem caminho, o `TraceLink` só copia | ✅ |
| D-35 | Os filtros que o contrato não tem como a tela os pede | o `LogFilter` da F0 não tem campo `engine` nem módulo negativo; "seletor com busca e contagem" não dizia o componente; as facetas pedidas com o filtro inteiro só ofereceriam o módulo já escolhido | B-18, B-22 | **2026-11-28** · decidido na execução da F2: o seletor de operação oferece o prefixo `engine.` ("todas as operações de {agent}") quando há linha da borda do motor, e um motor específico se acha pelos termos (a linha leva `engine`); "excluir este módulo" acrescenta o termo `!<módulo>` à busca; as facetas são pedidas com o filtro da vista **sem** módulo e operação; os seletores são `select` nativos com a contagem no rótulo (a busca é a do teclado do próprio `select`); o período livre é `datetime-local` gravado na URL como instante UTC, e todo `from`/`to` da URL vai ao backend como ISO com fuso (o backend recusa data sem hora) | ✅ |
| D-36 | Como o seguir ao vivo do web se comporta nas bordas | o texto da B-19 dizia o quê, não os números nem quando tentar de novo | B-19 | **2026-11-28** · decidido na execução da F2: desligado ao abrir a tela; a recusa (`DIAG_LOG_FOLLOW_LIMIT`, `FORBIDDEN`) **nunca** é tentada de novo sozinha — só por "tentar de novo", por religar ou pela aba que volta; o socket que volta reassina uma vez do último cursor; um buraco no `seq` relê a página e reassina; o teto da vista é **20 000 linhas** (o da exportação), as mais antigas saem contadas e "linhas mais antigas" recomeça da primeira guardada; "N linhas novas" conta as linhas chegadas desde a pausa, mesmo depois do teto. O ack `diag.logs.following` passou a ir aos observadores do cliente WS do web, como o `transcript.following` — sem isso a tela nunca ouvia a resposta | ✅ |
| D-37 | Os atalhos e os comandos da tela, e as cópias | a B-23 lista as teclas, não os ids nem o contexto; "copiar linha" e "copiar JSON" não diziam a forma | B-22, B-23 | **2026-11-28** · decidido na execução da F2: comandos `logs.*` registrados pela tela enquanto montada — `/` busca, `F` seguir, `↓`/`↑` e `Enter` só com uma linha em foco (fora dela as teclas ficam com o navegador), `Esc` fecha a gaveta (o Radix fecha; o comando existe para a ajuda e a palette); "Logs: debug neste navegador" é registrado para todos, operador ou não. "Copiar linha" é uma linha de JSON (o formato da exportação); "copiar JSON" é o JSON indentado; "copiar linhas visíveis" é JSONL de todas as linhas da vista | ✅ |
| D-38 | Duas cópias que o portão de duplicação recusou | o `useSearchDraft` dos Dispositivos e o "página visível" do seguir conversa eram o que a tela de logs precisava, e a regra de web/02 manda duplicar entre duas features — o `jscpd` não deixa | B-18, B-19 | **2026-11-28** · decidido na execução da F2: `useSearchDraft` saiu de `features/devices/hooks/` para `shared/hooks/`, e `usePageVisible` foi extraído do `useConversationFollow` para `shared/hooks/` — o portão verificado por máquina vence a regra de três | ✅ |

### D-12 — debug neste navegador: prazo e alcance

No app, sair da tela desliga o `debug` (05 · B-11). No web isso anula o propósito: o defeito
acontece no workbench, não na tela de logs.

**Recomendação:** vale para a aba do navegador (em `sessionStorage`, nunca `localStorage`), com prazo
de 30 min, indicador sempre visível na status bar do plano 06 com "desligar", e volta ao nível do
build ao expirar ou ao fechar a aba. As linhas vão para o console do navegador — nada sai dele
([web/05-logging](../../architecture/web/05-logging.md#nada-sai-do-navegador)) —, e por isso o
controle vale para qualquer usuário, operador ou não.

**Decidido em 2026-11-28:** como recomendado. A diferença para a D-06 é deliberada e vai para a ajuda: o `debug` do navegador não sai dele, o do backend atravessa a rede até o operador.

### D-32 a D-38 — decididas na execução da F2

Decisões que a F2 tomou sozinha, porque o texto da fase não as fechava ou porque uma regra verificada
por máquina não deixava o texto valer como estava. Cada uma diz, na tabela acima, o gap e o resultado;
o efeito no plano está no [progresso](progress.md#decisões-tomadas-durante-a-execução).

- **D-32** — a lista de 20 000 linhas só é barata com altura fixa; abrir e quebrar não podem mudá-la.
- **D-33** — "em qualquer tela" pedia um lugar que exista em toda tela: a navegação global.
- **D-34** — o estado de erro é compartilhado, o operador é da feature: o caminho é oferecido, não importado.
- **D-35** — o que o `LogFilter` não tem (motor, módulo negativo) vira prefixo de operação e termo.
- **D-36** — os números e as bordas do seguir no cliente; e o ack que o cliente WS não entregava.
- **D-37** — ids, contexto e forma das cópias que a B-22 e a B-23 não fixavam.
- **D-38** — duas extrações para `shared/hooks/` exigidas pelo portão de duplicação.

---

## F3 — Tela de saúde

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-13 | "Rodar o doctor" no servidor | o que o `scripts/doctor.mjs` verifica — verificado: pré-requisitos de **desenvolvimento** | B-25 | **2026-11-28** · como recomendado, decidido pelo usuário: não executar o doctor no servidor; checks de execução no backend, com a forma do doctor (nome, status, detalhe, como resolver) traduzida; a ajuda aponta `pnpm doctor` para o ambiente de desenvolvimento (B-25, B-31) | ✅ |
| D-14 | A sonda do Claude: o que ela faz e quem a dispara | se `accountInfo()`/versão respondem sem prompt e sem custo numa query efêmera — não medido | B-26 | **2026-11-28** · como recomendado, decidido pelo usuário: checks passivos automáticos; sonda ativa só por clique do operador, com aviso de custo, uma por vez (`409`), com ritmo, auditada em `engine.diagnosticsProbed` (resultado e duração, nunca o texto). O gap (resposta sem prompt) não bloqueia mais: a sonda ativa é um prompt de verdade (B-26) | ✅ |
| D-15 | A fronteira com os planos 07, 12 e 13 | a ordem em que os planos serão implementados | B-26, B-27 | **2026-11-28** · **o 18 registra agora**, decidido pelo usuário: os planos 07, 12 e 13 já estão concluídos, então a B-27 escreve os provedores de watchers (07) e terminais (12) abertos, e a B-26 usa o check de login do 13 no lugar do mínimo, com a tela de configuração do Claude apontando para a saúde. Nada fica como pendência para outro plano (B-26, B-27) | ✅ |
| D-16 | Cache e frequência dos checks | custo de cada check (o da CLI abre processo) | B-24 | **2026-11-28** · como recomendado, decidido pelo usuário: cache de 30 s; "verificar de novo" com ritmo de 6/min por usuário e execução única; prazo de 3 s por check (10 s o do Claude); atualização automática a cada 60 s só com a tela visível (B-24, B-28, B-29) | ✅ |
| D-39 | Os limiares dos checks que o texto não numerava | a B-25 diz "`warn` acima do limiar" (processo), "abaixo do mínimo/crítico" (disco), "descartando por teto acima do limiar" (buffer), sem os números | B-25 | **2026-11-28** · decidido na execução da F3: `process` em `warn` (sem motivo do catálogo — não há o que configurar) acima de **200 ms** de atraso do event loop (p99 desde a leitura anterior) ou de **90 %** do teto do heap; `disk` em `warn` abaixo de **2 GiB** livres e em `fail` abaixo de **512 MiB**, os dois `HEALTH_DISK_LOW`; `logBuffer` em `HEALTH_LOG_BUFFER_EVICTING` quando descarta guardando menos de **15 min**, e um `warn` próprio (`diagnostics.check.logBufferFailures`) quando o tee falhou (S-24) — o stdout continua com toda linha; `audit` em `warn` quando a última purga falhou, `skipped` com o job desligado; `terminals` em `warn` no teto | ✅ |
| D-40 | A sonda ativa por dentro | a B-26 dizia "um prompt mínimo de verdade", "uma por vez" e "com ritmo", não o quê, de quem nem quanto | B-26 | **2026-11-28** · decidido na execução da F3: a sonda **é** o teste de conexão do plano 13 (`ModelCheck`: prompt fixo, sem tool, `maxTurns: 1`, teto de gasto, `settingSources: ['project']` e o hook `PreToolUse` pela `EphemeralClaude`) — um código só; uma por vez **na instalação** (a cota é da máquina); ritmo de **três a cada dez minutos** na instalação; a trilha é escrita **depois** da resposta, porque guarda o resultado — trilha fora é `503` e a resposta é retida; o que não chegou a resposta (sem vaga, CLI que morreu, prazo) é dado, `failed` com `reason` `sessionLimit`·`unavailable`·`timeout`, e vai para o log em `warn` | ✅ |
| D-41 | O check de login do plano 13 "pelo registro", e o que só o Claude tem | o plano 13 não tem um "check de login" separado: o `login` do diagnóstico dele é a última resposta da instalação, e perguntar de novo abre um CLI | B-26 | **2026-11-28** · decidido na execução da F3: o login é o do plano 13 — `ClaudeInstallationCatalog.latest()`, o mesmo `login` de `GET /engines/claude/installation` —, **nunca** uma sonda: um check que roda a cada minuto com a tela aberta não abre um CLI a cada vez. Sem resposta ainda, o item do motor fica `ok` dizendo que o login é desconhecido (`diagnostics.check.engineLoginUnknown`), e indisponível por outra causa que não instalação é `diagnostics.check.engineUnavailable` com a causa nos `details`. A extensão entra por uma `EngineHealthExtension` (as `fixKey` dos motivos neutros, o login, os checks próprios), composta em `infrastructure/modules/engines/`; o check próprio é `claude.installation`. "O caminho do CLI" é o diretório do SDK que fixa e lança o binário (o caminho do binário por plataforma é interno ao SDK); o cache é o dos fatos (o `claude --version` do `PATH` por 5 min) e o do catálogo, por versão | ✅ |
| D-42 | Como o filtro de papel se expressa, e o `traceId` do relatório | a D-09 diz o que só o operador vê; a raiz que sumiu "para quem a tem" (S-94) é um terceiro público; "ver nos logs com o `traceId` da execução" pedia o trace no relatório, que o contrato da F0 não tinha | B-24, B-28, B-29 | **2026-11-28** · decidido na execução da F3: o resultado de um check leva o que é de todos, uma camada `operator` e uma camada `owned` por `sub`; uma função pura do domínio (`viewOfOutcome`) monta a vista de cada um. A raiz ausente é nomeada a quem a tem e ao operador; os outros sabem só quantas. As sessões: o total e o teto para todos (é o que explica a recusa), a contagem própria para cada um, a de cada pessoa só para o operador. O emissor e a idade das chaves, o pid e a memória, o diretório do disco e o `CLAUDE_CONFIG_DIR` são do operador. O relatório ganhou `traceId?` (o da execução que o produziu, propagado pelo cabeçalho) — mudança aditiva do contrato, regenerada em TS e Dart. As frases dos itens sem motivo são `diagnostics.check.*` (três partes, D-22) | ✅ |
| D-43 | De onde cada check lê | a B-25 nomeava o que medir, não a porta de cada fonte | B-25, B-27 | **2026-11-28** · decidido na execução da F3: portas do consumidor em `application/diagnostics/ports/health-sources.port.ts`. A allowlist é **relida agora** com toda raiz tomada como presente (é o que diz se o próximo `SIGHUP` a aceitaria) e cada raiz em uso é perguntada ao disco à parte — implementado pelo próprio `ReloadableWorkspaceAllowlist`, os problemas do arquivo só para o operador. A identidade pede a discovery do emissor primário **de novo** (`OidcDiscovery.reachable()`), não a cópia de uma hora. As migrations comparam `_migrations` com os arquivos. O `push` diz só se a credencial existe e lê (`PushReadiness`): o desfecho da última entrega é por aparelho e já está na tela de Dispositivos (plano 17). A purga é a do job deste processo (uma de `pnpm db purge` não é vista). Watchers não têm teto da instalação (`limit` nulo — o deles é por conexão); terminais somem com o terminal fechado a todos. "Verificar só este" atualiza o item no relatório em cache; id desconhecido é `400` e não gasta o ritmo | ✅ |
| D-44 | Os fixtures dos cenários de integração que derrubam alguém | S-90, S-97 e S-103 pedem banco fora, provedor fora e uma sonda presa no meio, e S-95 pede o teto de sessões | B-28 | **2026-11-28** · decidido na execução da F3: a suíte da saúde para o contêiner do PostgreSQL e o provedor de identidade **no fim**, de verdade; o `stop()` do provedor de teste passou a fechar as conexões mantidas vivas (sem isso, uma conexão `keep-alive` seguia respondendo); o pool do produto não tem ouvinte de `error` para as conexões ociosas que morrem com o banco, e a suíte põe um — anotado como achado, fora do escopo. O teto de sessões é alcançado reservando vagas do `SessionRegistry` real. A concorrência da sonda (S-103) põe um `ModelCheck` controlado pelo teste no lugar do turno do SDK; o S-104 roda a sonda com o adapter real sobre o SDK gravado | ✅ |
| D-45 | O ping com o socket caído troca o 06 · S-140 | o S-112 pede o botão desabilitado e explicado; o 06 · S-140 dizia que o ping falhava no clique | B-29 | **2026-11-28** · decidido na execução da F3: com o socket caído o ping fica desabilitado, com a explicação, **antes** do clique; o erro "não saiu" continua para o socket ainda conectando. O teste do S-140 foi reescrito | ✅ |
| D-46 | Como a tela mostra o que é de uma extensão sem importá-la | a sonda, o título do `claude.installation` e a ajuda da sonda são da extensão; a tela é do núcleo | B-29, B-31 | **2026-11-28** · decidido na execução da F3: um registro do núcleo (`engineHealthExtensions`, em `features/diagnostics/lib/engine-health.ts`) guarda, por motor, a ação, os títulos dos checks próprios e a ajuda; `web/src/engines/claude/register.ts` registra os do Claude. A ação da sonda só aparece ao operador, decidido pelo `GET /diagnostics/capabilities` — o backend recusa com `403` de todo jeito | ✅ |
| D-47 | Os atalhos da tela de saúde | a B-31 pedia atalhos para "verificar de novo" e "abrir a ajuda" | B-31 | **2026-11-28** · decidido na execução da F3: só `health.checkAgain` (tecla `R`) é novo; "abrir a ajuda" é o `help.show` da moldura, que já existe — um segundo comando seria o mesmo com outro nome | ✅ |
| D-48 | O backend inalcançável e a atualização automática, em números | a B-29 dizia "tenta de novo com recuo" e "a cada 60 s só visível" | B-29 | **2026-11-28** · decidido na execução da F3: é "inalcançável" a falha `NETWORK_UNREACHABLE`, `SERVICE_UNAVAILABLE` ou `INTERNAL_ERROR`; o recuo dobra de 2 s até 60 s; o último relatório bom fica no cache da consulta pela sessão inteira. A atualização automática é um `GET` a cada 60 s (o cache de 30 s do backend vale), pausada com a aba oculta, e um `GET` imediato ao voltar; "verificar de novo" e "verificar só este" são o `POST`, e o item avulso é mesclado no relatório | ✅ |
| D-49 | A redação do relatório no cliente, e as linhas do operador | a B-30 pedia "a mesma redação da consulta" num texto que o cliente monta | B-30 | **2026-11-28** · decidido na execução da F3: o relatório (markdown e JSON) passa inteiro por uma redação de forma no web (JWT, `Bearer …`, pares `token=`/`password=`), além do que o backend já redigiu e filtrou por papel; as linhas do operador são as 50 últimas de `GET /diagnostics/logs?level=warn` (já redigidas pelo backend); quem não é operador nunca recebe linha, seja o que for que se passe à função | ✅ |
| D-50 | De onde vem "Este navegador" | a B-29 lista o que mostrar; o cliente WS não expunha reconexões, último `gap`, limites nem diferença de relógio | B-29 | **2026-11-28** · decidido na execução da F3: o `WsClient` ganhou `stats()` (protocolo, versão do servidor, conectado desde, reconexões, último `gap` de replay, diferença de relógio, limites anunciados), alimentado pelo `connection.ready`, pela queda e pelo `session.attached` com `gap`; a versão do backend é a `serverVersion` do `connection.ready`. O `ConnectionPanel` do plano 06 fica ao lado, com o rótulo "Estado da conexão" para não repetir o título | ✅ |
| D-51 | A ordem e os títulos da tela | a B-29 nomeia as categorias, não a ordem nem de onde vem o título de um item | B-29 | **2026-11-28** · decidido na execução da F3: Servidor, Banco, um grupo por motor, Acesso, Celular, Recursos; os grupos com problema primeiro e, dentro de cada um, o pior item primeiro. Título: `diagnostics.checkTitle.<id>` nos do núcleo, o `displayName` que o próprio item traz no de um motor — o do `describe()`, o mesmo de `GET /engines`; a tela não importa a feature das sessões para relê-lo, o que carregava o registro da busca em todo import da feature `diagnostics` e quebrava oito testes de outras features —, o título que a extensão registrou nos checks dela, e o id quando ninguém registrou | ✅ |
| D-52 | O `error` do pool quando o banco cai | a integração do S-90 mostrou que o pool do produto não ouve o evento `error`: o cliente ocioso que perde o servidor (`57P01`) o emite, e um `error` sem ouvinte derruba o processo — em produção, uma reinicialização do banco derrubaria o backend | B-25, S-90 | **2026-11-28** · decidido na execução da F3: o `DatabaseLifecycle` ouve o `error` do pool desde a construção e o loga em `warn` (`db.pool.idleClientError`, com o `code`), sem derrubar nada — perder o banco é um estado que o check do banco reporta e a próxima consulta tenta de novo. O ouvinte que só a suíte da saúde tinha saiu: o S-90 passa a provar o do produto | ✅ |

### D-13 — rodar o doctor no servidor

O `doctor` verifica Node, pnpm, Docker, Docker Compose, Flutter, gitleaks e **se as portas do stack
estão livres**. Rodado no backend ligado, o item das portas falha sempre (o próprio stack as ocupa),
e Docker e Flutter não são dependência de execução.

**Recomendação:** não executar o script no servidor. A saúde é uma verificação **de execução**,
implementada no backend como checks, com a mesma forma de resultado do doctor
(`nome`, `status`, `detalhe`, `como resolver`) traduzida por chave. O doctor segue sendo o primeiro
comando do desenvolvedor, e a ajuda da tela de saúde aponta para ele quando o problema é do ambiente
de desenvolvimento.

**Decidido em 2026-11-28:** como recomendado.

### D-14 — a sonda do Claude: o que ela faz e quem a dispara

**Gap:** o plano 04 · F3 obteve `supportedCommands()` com cache por versão do CLI; falta medir se uma
query efêmera responde versão e estado de login **sem** enviar prompt e sem custo.

**Recomendação:** verificações **passivas** automáticas (versão do SDK, CLI encontrado e executável,
`CLAUDE_CONFIG_DIR` resolvido — lembrando o defeito do vazio corrigido no plano 04 —, logado ou não);
**sonda ativa** (um prompt mínimo de verdade) só por clique do operador, com aviso de que consome o
plano do Claude, uma de cada vez (`409` se já há uma), com ritmo, e registrada na trilha
(`engine.diagnosticsProbed`, kind da extensão, com o motor no payload — [D-17](#d-17--ajuste-às-diretivas-do-plano-28): resultado e duração,
nunca o texto).

**Decidido em 2026-11-28:** como recomendado.

### D-15 — a fronteira com os planos 07, 12 e 13

O [plano 13](../13-claude-settings/README.md) tem o diagnóstico da instalação do Claude (conta,
plano, modelos, teste de conexão) na tela dele; o [07](../07-explorer-and-editor/README.md) abre
watchers e o [12](../12-integrated-terminal/README.md) abre terminais.

**Recomendação:** este plano é dono do **registro** (`HealthCheck` e `ResourceGauge`, portas com
múltiplos provedores) e da tela; entrega os checks mínimos do Claude sem depender do 13. Cada plano
registra o seu quando existir — o 13 substitui o check de login pelo dele e a tela dele aponta para
cá; o 07 registra watchers abertos, o 12 terminais abertos, cada um com contagem e teto. Item de
plano ausente não aparece (sem "desconhecido" que ninguém pode resolver). Com o
[plano 28](../28-agent-neutral-core/README.md), as **extensões de motor** são provedores do mesmo
registro: os checks do Claude são um `HealthCheck` registrado por `engines/claude/`
([D-17](#d-17--ajuste-às-diretivas-do-plano-28)).

**Decidido em 2026-11-28: o 18 registra agora.** Os planos 07, 12 e 13 estão concluídos — o gap (a ordem dos planos) se resolveu. A B-27 escreve os provedores de watchers e terminais, e a B-26 usa o check de login do 13; nada fica para depois.

### D-16 — cache e frequência

**Recomendação:** resultado em cache por 30 s; "verificar de novo" com ritmo de 6 por minuto por
usuário e execução única (dois pedidos juntos esperam a mesma); cada check com prazo de 3 s (o do
Claude, 10 s); atualização automática a cada 60 s só com a tela visível.

**Decidido em 2026-11-28:** como recomendado.

### D-39 a D-52 — decididas na execução da F3

Decisões que a F3 tomou sozinha, porque o texto da fase não as fechava. Cada uma diz, na tabela acima,
o gap e o resultado; o efeito no plano está no [progresso](progress.md#decisões-tomadas-durante-a-execução).

- **D-39** — os números dos limiares, e o que é `warn` sem motivo do catálogo.
- **D-40** — a sonda é o teste de conexão do plano 13, uma por vez na instalação, três a cada dez minutos.
- **D-41** — o login do plano 13 é a última resposta da instalação, nunca uma sonda; o item próprio do Claude.
- **D-42** — as camadas `operator` e `owned` do filtro de papel, e o `traceId` no relatório.
- **D-43** — a porta de cada fonte dos checks.
- **D-44** — os fixtures que derrubam o banco, o provedor e prendem a sonda.
- **D-45** — o ping desabilitado com o socket caído troca o 06 · S-140.
- **D-46** — o registro de extensões da tela de saúde no web.
- **D-47** — um atalho novo só (`R`); a ajuda é a da moldura.
- **D-48** — o recuo e a atualização automática em números.
- **D-49** — a redação do relatório no cliente.
- **D-50** — o `stats()` do cliente WS para "Este navegador".
- **D-51** — a ordem dos grupos e de onde vem o título de um item.
- **D-52** — o pool do banco ouve o próprio `error`; o banco caído não derruba o backend.

---

## F4 — Logs e saúde no app

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-18 | O app Flutter ganha o seguir ao vivo — e o que mais da tela de logs? | — (desdobramento da [D-04](#d-04--seguir-ao-vivo-long-poll-http-stream-no-websocket-ou-sse)) | B-37…B-41 | **2026-11-28** · **a tela inteira, igual ao web**, decidido pelo usuário: lista, JSON expansível, filtros e busca, seguir ao vivo, cadeia do `traceId`, "ver nos logs" nos erros do app, nível do backend, exportar, ajuda — só para o operador, como no web. Exceção deliberada ao "Não entra" do [plano 06](../06-workbench/README.md#não-entra) ("o app ganhar as telas novas"), que vale para as outras telas. A tela de **saúde** ficou de fora nesta resposta, e entrou logo depois pela [D-19](#d-19--o-app-ganha-a-tela-de-saúde). O "debug neste navegador" tem no app o equivalente que já existe (a tela de diagnóstico do 05 · B-11), e não é duplicado. Fase nova F4; o E2E passa a F5 | ✅ |
| D-19 | A tela de saúde também vai ao app? | — (a D-18 deixava a saúde só no web, e o usuário reviu) | B-43…B-45, B-41, B-42 | **2026-11-28** · **sim**, decidido pelo usuário: a saúde no app, para todo usuário autenticado como no web ([D-09](#d-09--quem-vê-o-quê-na-saúde)) — resumo, itens com explicação e o que fazer, ping, "Este aparelho", a sonda do Claude para o operador pela extensão do app, relatório pelo compartilhamento do sistema, atualização só em primeiro plano. Navegação como a [D-08](#d-08--logs-e-saúde-uma-entrada-ou-duas): uma entrada que abre a Saúde, com Logs ao lado; a tela de diagnóstico do 05 · B-11 fica e é alcançável pelo "Este aparelho". A F4 vira "Logs e saúde no app" | ✅ |

| D-53 | Como o app entrega a exportação e o relatório ao compartilhamento do sistema | a B-40 e a B-45 pediam "o compartilhamento do sistema"; o app não tinha pacote de compartilhar, e "baixar" exigia um lugar para o arquivo esperar o app que o recebe | B-40, B-45 | **2026-11-28** · decidido na execução da F4: um canal próprio, `remote_claude/share` (no molde do `remote_claude/save` do plano 25), com `ACTION_SEND` num seletor e um `FileProvider` que serve **só** a pasta `share/` do cache — nenhum pacote novo; o texto (o relatório em markdown) vai como `EXTRA_TEXT`, o arquivo (a exportação `.jsonl`, o relatório `diagnostic-report.json`) como `content://` com permissão de leitura ao receptor. O arquivo fica na pasta até o próximo compartilhamento — quem recebe lê depois de o seletor fechar —, e a pasta nunca guarda mais de um. A exportação é nomeada pelo app, `backend-log-<UTC>.jsonl` (o cabeçalho do download não chega ao app) | ✅ |
| D-54 | Como o estado de erro comum do app sabe se mostra "ver nos logs" | o estado de erro mora em `core/`, que nunca importa `features/`; quem sabe se a pessoa é operadora é a feature `diagnostics` | B-40 | **2026-11-28** · decidido na execução da F4: um `TraceLinkScope` (InheritedWidget de `core/widgets/`, como o `AgentNamesScope`) guarda o caminho até as linhas de um trace; a feature o oferece pelo `OperatorTraceLinks`, posto pelo `builder` do app acima de toda tela, só com alguém logado e só enquanto `GET /diagnostics/capabilities` diz `operator: true`. "Copiar o id do rastreio" é de todos; sem caminho, o erro só copia — o equivalente da D-34 do web. O "aviso permanente" do nível elevado (S-143), fora da tela de Logs, é uma marca no ícone da entrada "Logs e diagnóstico" das Pastas, só para o operador, com a frase para o leitor de tela — a marca de navegação da D-33 | ✅ |
| D-55 | Como a tela de saúde do app mostra o que é de uma extensão sem importá-la | a sonda, o título do `claude.installation`, as frases de `engines.claude.health.*` e a ajuda da sonda são da extensão; a tela é do núcleo | B-45, B-41 | **2026-11-28** · decidido na execução da F4: um registro do núcleo (`EngineHealthExtension`, em `features/diagnostics/presentation/engine_health.dart`, exportado pelo barril) guarda, por motor, a ação, o título dos checks próprios, a tradução das chaves do seu namespace (o `messageKey`/`fixKey` de um item dele) e a parte da ajuda; `app/engines/registration.dart` registra a do Claude (`lib/engines/claude/diagnostics/`). O 409 da sonda (`engines.claude.diagnostics.probeInProgress`) é dito pela extensão; os outros erros, pelo núcleo — o equivalente da D-46 do web | ✅ |
| D-56 | Os números do seguir ao vivo no app | a B-39 pedia "teto de linhas na vista" sem o número, e o do web (20 000, D-36) é de um navegador de mesa | B-39 | **2026-11-28** · decidido na execução da F4: teto de **5 000** linhas na vista do celular, as mais antigas saindo contadas, com "linhas mais antigas" recomeçando da primeira guardada; o resto como o web (D-36): desligado ao abrir, recusa nunca retentada sozinha, o socket que volta reassina uma vez do último cursor, buraco no `seq` relê a página, e "N linhas novas" conta desde a pausa da rolagem | ✅ |
| D-57 | De onde vem "Este aparelho", e o ack do seguir | o `WsClient` do app não expunha versão do servidor, limites, reconexões, último `gap` nem relógio — e não entregava o ack `diag.logs.following` a ninguém (o mesmo achado da D-36 no web) | B-37, B-45 | **2026-11-28** · decidido na execução da F4: o `WsClient` ganhou `stats` (`ConnectionStats`, em `core/network/`), alimentado pelo `connection.ready` (versão, limites, `ts` contra o relógio do aparelho), pela queda e pelo `session.attached` com `gap`; e o `diag.logs.following` passou a ir aos observadores, como o `transcript.following` | ✅ |
| D-58 | O ritmo da saúde no app | a D-16 e a D-19 diziam "a cada 60 s com a tela visível" e "verifica na hora ao voltar"; a D-48 do web dava o recuo e o que é inalcançável | B-43, B-44 | **2026-11-28** · decidido na execução da F4: um `GET` a cada 60 s só com o app em primeiro plano **e** a Saúde no topo (outra página por cima pausa, pelo `RouteAware`), e um `GET` na hora ao voltar do segundo plano; inalcançável é `NETWORK_UNREACHABLE`, `SERVICE_UNAVAILABLE` ou `INTERNAL_ERROR`, com recuo de 2 s a 60 s; o último relatório bom fica em memória pela vida do app; o `429` lê o `retryAfterSeconds` do envelope (o cliente HTTP não expõe cabeçalho), e dois toques são uma chamada | ✅ |
| D-59 | O ping como item da saúde no app | o app já tinha a ida e volta do esqueleto (`/ping`, feature `session`); a B-45 pedia o tempo e o histórico | B-45 | **2026-11-28** · decidido na execução da F4: o ping é o da feature `session` (pelo barril), medido pelo aparelho do envio ao `diag.pong` do **mesmo** `nonce`, com as 10 últimas idas e voltas; com o socket fora de `ready`, o botão fica desabilitado com a explicação, antes do toque (a D-45 do web) | ✅ |
| D-60 | Os filtros no app | a B-38 listava os filtros, não como um celular os escolhe; o endereço com valor ilegível tinha aviso no web (D-24) | B-38 | **2026-11-28** · decidido na execução da F4: uma folha inferior com rascunho, aplicado só em "Aplicar" — o seletor de nível mínimo e os chips de níveis exatos com a contagem das facetas, módulo e operação por facetas (com "todas as operações de {agent}", D-35), período **só por atalhos** (15 min, uma hora, desde o reinício), termos com `!` e os chips de `traceId`/`sessionId`/`userId`; o endereço `/logs?…` dá só o filtro inicial, e o valor que o app não lê é deixado de fora em silêncio — um erro que aponta para o seu trace nunca cai numa tela que recusa abrir | ✅ |
| D-61 | O que repete sozinho quando falha | o Riverpod 3 repete um provider que falhou, por padrão, com timers — a tela mostrava o erro e repetia por trás | B-37, B-40 | **2026-11-28** · decidido na execução da F4: capacidades, nível, facetas e cadeia nunca repetem sozinhos (`retry` nulo, como o `engineCatalogue`); "tentar de novo" é da tela. A única repetição automática é a da saúde inalcançável, com o recuo da D-58 | ✅ |
| D-62 | O gerador do app apagava o código gerado das extensões de motor | `node scripts/mobile.mjs generate` apaga todo `.g.dart` de `lib/` antes do build, mas só reconstruía `app/`, `core/` e `features/`: os providers de `lib/engines/` (os do plano 16 e a sonda) sumiam a cada geração | B-45 | **2026-11-28** · decidido na execução da F4: `lib/engines/**.g.dart` entrou nas saídas do gerador (`GENERATED_OUTPUTS` em `scripts/mobile.mjs`) — achado de fora da fase, corrigido porque a sonda é um provider da extensão | ✅ |

### D-53 a D-62 — decididas na execução da F4

Decisões que a F4 tomou sozinha, porque o texto da fase não as fechava ou porque o código do app não
entregava o que ela pedia. Cada uma diz, na tabela acima, o gap e o resultado; o efeito no plano está
no [progresso](progress.md#decisões-tomadas-durante-a-execução).

- **D-53** — o compartilhamento é um canal próprio, sem pacote novo, e o arquivo espera numa pasta só.
- **D-54** — o "ver nos logs" do erro comum é oferecido pela feature, num escopo do `core/`.
- **D-55** — o registro de extensões da saúde no app, com a tradução das chaves do motor.
- **D-56** — 5 000 linhas na vista do celular; o resto do seguir como o web.
- **D-57** — `WsClient.stats` e o ack `diag.logs.following` aos observadores.
- **D-58** — o ritmo da saúde: em primeiro plano e no topo, recuo de 2 s a 60 s, `429` pelo envelope.
- **D-59** — o ping da saúde é o da feature `session`, medido pelo `nonce`.
- **D-60** — a folha de filtros, o período por atalhos e o endereço que não recusa.
- **D-61** — nada repete sozinho, salvo a saúde inalcançável.
- **D-62** — o gerador do app passa a reconstruir `lib/engines/`.

### D-18 — o app ganha a tela de logs

Com o seguir ao vivo no WebSocket ([D-04](#d-04--seguir-ao-vivo-long-poll-http-stream-no-websocket-ou-sse)),
o contrato `diag.logs.*` chega ao Dart de qualquer forma. A pergunta foi o que o app faz com ele:
só tipos e parse, sem tela; um canal só do web; ou uma tela no app.

Opções apresentadas: **(a)** só o ao vivo, com filtro de nível e o JSON ao tocar; **(b)** ao vivo,
filtros e a cadeia do `traceId`, sem exportar nem mudar o nível; **(c)** a tela inteira, igual ao web.

**Decidido em 2026-11-28: (c).** O operador que está longe da máquina tem no celular o mesmo
visualizador do web. Consequências assumidas:

- uma fase própria ([F4](F4-mobile-diagnostics.md)), antes do E2E, com testes unit, widget e
  integração no app e cobertura de 90 % como em todo o resto;
- o app passa a saber quem é operador (`GET /diagnostics/capabilities`) e a esconder a entrada de
  quem não é, com a mesma explicação do web;
- a exportação, no app, é o compartilhamento do sistema com o arquivo `.jsonl`, pela mesma rota e a
  mesma trilha do web;
- o "ver nos logs" entra no estado de erro comum do app, com o `traceId` do envelope;
- `pnpm test:e2e:mobile` prova a tela pela porta do usuário (B-42), além do contrato.

### D-19 — o app ganha a tela de saúde

Na D-18 a saúde ficou só no web, por ter sido a pergunta só sobre logs. O usuário reviu no mesmo dia:
**a tela de saúde também vai ao app**.

**Decidido em 2026-11-28.** O que vale no web vale no app:

- **quem vê o quê** é a [D-09](#d-09--quem-vê-o-quê-na-saúde) — todo autenticado vê o estado, a
  explicação e o que fazer; os detalhes da máquina e a sonda são do operador, e o filtro é do backend;
- **cache e ritmo** são a [D-16](#d-16--cache-e-frequência), com "tela visível" lido como app em
  primeiro plano e a página no topo;
- **a sonda do Claude** é da extensão do motor no app (`mobile/lib/engines/claude/`), como no web
  ([D-17](#d-17--ajuste-às-diretivas-do-plano-28));
- **"Este navegador" vira "Este aparelho"**, e é dali que se chega à tela de diagnóstico que o app
  já tem (05 · B-11) — ela não é duplicada nem absorvida;
- **a navegação** segue a [D-08](#d-08--logs-e-saúde-uma-entrada-ou-duas): uma entrada que abre a
  Saúde, com Logs ao lado; quem não é operador vê Logs com a explicação, como no web.

Tarefas novas B-43…B-45 na [F4](F4-mobile-diagnostics.md); a B-41 passa a cobrir as duas telas, e a
B-42 da [F5](F5-e2e.md) prova a saúde no app pela porta do usuário.

---

## F5 — E2E

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-63 | Como o e2e faz cada check da saúde falhar, e de onde vem a rajada de log | a B-34 pedia "o backend roteirizado finge a dependência fora" e a B-33 "um gatilho de rajada", sem dizer a forma; o push sem credencial é `warn` no produto, não `fail` | B-33, B-34, B-42 | **2026-11-28** · decidido na execução da F5: uma porta de teste do backend roteirizado, `/e2e/diagnostics` (`backend/test/e2e/diagnostics-door.ts`, montada só pelo `scripted-main.ts`, no molde do dublê de push). `PUT /health-faults` põe atrás de um interruptor, depois do `compile`, as portas que os checks leem — `DatabaseProbe` (`false`), `AllowlistInspector` (ilegível), `PushReadiness` (`false`), `IdentityProbe` (inalcançável) e o `describe()` do motor padrão sem versão (a "CLI ausente", `HEALTH_AGENT_NOT_INSTALLED`): o check roda e julga, só a resposta da porta é do dublê. O push sem credencial fica em **`warn`**, como a B-25 o julga (tudo o mais funciona sem ele) — o S-121 espera `warn` para ele e `fail` para os outros quatro. `POST /log-burst` escreve pelo logger do produto, de uma vez, 2 500 linhas `debug` de 15 KB (mais que o anel de 32 MB: o que vinha antes sai antes de ser enviado, o `gap`) e depois 4 000 linhas `info` numeradas, com uma etiqueta que a spec busca | ✅ |
| D-64 | O limiar curto do nível elevado, e onde o S-120 vê o indicador e a trilha | a B-33 pedia "o limiar curto do stack de teste"; o mínimo do produto é um minuto; a status bar só existe no workbench (D-33); a tela de auditoria do web não lista os fatos da conta de diagnóstico | B-33 | **2026-11-28** · decidido na execução da F5: `RC_LOG_LEVEL_ELEVATED_WARN_MINUTES=1` (o piso) no `ephemeralEnvironment` — stack principal, de limites e do app; a variável já estava documentada, nada novo no `.env.example`. O S-120 espera o `warn` consultando `GET /diagnostics/health` (até 150 s, nunca um `sleep`); o indicador é a marca da navegação **e** o item da status bar do workbench; "voltar" é o do próprio item; as duas entradas da trilha são lidas por `GET /audit-events?kind=diagnostics.logLevelChanged` | ✅ |
| D-65 | Onde o S-117 digita o segredo, e como prova que ele não aparece | "num campo e num prompt" não dizia qual campo, nem com que forma de credencial | B-32 | **2026-11-28** · decidido na execução da F5: o campo é o comando do teste de regras (`/rules/test`) com um cabeçalho `Authorization: Bearer …` — vai no corpo do `POST`, que o backend loga em `debug` —, e o prompt leva um JWT colado num turno. A prova é sobre as linhas que **carregaram** o segredo — filtradas por `<marcador> [REDACTED]`, então nunca uma vista vazia —: a lista, a linha aberta, a cadeia do `traceId`, o arquivo exportado e a busca pelo próprio segredo, que não acha nada. Os dois valores entram um a um no `.gitleaks.toml` | ✅ |
| D-66 | O que é "sem atraso perceptível" e "durante a rajada" no S-119 | a B-33 não dava número nem a forma de medir | B-33 | **2026-11-28** · decidido na execução da F5: a metade da connection é provada num socket da suíte (o contrato), que segue a rajada e tem uma sessão aberta: um turno `text-turn` mandado depois do primeiro lote termina em menos de 1,5 s **e** antes do lote com a última linha — os frames da sessão não esperam o log. A metade da tela: com o seguir ligado, um clique e uma tecla respondidos em até 2 s enquanto a última linha ainda não chegou, a rajada inteira na lista, e o divisor de `gap` no topo do que o seguir trouxe | ✅ |
| D-67 | Quem é o "B" do S-118, e qual é o clique do S-124 | a B-32 dizia "dois usuários" e "um erro provocado pela UI" | B-32 | **2026-11-28** · decidido na execução da F5: B é o `approver` do realm de teste (o `dev` é o operador, `RC_OPERATOR_SUBS`); "não lê linha nenhuma" vale na tela, que explica traduzida, e nas duas portas (`403 FORBIDDEN` no HTTP, `FORBIDDEN` no `diag.logs.follow`); o operador lê as linhas de B pelo `userId` (a linha `ws connection authenticated` o leva). O clique do S-124 é o "Tentar de novo" do erro de uma pasta fora da allowlist; o trace que o erro mostra tem de ser o de uma das recusas daquele clique | ✅ |
| D-68 | O compartilhamento e a "ação" no e2e do app | a B-42 pedia "a exportação abre o compartilhamento" e "provoca uma ação e vê a linha dela chegar"; o seletor do sistema por cima do app para os quadros, e nenhum teste de widget aperta botão do sistema operacional | B-42 | **2026-11-28** · decidido na execução da F5: o outro lado do canal `remote_claude/share` responde no teste (como o `devices_test.dart` entrega a chegada do push): tudo do botão ao canal, o arquivo escrito para quem recebe incluído, é o código entregue, e o arquivo é lido de volta. A ação é uma pasta fora da allowlist pedida pela mesma pessoa, pela API, com uma etiqueta no caminho; o app filtra por ela pela folha de filtros e segue ao vivo pelo socket dele. O não operador é um cenário próprio (`mobile-diagnostics-not-operator.json`); a saúde do app usa o banco (o push já é `warn` na stack do app, que aponta para `.invalid`) | ✅ |
| D-69 | O disco com o armazém de checkpoints ainda não criado | o e2e da F5 mostrou que, numa instalação nova, o `disk` dava `fail` com `HEALTH_CHECK_CRASHED`: o diretório dos checkpoints só nasce no primeiro snapshot, e o `statfs` dele lançava `ENOENT` | B-25, S-99 | **2026-11-28** · decidido no fechamento da F5: o `nodeDiskSpace` mede o ancestral mais próximo que existe — o disco em que o diretório vai nascer —, e para na raiz; qualquer outro erro continua sendo a falha do check | ✅ |

### D-63 a D-69 — decididas na execução da F5

Decisões que a F5 tomou sozinha, porque o texto da fase não as fechava. Cada uma diz, na tabela acima,
o gap e o resultado; o efeito no plano está no [progresso](progress.md#decisões-tomadas-durante-a-execução).

- **D-63** — a porta de teste `/e2e/diagnostics`: as dependências da saúde caídas uma a uma, e a rajada.
- **D-64** — o limiar de um minuto no stack de teste; o indicador, a volta e a trilha do S-120.
- **D-65** — o campo e o prompt do S-117, e a prova sobre as linhas que carregaram o segredo.
- **D-66** — "sem atraso" medido no contrato; "durante a rajada" medido na tela.
- **D-67** — o `approver` é o B do S-118; o "Tentar de novo" é o clique do S-124.
- **D-68** — o canal de compartilhar respondido no teste do app, e a ação etiquetada.
- **D-69** — o disco medido pelo ancestral que existe, enquanto o armazém de checkpoints não nasce.

---

## Ao decidir

1. Marque a linha com ✅ e preencha **Resultado**: a data, a escolha e o que ela muda.
2. Atualize o documento normativo correspondente — ou abra uma
   [ADR](../../architecture/shared/00-decisions.md), quando a decisão muda uma escolha de
   arquitetura. Decisão registrada só aqui é decisão que o resto do repositório não conhece.
3. Rode `pnpm plan progress 18`: o contador desta tabela sai daqui, no
   [progresso do plano](progress.md) e no [progresso geral](../progress.md).
4. Decisão que **bloqueia** fase sai da tabela de bloqueios do
   [progresso geral](../progress.md) no mesmo momento.

## Convenções

- `D-nn` é sequencial **no plano inteiro** e nunca é reaproveitado — decisão descartada mantém
  o número, com o motivo em **Resultado**.
- Fase sem decisão em aberto **diz isso**, com uma linha própria. Silêncio não é ausência.
- Decisão descoberta durante a execução entra aqui; a mudança que ela causou no plano vai para o
  [progresso](progress.md). Uma é a escolha, a outra é o efeito.

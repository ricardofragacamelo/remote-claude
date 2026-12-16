# Plano 32 — Matriz de cenários

Exigida pelo [Estágio 0 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-0--plano-e-matriz-de-cenários).
**Escrita antes do código**, enumerada pelas seis dimensões.

Plano: [README.md](README.md) · Progresso: [progress.md](progress.md)

**Dimensões:** `eq` equivalência · `fron` fronteira · `err` erro · `est` transição de estado ·
`conc` concorrência · `idem` idempotência

**Estado:** ⬜ não escrito · 🟡 escrito, falhando · ✅ passando · ⛔ bloqueado

Semente: o [§20 da proposta](../../discovery/02-workflow-de-sessoes.md) (revisão de 2026-12-06),
na parte que é deste plano — o trabalho encadeado é do 34, a troca de execuções do 33, as respostas
automáticas do 35 —, completada com a dimensão motor do §10.13 da
[proposta de múltiplos motores](../../discovery/03-multiplos-motores-de-agente.md) e com os códigos
de erro decididos em [decisions.md](decisions.md).

---

## Normas e contrato — B-01…B-04

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-01 | a ADR, backend/03 (módulo `workflow` e as fronteiras), backend/05 (as tabelas) e o 04 (os códigos novos) existem, e todo link novo resolve (`pnpm docs:check`) | eq | unit | — | B-01 | ✅ |
| S-02 | o schema `workflow@1` aceita os exemplos do §6.1 e do §13.2 da proposta **inteiros** — com as ações do 34, do 35 e do 37 (D-07) —, e recusa `format` ausente, `steps` vazio e um passo sem `action` | eq | unit | `INVALID_INPUT` | B-02 | ✅ |
| S-03 | o schema `run@1` aceita um registro com um passo de cada estado e recusa `status` fora da lista do §8.3; os tipos gerados saem iguais em TS e Dart (`pnpm contracts:check`) | eq | unit | — | B-02 | ✅ |
| S-04 | as respostas REST e os frames `workflow.watch`/`workflow.unwatch` e `workflow.*Updated` saem iguais em TS e Dart; os frames novos estão no `contracts-guards.spec.mjs` da raiz | eq | unit | — | B-03 | ✅ |
| S-05 | os códigos `WORKFLOW_NOT_FOUND`, `WORKFLOW_RUN_NOT_FOUND`, `WORKFLOW_CHANGED`, `WORKFLOW_INVALID`, `WORKFLOW_NOT_ACTIVE`, `WORKFLOW_HELD_QUEUE_FULL`, `WORKFLOW_WATCH_LIMIT`, `WORKFLOW_ALREADY_RUNNING`, `WORKFLOW_ACTIVATION_STALE`, `WORKFLOW_RUN_STATE_CONFLICT`, `WORKFLOW_REMEDIATION_STALE`, `WORKFLOW_IMPORT_UNSUPPORTED` estão no catálogo das três pontas, com o status do 04 | eq | unit | — | B-03 | ✅ |
| S-06 | `structuredOutput` está em `EngineCapabilities`, no `GET /engines` e no `session.started`; o adapter do Claude a declara `true` e o motor de teste, configurável | eq | unit | — | B-04 | ✅ |

## A leitura do texto — B-05

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-07 | o YAML do §6.1 é lido numa definição com o gatilho, os limites e os passos na ordem do texto; o primeiro passo é o de entrada | eq | unit | — | B-05 | ✅ |
| S-08 | o texto guardado é **byte a byte** o recebido: comentários, linhas em branco, aspas e a ordem das chaves sobrevivem à leitura e à gravação | idem | unit | — | B-05 | ✅ |
| S-09 | `next` omitido aponta o passo seguinte; `next: end` encerra com sucesso; `next: { fail: "motivo" }` encerra com falha; o último passo sem `next` encerra com sucesso | eq | unit | — | B-05 | ✅ |
| S-10 | duração `30s`, `5m`, `2h`, `1h30m` vira milissegundos; `0s`, `-5m`, `5x` e `999999h` são erro com o caminho do campo | fron | unit | `INVALID_INPUT` | B-05 | ✅ |
| S-11 | `~/projects/app` é expandido para o home do usuário do backend; `~outro/x` é recusado | err | unit | `INVALID_INPUT` | B-05 | ✅ |

## O schema — B-06

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-12 | um texto que não é YAML (tabulação misturada, chave duplicada) dá um erro com linha e coluna, e nenhuma definição | err | unit | — | B-06 | ✅ |
| S-13 | `format: remote-claude/workflow@2` é "formato futuro"; `format: outra-coisa@1` é "formato desconhecido"; os dois nunca são lidos "do jeito que der" | err | unit | — | B-06 | ✅ |
| S-14 | ação que a proposta não conhece (`action: frobnicate`) é `workflow.error.unknownAction` com `params.action` e a linha | err | unit | — | B-06 | ✅ |
| S-15 | gatilho que a proposta não conhece (`on: nope`) é `workflow.error.unknownTrigger` com `params.trigger` | err | unit | — | B-06 | ✅ |
| S-16 | campo a mais num passo é erro, apontado na linha dele; o `layout` no fim é aceito e ignorado pelo motor | eq | unit | — | B-06 | ✅ |
| S-17 | 20 erros no mesmo texto voltam todos em `errors[]`, cada um com `path`, `line`, `column` e `messageKey`, na ordem do texto | fron | unit | — | B-06 | ✅ |
| S-237 | ação que o schema conhece mas esta instalação não executa (`action: email.send` antes do 37, `on: schedule`) é `workflow.error.actionUnavailable`/`triggerUnavailable` com o nome e `params.plan`; o workflow é salvo inválido e não ativa (D-07) | err | unit | `WORKFLOW_INVALID` | B-06 | ✅ |
| S-238 | uma versão salva inválida só por indisponibilidade ativa depois que o executor da ação é registrado (o teste registra um falso): a ativação revalida contra a instalação de agora | est | integration | — | B-06 | ✅ |

## Templates — B-07

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-18 | `{{ trigger.session.title }}`, `{{ inputs.spec }}`, `{{ steps.review.output.verdict }}`, `{{ run.id }}`, `{{ workflow.name }}` e `{{ now }}` interpolam com o contexto | eq | unit | — | B-07 | ✅ |
| S-19 | os filtros `bullets`, `json`, `truncate(n)`, `lower`, `upper`, `default("x")`, `date("…")` e `last` produzem o texto esperado; `truncate(0)` e `truncate(-1)` são erro | fron | unit | — | B-07 | ✅ |
| S-20 | filtro fora da lista (`{{ x \| shell }}`) e expressão com lógica (`{{ a if b }}`) são erro de validação | err | unit | — | B-07 | ✅ |
| S-21 | caminho que não existe é erro **de validação** quando dá para saber no texto (passo inexistente) e **erro do passo** na execução (campo ausente na saída), nunca string vazia | err | unit | — | B-07 | ✅ |
| S-22 | texto vindo de uma sessão entra delimitado por `<<< … >>>` e o delimitador dentro do texto é escapado, para não fechar o bloco antes da hora | err | unit | — | B-07 | ✅ |
| S-23 | interpolar o mesmo template com o mesmo contexto duas vezes dá o mesmo texto | idem | unit | — | B-07 | ✅ |

## Condições — B-08

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-24 | cada operador (`equals`, `notEquals`, `in`, `contains`, `startsWith`, `exists`, `isEmpty`, `lessThan`, `greaterThan`) dá verdadeiro e falso num par de exemplos | eq | unit | — | B-08 | ✅ |
| S-25 | `all`, `any` e `not` aninhados como no §6.7 avaliam como a tabela-verdade | eq | unit | — | B-08 | ✅ |
| S-26 | o primeiro `when` verdadeiro, na ordem do texto, decide; um `next` sem `when` que não é o último é erro de validação | est | unit | — | B-08 | ✅ |
| S-27 | `matches: "^fix(\\(.+\\))?:"` dá verdadeiro e falso num par de exemplos; um padrão que o RE2 não aceita (`(a)\\1`, `(?=x)`) é `workflow.error.patternInvalid` na validação (D-06) | eq | unit | — | B-08 | ✅ |
| S-28 | `lessThan` entre texto e número, e caminho ausente em `equals`, são falsos e logados em `debug` — nunca exceção | fron | unit | — | B-08 | ✅ |
| S-235 | padrão com 512 caracteres é aceito; com 513, `workflow.error.patternTooLong` com `params.max` | fron | unit | — | B-08 | ✅ |
| S-236 | `matches: "(a+)+$"` contra 100 000 `a` seguidos de `!` termina em tempo linear (abaixo de 500 ms mesmo sob a carga da suíte; medido: ~15 ms), falso | fron | unit | — | B-08 | ✅ |

## Validação semântica — B-09

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-29 | `goto` para passo inexistente é erro com o nome dele | err | unit | — | B-09 | ✅ |
| S-30 | passo que nenhum caminho alcança é erro | err | unit | — | B-09 | ✅ |
| S-31 | ciclo (`goto` para trás) sem `maxVisits` em algum passo do ciclo é erro; com `maxVisits: 3`, aceito | est | unit | — | B-09 | ✅ |
| S-32 | template que lê `steps.x.output` de um passo que não roda antes, em nenhum caminho, é erro | err | unit | — | B-09 | ✅ |
| S-33 | `session.questionAsked` com um `engine` que não tem a capacidade `questions` é **aviso** (não erro); `session.planProposed` sem `planApproval`, idem | eq | unit | — | B-09 | ✅ |
| S-34 | `output.schema` num passo cujo motor não tem `structuredOutput` é erro; `output.schema` num `session.prompt` é erro (D-25) | err | unit | — | B-09 | ✅ |
| S-35 | `maxCostUsd` com um motor cujo `cost` é `none` é erro | err | unit | — | B-09 | ✅ |
| S-36 | `engine` que não está registrado na instalação é erro com `params.engine` | err | unit | — | B-09 | ✅ |
| S-37 | `workspace` fora da allowlist de raízes é erro com o campo marcado, e o workflow é salvo inválido | err | integration | — | B-09 | ✅ |
| S-38 | `notify` que interpola `text`, `lastMessage`, `summary` ou `details` é erro (D-03 da proposta: o push não leva conteúdo) | err | unit | — | B-09 | ✅ |
| S-39 | `permissions` ausente num `session.start` é erro (D-24); `permissions: plan` é erro com a sugestão `read-only` (D-08); os cinco valores, `auto` inclusive, são aceitos | err | unit | — | B-09 | ✅ |
| S-234 | dois passos com o mesmo nome — no topo, ou um no topo e outro dentro de um sub-fluxo — é erro com os dois campos marcados; nome fora de `[a-z][a-z0-9-]*` (como `$end`) é erro | err | unit | `WORKFLOW_INVALID` | B-09 | ✅ |
| S-241 | `allow` sem `permissions: auto`, `auto` sem `allow` ou com a lista vazia, item sem escopo, `kind` desconhecido, `under` fora do `workspace` do passo e `kind` cujo alvo o motor não extrai são erros com o campo marcado (D-23) | err | unit | — | B-09 | ✅ |

## Limites e tetos — B-10

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-40 | sem `limits`, valem os padrões do §6.9 (`maxDepth` 3, `maxRunsPerHour` 10, `timeout` e `maxCostUsd` sem limite — D-84, `maxSessions` 10, `concurrency` skip, `maxParallel` 3, `maxVisits` 1) | eq | unit | — | B-10 | ✅ |
| S-41 | `maxSessions: 200` com o teto em 200 é aceito; `201` é erro "acima do teto da instalação" com `params.ceiling` | fron | unit | — | B-10 | ✅ |
| S-42 | `RC_WORKFLOW_MAX_DEPTH=0`, negativo ou não numérico derruba o boot com a variável no erro; ausente usa o padrão | err | unit | — | B-10 | ✅ |
| S-43 | as variáveis `RC_WORKFLOW_*` têm comentário no `.env.example` e entrada no catálogo gerado (`pnpm env:docs` sem diff) | eq | unit | — | B-10 | ✅ |

## Tabelas — B-11

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-44 | a migration sobe num banco vazio e num banco com os dados de todas as migrations anteriores; as restrições (`CHECK` de estado, únicos de versão e de chave de gatilho) existem | eq | integration | — | B-11 | ✅ |
| S-45 | apagar um workflow apaga as versões e ativações dele em cascata; apagar uma execução apaga passos, remediações, esperas e vínculos de decisão (não há tabela de usuário para cascatear — D-38) | est | integration | — | B-11 | ✅ |

## Workflows e versões — B-12

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-46 | criar grava a versão 1, inativa, com o texto, o hash, a forma parseada e a origem | eq | integration | — | B-12 | ✅ |
| S-47 | salvar um texto diferente cria a versão 2; a 1 continua igual, byte a byte | est | integration | — | B-12 | ✅ |
| S-48 | salvar o mesmo texto da versão mais recente não cria versão e devolve a mesma | idem | integration | — | B-12 | ✅ |
| S-49 | salvar com `If-Match: 1` quando a mais recente é a 2 dá `412` com `params.currentVersion: 2` e o diff | conc | integration | `WORKFLOW_CHANGED` | B-12 | ✅ |
| S-50 | duas gravações simultâneas com `If-Match: 1`: uma cria a versão 2, a outra recebe `412`; nunca duas versões 2 | conc | integration | `WORKFLOW_CHANGED` | B-12 | ✅ |
| S-51 | salvar sem `If-Match` dá `428` | err | integration | `PRECONDITION_REQUIRED` | B-12 | ✅ |
| S-52 | apagar um workflow com execuções é lógico: some da lista, as versões que elas usaram continuam legíveis pela execução | est | integration | — | B-12 | ✅ |

## Execuções no banco — B-13

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-53 | uma transição grava o estado da execução, a posição, o custo e a linha nova da linha do tempo na mesma transação | eq | integration | — | B-13 | ✅ |
| S-54 | uma falha no meio da transação (banco recusa a linha do passo) não deixa o estado da execução avançado | err | integration | — | B-13 | ✅ |
| S-55 | a linha do tempo volta na ordem de `seq`, com `visit` e `attempt` quando o passo rodou mais de uma vez | eq | integration | — | B-13 | ✅ |
| S-56 | duas transições da mesma execução com a mesma versão da linha: uma passa, a outra é recusada e relê | conc | integration | — | B-13 | ✅ |
| S-57 | a chave `(workflowId, eventId)` repetida é recusada pelo banco, sem segunda execução | idem | integration | — | B-13 | ✅ |

## Rotas de definição — B-14

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-58 | `GET /workflows` lista os do usuário com nome, versão mais recente, versão ativa, válido e o estado do interruptor global | eq | integration | — | B-14 | ✅ |
| S-59 | `GET /workflows/:id` de outra pessoa dá `404` (não revela que existe) | err | integration | `WORKFLOW_NOT_FOUND` | B-14 | ✅ |
| S-60 | ativar a versão 2 com o `contentHash` dela liga o workflow; a ativação entra no histórico com quem e quando | est | integration | — | B-14 | ✅ |
| S-61 | ativar com um `contentHash` que não é o da versão dá `409` | conc | integration | `WORKFLOW_ACTIVATION_STALE` | B-14 | ✅ |
| S-62 | ativar uma versão inválida dá `409` | err | integration | `WORKFLOW_INVALID` | B-14 | ✅ |
| S-63 | salvar uma versão nova de um workflow ativo não muda a versão ativa (§15.1) | est | integration | — | B-14 | ✅ |
| S-64 | desativar duas vezes responde `204` as duas, e a segunda não grava nada no histórico | idem | integration | — | B-14 | ✅ |
| S-65 | `PUT /workflows/pause { paused: true }` liga o interruptor; repetir não muda nada; `false` desliga | idem | integration | — | B-14 | ✅ |
| S-66 | `POST /workflows/validate` devolve os erros e avisos sem gravar nada | eq | integration | — | B-14 | ✅ |

## Fatos da sessão — B-15

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-67 | abrir, concluir um turno, perguntar, propor um plano, concluir uma ferramenta e fechar uma sessão publicam os seis fatos no barramento, cada um com `eventId` único e payload do domínio | eq | integration | — | B-15 | ✅ |
| S-68 | um ouvinte que lança exceção não derruba o turno nem os outros ouvintes, e o erro é logado | err | unit | — | B-15 | ✅ |
| S-69 | o `session` não importa `workflow` (lint de arquitetura) | eq | unit | — | B-15 | ✅ |
| S-70 | o fato de pergunta leva a `interaction` canônica, nunca o nome da ferramenta do motor (`pnpm neutral:check`) | eq | unit | — | B-15 | ✅ |

## A origem da sessão — B-16

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-71 | uma sessão aberta por workflow grava `origin: workflow`, a execução, o item e a profundidade; uma aberta pela tela, `origin: human` | eq | integration | — | B-16 | ✅ |
| S-72 | `session.started` e a lista de sessões levam `origin`, `workflowRunId` e `item` quando há | eq | integration | — | B-16 | ✅ |
| S-73 | as linhas de `session_origins` anteriores à migration leem como `origin: human` | est | integration | — | B-16 | ✅ |

## Gatilhos — B-17

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-74 | `session.turnCompleted` com `where: { workspace, lastMessage: { contains } }` dispara só para a pasta e as subpastas, e só com o texto | eq | integration | — | B-17 | ✅ |
| S-75 | um workflow inativo, ou com a versão ativa inválida, não entra no índice | est | unit | — | B-17 | ✅ |
| S-76 | ativar, desativar, apagar e ativar outra versão atualizam o índice sem reiniciar o backend | est | integration | — | B-17 | ✅ |
| S-77 | disparo manual com os `inputs` certos cria a execução e devolve `202` com o id | eq | integration | — | B-17 | ✅ |
| S-78 | disparo manual com `input` faltando, de tipo errado ou a mais dá `400` com cada campo em `details[]` | err | integration | `INVALID_INPUT` | B-17 | ✅ |
| S-79 | disparo manual de um workflow inativo dá `409` | err | integration | `WORKFLOW_NOT_ACTIVE` | B-17 | ✅ |
| S-80 | `permission.requested` como gatilho só pode ter ações de aviso; um `session.start` sob ele é erro de validação (§12) | err | unit | — | B-17 | ✅ |

## Admissão — B-18

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-81 | `concurrency: skip` com uma execução rodando descarta o evento; o disparo manual dá `409` | conc | integration | `WORKFLOW_ALREADY_RUNNING` | B-18 | ✅ |
| S-82 | `concurrency: queue` põe a segunda execução em `queued` e a começa quando a primeira termina | est | integration | — | B-18 | ✅ |
| S-83 | `maxRunsPerHour: 2`: o terceiro evento na mesma hora é descartado e contado; o manual dá `429` com `retryAfterSeconds` | fron | integration | `RATE_LIMITED` | B-18 | ✅ |
| S-84 | uma sessão aberta pelo workflow A dispara o workflow B, que tem `session.origin` padrão (`any`, D-16), com a profundidade + 1; com `origin: human`, não dispara | eq | integration | — | B-18 | ✅ |
| S-85 | com o `session.origin` padrão, a cadeia A → B → C → D para na profundidade `maxDepth: 3`, e a quarta é descartada com o motivo logado | fron | integration | — | B-18 | ✅ |
| S-86 | com o interruptor global ligado, o evento vai para a fila da pausa e nenhuma execução nasce (D-18); o manual responde `202 { held: true }` | est | integration | — | B-18 | ✅ |
| S-87 | o mesmo `eventId` entregue duas vezes cria uma execução só | idem | integration | — | B-18 | ✅ |
| S-88 | dois workflows casando o mesmo evento criam duas execuções, uma para cada | conc | integration | — | B-18 | ✅ |
| S-252 | `concurrency: parallel, maxParallel: 2`: três eventos seguidos põem duas execuções em `running` e descartam o terceiro, contado; o manual acima do limite dá `409` com `params.maxParallel` (D-17) | conc | integration | `WORKFLOW_ALREADY_RUNNING` | B-18 | ✅ |
| S-253 | `maxParallel: 1` se comporta como `skip`; `maxParallel` acima de `RC_WORKFLOW_MAX_PARALLEL` é erro com `params.ceiling`; `maxParallel` com `concurrency` que não é `parallel` é erro de validação | fron | unit | — | B-18 | ✅ |
| S-254 | duas execuções paralelas abrem sessões próprias, o lock por `run_id` não as serializa, e as sessões das duas contam no teto da instalação — a terceira sessão sem vaga espera com `noCapacity` | conc | integration | — | B-18 | ✅ |
| S-255 | pausado, o 21º disparo do mesmo workflow é descartado e contado, e o manual dá `409` com `params.max`; um disparo guardado há mais de 24 h é descartado no esvaziamento e pela varredura | fron | integration | `WORKFLOW_HELD_QUEUE_FULL` | B-18 | ✅ |
| S-256 | despausar esvazia a fila por ordem de chegada, cada disparo passando de novo pela admissão: com `skip`, só o primeiro roda e os outros são descartados e contados; `maxRunsPerHour` vale | est | integration | — | B-18 | ✅ |
| S-257 | o mesmo `eventId` guardado duas vezes vira um disparo só; despausar duas vezes (duas telas) esvazia uma vez | idem | integration | — | B-18 | ✅ |
| S-258 | um evento que chega enquanto a fila esvazia entra depois dos guardados | conc | integration | — | B-18 | ✅ |
| S-259 | desativar ou apagar um workflow durante a pausa descarta os disparos guardados dele; ativar outra versão faz os guardados rodarem com a versão ativa no esvaziamento | est | integration | — | B-18 | ✅ |
| S-260 | sem `timeout` nem `maxCostUsd`, no texto e na instalação, a execução não tem limite de um nem de outro: não para, não avisa dos 80 % e o preflight não estima (D-84) | fron | unit | — | B-10 | ✅ |
| S-261 | com `RC_WORKFLOW_MAX_TIMEOUT` vazio qualquer duração é aceita, mesmo além do maior timer do Node (24,8 dias); com teto da instalação, ele vale para quem não informou (D-84) | fron | unit | — | B-10 | ✅ |
| S-262 | um `maxCostUsd` lido de uma entrada vazia é sem limite; escrito e sem ser um número positivo (`x`, `0`, `-5`, `12,50`) é recusado com o campo (D-84) | err | unit | `INVALID_INPUT` | B-21 | ✅ |
| S-263 | um `verify` sem `timeout` roda até terminar, e a regra "durante a execução" de uma execução sem prazo é retirada no fim dela (D-84) | est | unit | — | B-21 | ✅ |
| S-264 | um modelo roda sem orçamento nem tempo; um orçamento zero ou negativo é recusado, nunca descartado (D-84) | err | integration | `INVALID_INPUT` | B-21 | ✅ |
| S-265 | a ativação diz que a versão não tem limite de tempo, de custo, ou de nenhum dos dois (D-84) | eq | unit | — | B-36 | ✅ |
| S-266 | um workflow sem `limits` roda até o fim sem limite de tempo nem de custo (D-84) | eq | e2e | — | B-45 | ✅ |
| S-267 | web: um modelo roda com o orçamento vazio, sem limites; um orçamento zero é recusado no campo (D-84) | err | e2e | `INVALID_INPUT` | B-45 | ✅ |

## O gatilho `files.changed` — B-48

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-245 | criar, alterar e apagar arquivos sob a pasta observada, casando `paths`, dispara **uma** execução depois do debounce, com `changes[]` (`path` relativo, `change`) | eq | integration | — | B-48 | ✅ |
| S-246 | 500 mudanças em 5 s viram um fato só; acima de 1 000 caminhos, os primeiros e `truncated: true`; mudanças em `.git`, `node_modules` e no que o `.gitignore` ignora não disparam | fron | integration | — | B-48 | ✅ |
| S-247 | `workspace` fora da allowlist e `debounce` fora de 1 s…60 s são erros de validação; a pasta que some com o workflow ativo derruba o observador, avisa o dono (`workflowWatchLost`), loga em `warn`, e ele volta quando a pasta volta | err | integration | — | B-48 | ✅ |
| S-248 | ativar o 21º workflow `files.changed` com `RC_WORKFLOW_MAX_WATCHERS=20` dá `409` com `params.max`, e nada é observado | fron | integration | `WORKFLOW_WATCH_LIMIT` | B-48 | ✅ |
| S-249 | ativar liga o observador, desativar e apagar o desligam, outra versão troca o filtro — sem reiniciar; no boot, os ativos voltam a ser observados | est | integration | — | B-48 | ✅ |
| S-250 | a sessão aberta pela execução edita a pasta observada: com `concurrency: skip`, a mudança dela não começa outra execução enquanto a primeira roda, e `maxRunsPerHour` corta o laço | conc | integration | — | B-48 | ✅ |
| S-251 | sem nenhuma tela conectada, a mudança na pasta dispara o workflow do mesmo jeito | eq | integration | — | B-48 | ✅ |

## O executor — B-19

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-89 | `queued → running → succeeded` num fluxo de dois passos com `next` omitido | est | unit | — | B-19 | ✅ |
| S-90 | `next: { fail: "x" }` leva a `failed` com o motivo no registro | est | unit | — | B-19 | ✅ |
| S-91 | o `when` verdadeiro escolhe o `goto`; o "senão" é o último | eq | unit | — | B-19 | ✅ |
| S-92 | `goto` para trás com `maxVisits: 3` roda o passo três vezes e, na quarta, segue o `onExhausted` | fron | unit | — | B-19 | ✅ |
| S-93 | `onExhausted` ausente leva a `failed` com `limitExceeded`, `params.limit: maxVisits` | err | unit | — | B-19 | ✅ |
| S-94 | `onError: continue` segue para o próximo; `onError: { goto: x }` vai para `x`; o padrão `fail` falha a execução | eq | unit | — | B-19 | ✅ |
| S-95 | cada passo executado vira uma linha da linha do tempo, com início, fim, estado e saída | eq | integration | — | B-19 | ✅ |
| S-96 | o executor grava a transição **antes** de agir: uma falha ao abrir a sessão deixa o passo `failed`, nunca `pending` com a sessão aberta | err | integration | — | B-19 | ✅ |
| S-97 | uma execução por vez em cada executor: duas chamadas para a mesma execução não rodam o mesmo passo duas vezes (advisory lock) | conc | integration | — | B-19 | ✅ |

## Esperas e prazos — B-20

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-98 | uma execução esperando o fim de um turno fica `waiting`, com a espera no banco, sem timer nem promessa pendurada | est | integration | — | B-20 | ✅ |
| S-99 | o fato esperado acorda a execução no passo certo | est | integration | — | B-20 | ✅ |
| S-100 | `timeout: 30s` de um passo vence no instante (scheduler falso) e o passo falha com `timeout` | fron | unit | — | B-20 | ✅ |
| S-101 | o fato chega no mesmo instante em que o prazo vence: só um vence, e o outro é ignorado | conc | unit | — | B-20 | ✅ |

## Limites e custo — B-21

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-102 | o custo de cada turno das sessões da execução soma no total e no passo | eq | integration | — | B-21 | ✅ |
| S-103 | cruzar 80 % do `maxCostUsd` gera um aviso uma vez só, mesmo com vários turnos acima | idem | integration | — | B-21 | ✅ |
| S-104 | cruzar 100 % no meio de um turno interrompe a sessão e deixa a execução `failed` com `limitExceeded`; o feito fica | fron | integration | — | B-21 | ✅ |
| S-105 | o `timeout` da execução vence e ela para no ponto seguro, com `limitExceeded`, `params.limit: timeout` | fron | integration | — | B-21 | ✅ |
| S-106 | `maxSessions: 2` recusa a terceira sessão com `limitExceeded` antes de abri-la | fron | integration | — | B-21 | ✅ |

## Reinício do backend — B-22

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-107 | uma execução esperando decisão ou prazo antes de reiniciar continua esperando depois, e o prazo é recalculado do que restava | est | integration | — | B-22 | ✅ |
| S-108 | uma execução cuja sessão morreu com o processo fica `interrupted`, com o erro `interrupted` e as remediações `resumeConversation` (se o motor tem `resume`), `retry` e `stop` | est | integration | — | B-22 | ✅ |
| S-109 | com um motor sem `resume`, a remediação `resumeConversation` não é oferecida | eq | unit | — | B-22 | ✅ |
| S-110 | reiniciar duas vezes seguidas não duplica o erro nem as remediações | idem | integration | — | B-22 | ✅ |

## Erros e remediações genéricas — B-23

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-111 | todo erro tem `kind`, `message` (por `messageKey`), `details`, `remediations`, em qualquer passo | eq | unit | — | B-23 | ✅ |
| S-112 | `retry` roda de novo o passo que falhou, igual, e a execução volta a `running` no mesmo registro | est | integration | — | B-23 | ✅ |
| S-113 | `raiseLimitAndContinue` com um teto acima do da instalação é recusado; dentro dele, segue de onde parou | fron | integration | `INVALID_INPUT` | B-23 | ✅ |
| S-114 | `resumeConversation` reabre a conversa da sessão que caiu, com o prompt de retomada, em vez de abrir outra | est | integration | — | B-23 | ✅ |
| S-115 | `stop` fecha como `stopped`, guardando o feito | est | integration | — | B-23 | ✅ |
| S-116 | aplicar uma remediação que o erro não oferece, ou num erro já remediado, dá `409` com quem remediou | err | integration | `WORKFLOW_REMEDIATION_STALE` | B-23 | ✅ |
| S-117 | a mesma remediação aplicada em duas telas no mesmo instante: uma vale, a outra recebe `409` | conc | integration | `WORKFLOW_REMEDIATION_STALE` | B-23 | ✅ |

## Trilha, log e avisos — B-24

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-118 | ativação, disparo, controle e remediação viram linhas da trilha com quem e de onde | eq | integration | — | B-24 | ✅ |
| S-119 | cada borda nova loga em `debug` com ids, estados e tamanhos, e nenhum prompt, saída ou texto do workflow (asserção no log capturado) | eq | integration | — | B-24 | ✅ |
| S-120 | `notifyOn: [runFinished, runFailed]` manda push e central no fim, com o nome do workflow e a contagem, sem conteúdo | eq | integration | — | B-24 | ✅ |
| S-121 | com uma tela do usuário assistindo à execução, o push não vai (regra do módulo de notificação) | est | integration | — | B-24 | ✅ |
| S-122 | o fim de uma execução publica `workflow.runFinished` no barramento uma vez só, mesmo com a transição relida | idem | integration | — | B-24 | ✅ |

## Saída estruturada — B-25

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-123 | o dialeto curto (`text`, `number`, `boolean`, `enum`, `list`, `object`) vira o JSON Schema esperado | eq | unit | — | B-25 | ✅ |
| S-124 | o adapter do Claude passa o schema como `outputFormat` do `query()`, e o `structured_output` do resultado chega como `structured` no turno concluído | eq | integration | — | B-25 | ✅ |
| S-125 | a saída que não valida contra o schema falha o passo com `invalidOutput` e o campo que falhou | err | integration | — | B-25 | ✅ |
| S-126 | `error_max_structured_output_retries` do SDK vira `invalidOutput` com `retry` oferecido | err | integration | — | B-25 | ✅ |
| S-127 | o motor de teste sem `structuredOutput` recusa `outputSchema` no início da sessão, e o núcleo nunca o pede (capacidade antes) | err | unit | — | B-25 | ✅ |

## Ações de sessão — B-26

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-128 | `session.start` com `waitFor: turn` abre a sessão, manda o prompt interpolado e devolve `sessionId`, `conversation`, `text`, `structured` e `costUsd` | eq | integration | — | B-26 | ✅ |
| S-129 | `closeAfter: true` fecha a sessão depois da saída; `false` a deixa viva para um `session.prompt` seguinte | est | integration | — | B-26 | ✅ |
| S-130 | `waitFor: close` espera a sessão encerrar; `waitFor: none` segue na hora | eq | integration | — | B-26 | ✅ |
| S-131 | `session.prompt` numa sessão que não é da execução, nem do gatilho, falha com `sessionFailed` | err | integration | — | B-26 | ✅ |
| S-132 | sem vaga de sessão na instalação, o passo fica `waiting` com `noCapacity` e começa quando uma vaga abre | fron | integration | — | B-26 | ✅ |
| S-133 | a sessão do passo termina com erro do motor e o passo falha com `sessionFailed`, com o motivo canônico | err | integration | — | B-26 | ✅ |

## Políticas de permissão — B-27

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-134 | `ask-human`: o pedido vai às telas e ao push, como numa sessão normal | eq | integration | — | B-27 | ✅ |
| S-135 | `rules-then-human`: o que uma regra autoriza roda sem perguntar; o resto vira pedido, visível na caixa de decisões do 31 | eq | integration | — | B-27 | ✅ |
| S-136 | `rules-only`: o que nenhuma regra autoriza é negado na hora, sem pedido, e o agente lê o motivo canônico | eq | integration | — | B-27 | ✅ |
| S-137 | `read-only`: a sessão abre no modo `readOnly` e uma escrita é negada pelo gate | eq | integration | — | B-27 | ✅ |
| S-138 | não há rota, comando nem porta pela qual uma execução resolva um pedido de permissão **já publicado** (D-23) — o teste procura e não acha; a única aprovação do workflow é a lista `allow`, avaliada antes do pedido existir | err | unit | — | B-27 | ✅ |
| S-139 | um humano mudando o modo de permissão de uma sessão de workflow pela tela continua podendo; a política do passo não volta sozinha | est | integration | — | B-27 | ✅ |
| S-239 | `auto` com `allow: [{ kind: file.edit, under: src/ }]`: editar `src/a.ts` roda sem pedido; editar `docs/a.md` vira pedido, como em `rules-then-human` | eq | integration | — | B-27 | ✅ |
| S-240 | `allow: [{ kind: shell, command: "pnpm test*" }]` aprova `pnpm test --filter web`, mas não `pnpm test && rm -rf build` nem `pnpm test \| sh`: cada parte do comando composto precisa casar | fron | integration | — | B-27 | ✅ |
| S-242 | `src/../secrets/key` e um caminho absoluto fora do `workspace` não casam `under: src/` depois de normalizados | err | integration | — | B-27 | ✅ |
| S-243 | ativar uma versão nova com outra lista `allow` não muda a das sessões que já rodam; a próxima sessão aberta usa a nova | est | integration | — | B-27 | ✅ |
| S-244 | cada aprovação da lista entra **uma** vez na trilha, como decisão da política da sessão, com a execução e o passo; a sessão em `readOnly` nega a escrita mesmo com a lista | idem | integration | — | B-27 | ✅ |

## Aviso, decisão, espera e sub-rotina — B-28

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-140 | `notify` com `severity` e `channels: [center, push]` entrega na central e no push, e devolve `delivered` | eq | integration | — | B-28 | ✅ |
| S-141 | `decision.request` abre uma decisão pelo 31, deixa a execução `waiting` e a acorda com a resposta, `by` e `from` | est | integration | — | B-28 | ✅ |
| S-142 | a decisão respondida duas vezes (web e app) acorda a execução uma vez só | conc | integration | — | B-28 | ✅ |
| S-143 | `wait: { for: 5m }` espera cinco minutos; `wait: { until, timeout }` acorda com a condição ou falha no prazo, quando há um (D-84) | eq | unit | — | B-28 | ✅ |
| S-144 | `workflow.run` roda o filho com os `inputs`, a profundidade + 1, e devolve as saídas dele | eq | integration | — | B-28 | ✅ |
| S-145 | `workflow.run` de um workflow inativo, ou acima do `maxDepth`, falha o passo | err | integration | — | B-28 | ✅ |

## Controles — B-29

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-146 | pausar deixa a sessão corrente terminar o turno e não começa o próximo passo; retomar continua dali | est | integration | — | B-29 | ✅ |
| S-147 | parar fecha como `stopped` no ponto seguro; `continue` de uma parada retoma do passo onde ela parou | est | integration | — | B-29 | ✅ |
| S-148 | abortar interrompe a sessão agora e para; o passo corrente fica `cancelled` | est | integration | — | B-29 | ✅ |
| S-149 | orientar com `target: current` entra como prompt na sessão corrente (na fila, se ela estiver no meio de um turno) | eq | integration | — | B-29 | ✅ |
| S-150 | pausar e parar chegando juntos de duas telas: a execução termina em um estado coerente, e cada tela recebe o resultado | conc | integration | — | B-29 | ✅ |
| S-151 | pausar uma execução já pausada responde `202` sem gravar nada; retomar uma terminada dá `409` | idem | integration | `WORKFLOW_RUN_STATE_CONFLICT` | B-29 | ✅ |
| S-152 | `PATCH /workflow-runs/:id/limits` aumenta o orçamento dentro do teto; acima do teto dá `400` | fron | integration | `INVALID_INPUT` | B-29 | ✅ |
| S-153 | o interruptor global pausa todas as execuções do usuário no fim do turno de cada uma | est | integration | — | B-29 | ✅ |

## Assinatura ao vivo — B-30

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-154 | `workflow.watch { runId }` recebe `workflow.runUpdated` e `workflow.stepUpdated` a cada transição, com `seq` próprio e o trecho do registro na forma do `run@1` | eq | integration | — | B-30 | ✅ |
| S-155 | `workflow.watch` sem `runId` acompanha todas as execuções do usuário, e nada de outra pessoa | eq | integration | — | B-30 | ✅ |
| S-156 | `workflow.watch` de uma execução de outro usuário é recusado | err | integration | `FORBIDDEN` | B-30 | ✅ |
| S-157 | depois de reconectar, o cliente relê pelo REST e não recebe replay (assinatura sem replay, como `workspace.watch`) | est | integration | — | B-30 | ✅ |
| S-158 | `workflow.unwatch` duas vezes não erra; a assinatura acaba na primeira | idem | integration | — | B-30 | ✅ |

## O codec do `run@1` — B-31

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-159 | o registro de uma execução terminada sai como o exemplo do §7.1 (sem o cabeçalho em comentário, D-29) e valida no schema `run@1` | eq | unit | — | B-31 | ✅ |
| S-160 | uma execução com 500 passos gera o texto em menos de 1 s e com os passos na ordem de `seq` | fron | integration | — | B-31 | ✅ |
| S-161 | `GET /workflow-runs/:id/text` no meio de uma transição devolve o estado antes ou depois, nunca misturado | conc | integration | — | B-31 | ✅ |
| S-162 | o texto nunca leva token, credencial nem conteúdo de arquivo, mesmo que uma saída de sessão cite um (só o que o registro guarda) | err | unit | — | B-31 | ✅ |

## Exportar workflows — B-32

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-163 | exportar um workflow devolve `<nome>.yaml` com o texto da versão ativa, byte a byte | eq | integration | — | B-32 | ✅ |
| S-164 | `?version=1` exporta a versão 1; sem versão ativa, sai a mais recente | eq | integration | — | B-32 | ✅ |
| S-165 | exportar três workflows dá um `.zip` com três `.yaml`; dois com o mesmo `name` saem com sufixo, sem colisão | fron | integration | — | B-32 | ✅ |
| S-166 | exportar para uma pasta permitida grava o arquivo; para fora da allowlist dá `403` | err | integration | `WORKSPACE_NOT_ALLOWED` | B-32 | ✅ |
| S-167 | exportar para uma pasta onde o arquivo já existe dá `409` com o `currentEtag`; com o `If-Match` dele, substitui (D-31) | conc | integration | `FILE_EXISTS` | B-32 | ✅ |
| S-168 | exportar e importar de volta como versão nova do mesmo workflow não cria versão (o texto é o mesmo) | idem | integration | — | B-32 | ✅ |

## Importar workflows — B-33

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-169 | `?preview=true` com um `.yaml` válido devolve a validação, os avisos e o destino sugerido, e não grava nada | eq | integration | — | B-33 | ✅ |
| S-170 | importar como workflow novo cria a versão 1 com origem `import` e o nome do arquivo, **inativa** | eq | integration | — | B-33 | ✅ |
| S-171 | importar como versão nova de um workflow **ativo** cria a versão nova inativa e mantém a ativa | est | integration | — | B-33 | ✅ |
| S-172 | a pré-visualização sugere como destino o workflow de mesmo `name`; sem nenhum, sugere "novo" | eq | integration | — | B-33 | ✅ |
| S-173 | texto colado, upload e arquivo de uma pasta permitida chegam ao mesmo resultado | eq | integration | — | B-33 | ✅ |
| S-174 | um `.zip` com três workflows, um deles inválido, importa os três, o inválido marcado (D-10) | eq | integration | — | B-33 | ✅ |
| S-175 | `.yaml` de 256 KiB é aceito; um byte acima dá `413` | fron | integration | `PAYLOAD_TOO_LARGE` | B-33 | ✅ |
| S-176 | `.zip` acima de 8 MiB **descompactado**, mesmo com 2 KiB compactado, é recusado ao descompactar, sem gravar nada | err | integration | `PAYLOAD_TOO_LARGE` | B-33 | ✅ |
| S-177 | entrada do `.zip` com caminho absoluto ou `..` recusa o arquivo inteiro | err | integration | `WORKFLOW_IMPORT_UNSUPPORTED` | B-33 | ✅ |
| S-178 | YAML com 1 001 aliases (bomba de alias) é recusado antes de expandir | err | unit | `WORKFLOW_IMPORT_UNSUPPORTED` | B-33 | ✅ |
| S-179 | arquivo que não é YAML, `format` desconhecido e `format` futuro dão `422` com `params.reason` | err | integration | `WORKFLOW_IMPORT_UNSUPPORTED` | B-33 | ✅ |
| S-180 | arquivo `.pdf` enviado como workflow dá `415` | err | integration | `UNSUPPORTED_MEDIA_TYPE` | B-33 | ✅ |
| S-181 | workflow importado com pasta fora da allowlist ou motor não registrado é salvo inválido, com o campo marcado e o aviso na pré-visualização | err | integration | — | B-33 | ✅ |
| S-182 | o mesmo arquivo importado duas vezes sobre o mesmo destino cria uma versão só, e a segunda diz que já estava lá | idem | integration | — | B-33 | ✅ |

## Troca na trilha — B-34

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-183 | exportar e importar viram linhas da trilha com quem, o quê, o formato e de onde | eq | integration | — | B-34 | ✅ |
| S-184 | uma importação recusada também vira linha, com o motivo, e entra no diagnóstico das importações recusadas recentes | err | integration | — | B-34 | ✅ |

## Web — dados — B-35

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-185 | o hook de workflows lista, ativa e desativa pelo serviço, com cache invalidado depois de cada mudança | eq | unit | — | B-35 | ✅ |
| S-186 | o hook da execução aplica `workflow.stepUpdated` no estado sem reler tudo, e relê pelo REST depois de reconectar | est | unit | — | B-35 | ✅ |
| S-187 | um evento de outra execução não muda o painel aberto | conc | unit | — | B-35 | ✅ |

## Web — Workflows — B-36

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-188 | a lista mostra nome, estado (ativo, inativo, inválido, versão nova pendente) e o interruptor global | eq | integration | — | B-36 | ✅ |
| S-189 | ativar sem versão ativa mostra o texto inteiro; com versão ativa, o diff contra ela, com as ações sensíveis em destaque — `permissions: auto` e cada item da lista `allow` entre elas | eq | integration | — | B-36 | ✅ |
| S-190 | ativar uma versão inválida não é oferecido; o motivo aparece com os erros | err | integration | — | B-36 | ✅ |
| S-191 | a importação mostra a pré-visualização, o destino sugerido e os avisos, e só grava no "Importar" | eq | integration | — | B-36 | ✅ |
| S-192 | a importação recusada mostra a mensagem do `messageKey` (`422`, `413`, `415`) sem perder o que foi escolhido | err | integration | — | B-36 | ✅ |
| S-193 | o interruptor global pede confirmação ao ligar e diz quantas execuções vai pausar | eq | integration | — | B-36 | ✅ |
| S-194 | toda string vem do catálogo, nos dois idiomas, e a tela passa no axe | eq | integration | — | B-36 | ✅ |
| S-268 | cada linha mostra o botão do seu estado, e o `⋯` e o menu de contexto oferecem só o que o estado permite (D-85) | eq | integration | — | B-36 | ✅ |
| S-269 | "Novo workflow" oferece em branco, a partir de um modelo e importar, e cada um abre o seu (D-85) | eq | integration | — | B-36 | ✅ |
| S-270 | com tudo pausado, a tela diz isso com o botão de retomar, e o menu não oferece pausar de novo (D-85) | est | integration | — | B-36 | ✅ |
| S-271 | excluir pergunta antes, com o foco em "Manter"; manter não envia nada, e confirmar tira da lista (D-85) | est | integration | — | B-36 | ✅ |
| S-272 | numa exclusão em lote, um recusado não para os outros e é dito pelo nome com o motivo (D-85) | err | integration | `WORKFLOW_NOT_FOUND` | B-36 | ✅ |
| S-273 | confirmar a exclusão duas vezes, ou apertar `Esc` com o pedido a caminho, envia um pedido só (D-85) | idem | integration | — | B-36 | ✅ |
| S-274 | a barra da seleção só existe com algo selecionado; "selecionar todos" vai e volta, Shift seleciona o trecho, e um workflow excluído em outro lugar sai da contagem e da exportação (D-85) | conc | integration | — | B-36 | ✅ |
| S-275 | web: a lista num telefone de 390 px e num desktop, nos dois temas, não rola de lado nem viola o axe, e o `⋯` mantém toda ação ao alcance (D-85) | fron | e2e | — | B-36 | ✅ |
| S-276 | web: um workflow excluído pelo `⋯` e os outros pela seleção continuam fora da lista depois de recarregar (D-85) | est | e2e | — | B-36 | ✅ |
| S-277 | com o backend fora, a lista diz que não falou com ele e oferece "tentar de novo"; uma releitura que falha não tira da tela a lista já lida (D-85) | err | integration | `NETWORK_UNREACHABLE` | B-36 | ✅ |

## Web — disparo e lista — B-37

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-195 | o formulário de disparo é gerado dos `inputs`: texto, número, lista, caminho com o seletor de pasta, padrão e exemplo | eq | integration | — | B-37 | ✅ |
| S-196 | o disparo com erro de validação marca os campos do `details[]` | err | integration | — | B-37 | ✅ |
| S-197 | a lista de execuções filtra por workflow, estado e período, com as ativas no topo | eq | integration | — | B-37 | ✅ |
| S-198 | uma execução nova aparece na lista ao vivo, sem recarregar | est | integration | — | B-37 | ✅ |

## Web — o painel — B-38

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-199 | o cabeçalho mostra estado, duração, custo contra o orçamento e decisões abertas, e anda ao vivo | eq | integration | — | B-38 | ✅ |
| S-200 | a aba Linha do tempo mostra cada passo na ordem, com expandir para prompt, saída e erro | eq | integration | — | B-38 | ✅ |
| S-201 | a aba Erros mostra o erro com as remediações como botões; aplicar uma desabilita os botões até o resultado | est | integration | — | B-38 | ✅ |
| S-202 | a aba Texto mostra o `run@1` em somente leitura | eq | integration | — | B-38 | ✅ |
| S-203 | os controles aparecem conforme o estado (pausar só em `running`, retomar só em `paused`), e abortar pede confirmação | est | integration | — | B-38 | ✅ |
| S-204 | a remediação aplicada em outra tela atualiza os botões aqui, com "aplicada por você, no celular" | conc | integration | — | B-38 | ✅ |
| S-205 | "Assistir" abre a sessão corrente no painel do agente que já existe | eq | integration | — | B-38 | ✅ |

## Web — selo e indicador — B-39

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-206 | uma sessão aberta por workflow mostra "aberta pelo workflow X" com o link para a execução, na lista e no painel | eq | integration | — | B-39 | ✅ |
| S-207 | a barra de status mostra o indicador de "workflow rodando" enquanto há execução ativa, e some quando a última termina | est | integration | — | B-39 | ✅ |

## App — dados — B-40

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-208 | o repositório do app lê workflows e execuções e aplica os eventos da assinatura no controller | eq | unit | — | B-40 | ✅ |
| S-209 | voltar do segundo plano relê a execução aberta pelo REST | est | unit | — | B-40 | ✅ |

## App — Workflows — B-41

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-210 | a lista mostra os workflows e o estado; desligar pede confirmação | eq | integration | — | B-41 | ✅ |
| S-211 | religar só aparece para a versão que já esteve ativa; uma versão nunca ativada mostra "revise no web" (D-34) | est | integration | — | B-41 | ✅ |
| S-212 | o interruptor global funciona do app e reflete o que o web mudou | conc | integration | — | B-41 | ✅ |

## App — execuções — B-42

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-213 | a lista de execuções e o painel vertical mostram estado, duração, custo e a linha do tempo | eq | integration | — | B-42 | ✅ |
| S-214 | os controles e as remediações funcionam do app, com confirmação nos destrutivos | eq | integration | — | B-42 | ✅ |
| S-215 | o disparo manual pelo formulário gerado dos `inputs` cabe numa tela de celular | eq | integration | — | B-42 | ✅ |
| S-216 | uma remediação já aplicada no web mostra o `409` traduzido e atualiza a tela | conc | integration | — | B-42 | ✅ |
| S-217 | textos nos dois idiomas, pelo ARB | eq | unit | — | B-42 | ✅ |

## App — selo e push — B-43

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-218 | o selo da sessão aberta por workflow aparece no chat do app, com o link para a execução | eq | integration | — | B-43 | ✅ |
| S-219 | tocar no push de `runFinished` ou `runFailed` abre a execução certa | est | integration | — | B-43 | ✅ |

## E2E — B-44…B-47

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-220 | as fixtures de turno com saída estruturada e o workflow de exemplo existem, e o fake SDK registra o `outputFormat` recebido | eq | integration | — | B-44 | ✅ |
| S-221 | web: importar um `.yaml`, ver a pré-visualização, importar, ativar revisando o texto, disparar pelo formulário e ver a execução chegar a `succeeded` | eq | e2e | — | B-45 | ✅ |
| S-222 | web: um workflow com gatilho `session.turnCompleted` dispara quando o usuário conclui um turno na pasta, e a sessão revisora aparece com o selo | eq | e2e | — | B-45 | ✅ |
| S-223 | web: um passo `decision.request` aparece na caixa do 31; responder acorda a execução | est | e2e | — | B-45 | ✅ |
| S-224 | web: pausar, retomar e parar uma execução pelo painel | est | e2e | — | B-45 | ✅ |
| S-225 | web: um passo com saída inválida mostra o erro `invalidOutput`; `retry` leva ao sucesso | err | e2e | — | B-45 | ✅ |
| S-226 | web: salvar duas vezes em duas abas — a segunda recebe o diff do `412` | conc | e2e | — | B-45 | ✅ |
| S-227 | web: exportar o workflow e importar de volta não cria versão | idem | e2e | — | B-45 | ✅ |
| S-228 | web: com o interruptor global ligado, o disparo manual avisa, traduzido, que ficou na fila; despausar o roda | est | e2e | — | B-45 | ✅ |
| S-229 | app: ver a lista de execuções, abrir uma em andamento e acompanhar até o fim | eq | e2e | — | B-46 | ✅ |
| S-230 | app: pausar e retomar pelo painel vertical | est | e2e | — | B-46 | ✅ |
| S-231 | app: disparar manualmente pelo formulário | eq | e2e | — | B-46 | ✅ |
| S-232 | app: desligar um workflow e religar a versão que estava ativa | est | e2e | — | B-46 | ✅ |
| S-233 | `pnpm verify:full` e `pnpm test:e2e:mobile` saem com código 0 | eq | e2e | — | B-47 | ✅ |

---

## Dimensões sem cenário — justificativa

O protocolo exige justificar dimensão vazia, não omiti-la.

| Requisito | Dimensão ausente | Por quê |
|---|---|---|
| Normas e contrato (B-01…B-04) | fron, err, est, conc, idem | são documentos e tipos gerados; o que eles garantem é exercitado pelos cenários das tarefas que os usam. O `contracts:check` e o `docs:check` já são idempotentes por construção |
| Tabelas (B-11) | fron, conc, idem | as restrições que dão fronteira, concorrência e idempotência são exercitadas em B-12 e B-13 (S-50, S-56, S-57), onde há código que as usa |
| Fatos da sessão (B-15) | fron, est, conc, idem | o fato é publicado uma vez por ocorrência, sem estado; a idempotência do consumo é da admissão (S-87) |
| Origem da sessão (B-16) | err, conc, idem | gravada uma vez, antes de a sessão nascer, pelo repositório que já é idempotente (`record` mantém o primeiro) |
| Limites e tetos (B-10) | est, conc, idem | configuração lida no boot, sem estado nem concorrência |
| Web e app (B-35…B-43) | fron, idem | os limites e a idempotência são do backend e estão cobertos lá; a tela só mostra o resultado. A concorrência que a tela vê (outra tela mudando) está em S-187, S-204, S-212, S-216 |
| E2E (B-44…B-47) | fron | as fronteiras são exercitadas em integração (S-41, S-83, S-85, S-175), onde o tempo de execução cabe |

---

## Regras

- Cenário descoberto durante a implementação **entra aqui**, não vira teste órfão.
- Cenário coberto muda de estado **na mesma entrega** que o cobriu.
- Todo `err` cita o `code` do [catálogo](../../architecture/shared/04-errors-and-http.md).

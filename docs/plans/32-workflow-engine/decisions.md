# Plano 32 — Decisões em aberto e gaps

Toda decisão que este plano ainda não tomou, e todo gap que impede tomá-la. Existe para
**facilitar a decisão** — e para que nenhuma seja tomada por omissão, que é como um plano acaba
construído sobre uma resposta que ninguém deu.

Plano: [README.md](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Estado:** 🔲 aberta · 🔄 em análise · ✅ decidida · ⛔ travada por terceiro

Decisão em aberto **não** impede planejar; impede **começar a fase** que depende dela.

Revisão de 2026-12-06 (perguntas interativas ao usuário): as 32 decisões tomadas no planejamento foram apresentadas uma a uma; o usuário confirmou 24 e mudou oito — D-06, D-07, D-08, D-09, D-16, D-17, D-18 e D-23 —, cada uma com o "Antes" no **Resultado**. A reconciliação das fases, dos cenários e dos planos 34…37 com essas oito foi feita no mesmo dia (tarefa nova B-48; cenários S-235…S-259; o diário em [progress.md](progress.md)).

Os IDs são deste plano. Quando a decisão vem da
[proposta de workflow](../../discovery/02-workflow-de-sessoes.md) (§22), **Resultado** cita
"proposta D-xx". As decididas no planejamento (2026-12-06) seguem a recomendação da proposta,
conferida contra o código; as que divergem dela dizem por quê.

---

## F0 — Normas e contrato

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-01 | Guardar workflow e execução no banco, com módulo `workflow` novo, pede ADR? | — | B-01 | 2026-12-06, no planejamento: **sim**. Muda onde mora uma entidade do produto e cria um módulo com fronteiras novas (barramento, portas para `session`, `permission`, `notification`, `decision`). **ADR-027** (número reservado na reconciliação dos planos 31…37) em [00-decisions](../../architecture/shared/00-decisions.md), citando a decisão do usuário (proposta D-04, D-31) | ✅ |
| D-02 | Onde moram os schemas dos formatos `workflow@1` e `run@1` | — | B-02 | 2026-12-06, no planejamento: **`packages/contracts/schema/formats/`**, pelo mesmo gerador do contrato (TS e Dart). A resposta de `GET /workflow-runs/:id` **é** a forma do `run@1` em JSON, então o app precisa dos tipos; uma fonte só evita dois schemas da mesma coisa (proposta §6.10, §17.5) | ✅ |
| D-03 | Código do `If-Match` que não casa ao salvar uma versão | — | B-03, B-12 | 2026-12-06, no planejamento: **`412 WORKFLOW_CHANGED`**, com `params.currentVersion`, e **`428 PRECONDITION_REQUIRED`** sem o cabeçalho. **Diverge da proposta** (§18 dizia `409`): o repositório já usa `412` para `If-Match` (`FILE_CHANGED`, `PERMISSION_RULE_CHANGED`) — [04-errors-and-http](../../architecture/shared/04-errors-and-http.md). A resposta leva o diff contra a versão atual | ✅ |
| D-04 | Código do arquivo de importação que não se lê como o formato | — | B-03, B-33 | 2026-12-06, no planejamento: **`422 WORKFLOW_IMPORT_UNSUPPORTED`** (`params.reason`: `notYaml`·`unknownFormat`·`futureFormat`·`notWorkflow`), como a importação de regras do plano 15 (`PERMISSION_RULE_IMPORT_UNSUPPORTED`). **Diverge da proposta** (§18 dizia `400`): `400` é payload malformado do pedido, e aqui o pedido está certo e o arquivo é que não serve. Acima do teto é `413 PAYLOAD_TOO_LARGE`; tipo errado, `415 UNSUPPORTED_MEDIA_TYPE` | ✅ |

| D-35 | Como o schema do `workflow@1` passa pelo gerador do contrato, que só aceita um subconjunto de JSON Schema | descoberto na B-02: o formato precisa de `oneOf`, `discriminator`, `patternProperties`, recursão e `unevaluatedProperties`, que o gerador recusa — e nenhum cliente precisa dos tipos dele | B-02, B-06 | 2026-12-06, na execução: **o `workflow@1` fica fora do gerador** (`"x-generate": false` em `formats/workflow.schema.json`), um JSON Schema 2020-12 completo, e **o backend valida com o `ajv`** (dependência nova do backend) — uma fonte só, a mesma que o catálogo do 36 lê. O `x-plan` de cada ação, gatilho ou campo diz o plano que traz o executor, e é dele que a validação tira o `params.plan` do `actionUnavailable`. O **`run@1` passa pelo gerador** como definição (`formats/` é lido como `definitions/`, e um `$ref` a `../formats/` vale), porque o app precisa dos tipos dele; as partes que viajam nos eventos (`workflow-run-step`, `-error`, `-decision`, `-remediation`, `-summary`) são definições próprias. Testado na raiz (`contracts-io`, `contracts-model`) e no backend (S-02, S-03, com um `ajv` de teste que lê o contrato inteiro) | ✅ |
| D-36 | Os erros de domínio do workflow nascem na F0 ou com o código que os lança | o S-05 pede os códigos "no catálogo das três pontas", e o i18n do repositório exige que toda `messageKey` que o backend manda esteja nos dois clientes | B-03 | 2026-12-06, na execução: **na F0**, os doze `Workflow*Error` em `domain/workflow/errors/`, com o status no `error-catalogue.ts` e no 04, e as chaves `workflow.error.*` no web e no app (`failure_messages.dart`) — o S-05 só é verdade com as três pontas. `WORKFLOW_PAUSED` não existe (D-18); `WORKFLOW_HELD_QUEUE_FULL` e `WORKFLOW_WATCH_LIMIT` entram | ✅ |

## F1 — O formato do workflow

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-05 | Linguagem de template e de condição | — | B-07, B-08 | 2026-12-06, no planejamento: **própria e mínima** (proposta D-08) — caminhos, filtros fechados, operadores fechados, sem `if`, laço ou função. Reavaliar CEL se crescer | ✅ |
| D-06 | `matches` (regex) na v1 | — | B-08 | 2026-12-06, **revista pelo usuário** (perguntas interativas): **entra na v1, com motor seguro** — semântica RE2 (tempo linear, sem backtracking) no backend, pela porta `PatternMatcher` com um adapter puro em JS (`re2js`), sem dependência nativa (a ressalva da proposta D-09 sobre a distribuição); teto de 512 caracteres no padrão (`workflow.error.patternTooLong`); a validação compila o padrão e recusa o que o RE2 não aceita (`workflow.error.patternInvalid`). **Diverge da proposta** (D-09, fora da v1). Antes: fora da v1 | ✅ |
| D-07 | O schema `workflow@1` conhece desde já todas as ações da proposta, ou cresce por plano? | — | B-06, B-09 | 2026-12-06, **revista pelo usuário**: **o schema conhece tudo desde já** — todas as ações e gatilhos da proposta, inclusive os dos planos 34, 35 e 37. O que ainda não foi implementado é recusado na validação com `workflow.error.actionUnavailable`/`triggerUnavailable` (com o nome e o plano que o traz), nunca um passo que roda sem fazer nada; nome que a proposta não conhece continua `unknownAction`/`unknownTrigger`. Um workflow escrito hoje não muda quando o plano chega. Antes: cresce por plano | ✅ |
| D-08 | Os valores de `permissions` | — | B-06, B-27 | 2026-12-06, **revista pelo usuário**: **`ask-human` · `rules-then-human` · `rules-only` · `read-only` · `auto`**. `auto` aprova sozinho o que casa a lista `allow` da sessão (D-23) e manda o resto pelo caminho de `rules-then-human`. **Diverge da proposta** (§12 dizia `plan`): o modo canônico de só leitura do núcleo é `readOnly` (`PERMISSION_MODES` em `domain/engine/value-objects/permission-mode.value-object.ts`); `plan` é o nome de um motor | ✅ |
| D-09 | O gatilho `files.changed` entra? | — | — | 2026-12-06, **revista pelo usuário**: **entra neste plano (F3)**. Só pastas dentro das raízes permitidas do workspace, com padrão glob; eventos agrupados por debounce (padrão 5 s), e o gatilho recebe a lista de caminhos. O backend mantém um observador por workflow ativo, independente de connection, com teto em `RC_WORKFLOW_MAX_WATCHERS` (20; ativar acima é `409 WORKFLOW_WATCH_LIMIT`). Tarefa nova **B-48**, na F3. Antes: fora dos planos 31…37 | ✅ |
| D-10 | Salvar workflow inválido | — | B-09, B-12 | 2026-12-06, no planejamento: **salvar e marcar** (proposta D-16); inválido nunca ativa (`409 WORKFLOW_INVALID` na ativação) | ✅ |
| D-37 | Os detalhes da linguagem de template e da leitura que a proposta não fixava | descobertos na B-05…B-08 | B-05, B-07, B-08 | 2026-12-07, na execução: `null` e texto vazio contam como **ausentes** (erro do passo, ou o `default`); objeto e lista sem filtro saem como JSON; `date("…")` formata em **UTC** com `YYYY MM DD HH mm ss`; o delimitador `<<<`/`>>>` dentro de um valor vira `<\\<<`/`>\\>>` em todo valor interpolado (S-22); as raízes são `trigger`, `inputs`, `steps`, `run`, `workflow`, `now`, e dentro de `foreach`/`repeat` também `item`, `iteration` e o `as`; o `where` casa `workspace`, `session.origin` e `kind` à parte, como atalhos; um `files.changed` com `debounce` fora de 1 s…60 s, ou glob absoluto ou com `..`, é erro. O S-08 (o texto guardado byte a byte) e o S-238 (a ativação revalida) dependem de gravar e ativar, e ficam com a F2 | ✅ |

## F2 — Persistência

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-11 | Onde mora o workflow | — | B-11 | 2026-12-06, **decidida pelo usuário**: no banco, com o texto inteiro de cada versão (proposta D-04) | ✅ |
| D-12 | Quais versões guardar | — | B-12 | 2026-12-06, no planejamento: **todas** (proposta D-33). São texto pequeno, e a que uma execução usou não pode sair | ✅ |
| D-13 | Como uma decisão do [plano 31](../31-workflow-decisions/README.md) aponta a execução e o passo | — | B-11, B-28 | 2026-12-06, no planejamento: **tabela de vínculo deste plano**, `workflow_run_decisions (decision_id, run_id, step_seq, step, item_index)`, e não colunas na `decisions` do 31. O módulo `decision` é do núcleo e não pode conhecer `workflow`; o vínculo mora do lado que depende | ✅ |
| D-14 | A tabela de logs de verificação e diagnóstico | — | B-11 | 2026-12-06, no planejamento: **a tabela nasce aqui, vazia** (`workflow_run_logs`, com repositório e cascata); **quem escreve é o 34** (`verify`, `diagnose`), com o teto da proposta D-36, e **quem lê é o 33** (o pacote). Revista no mesmo dia, na reconciliação dos planos 31…37: a primeira redação deixava a tabela para o 34, e o 33, que pode rodar antes dele, ficaria sem ela | ✅ |
| D-15 | O interruptor global é por usuário ou da instalação? | — | B-11, B-14 | 2026-12-06, no planejamento: **por usuário** (`workflow_settings.paused`). Os workflows são de cada usuário (proposta D-28: só o dono responde); um interruptor da instalação pararia o trabalho de outra pessoa | ✅ |
| D-38 | O que a F2 fixou ao implementar a persistência e as rotas | descoberto na B-11…B-14 | B-11, B-14 | 2026-12-07, na execução: **não há tabela de usuários** (a identidade é o `sub` do provedor) — o S-45 passa a ser a cascata do workflow (versões, ativações, fila da pausa) e da execução (linha do tempo, remediações, esperas, vínculos); o resto não cascateia de usuário nenhum. **Um texto que não é workflow não vira versão**: YAML ilegível, `format` ausente, estrangeiro ou futuro, ou sem `name`, é `422 WORKFLOW_IMPORT_UNSUPPORTED` também no `POST`/`PUT` — inválido-mas-workflow é salvo e marcado (D-10). **Desativar responde `204`** sem corpo, e a segunda vez não grava nada (S-64). Sem `If-Match` é `428` (`WorkflowVersionRequiredError`, chave `workflow.error.versionRequired`); `If-Match` que não é um número, `400`. O diff do `412` é por linha (`lineDiff`, LCS), inteiro de um lado e do outro acima de 4 milhões de células. O texto do workflow tem corpo próprio de até 2 × 256 KiB em `/workflows` | ✅ |

## F3 — Gatilhos

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-16 | `session.origin` padrão do `where` | — | B-17 | 2026-12-06, **revista pelo usuário**: **`any`** — o gatilho reage a qualquer sessão, inclusive às abertas por workflow; quem quer só as de gente pede `origin: human`. A cascata é contida pelo teto de profundidade (`RC_WORKFLOW_MAX_DEPTH`) e pelo limite por hora. **Diverge da proposta** (§6.4, §15.3: `human`). Antes: `human` | ✅ |
| D-17 | `concurrency` padrão | — | B-18 | 2026-12-06, **revista pelo usuário**: padrão **`skip`** (proposta D-14), e **`parallel` entra na v1** (diverge da proposta D-10), com `maxParallel` no workflow (padrão 3, teto da instalação `RC_WORKFLOW_MAX_PARALLEL`, 10): acima dele o disparo é descartado e contado. Valem também `RC_WORKFLOW_MAX_SESSIONS` e o limite por hora. Antes: `parallel` recusado pelo schema | ✅ |
| D-18 | O que acontece com um evento que casa um gatilho com o interruptor global ligado | — | B-18 | 2026-12-06, **revista pelo usuário**: **é enfileirado** na tabela `workflow_held_triggers`, com teto (`RC_WORKFLOW_HELD_MAX`, 20 por workflow) e validade (`RC_WORKFLOW_HELD_TTL`, 24 h); o excedente e o vencido são descartados, contados e logados em `debug`. Ao despausar, cada disparo guardado passa **de novo** pela admissão, por ordem de chegada e com a versão ativa na hora — `concurrency` e o limite por hora valem, e o que barram é descartado. O disparo **manual** também entra na fila (`202 { held: true }`; fila cheia, `409 WORKFLOW_HELD_QUEUE_FULL`), e o `WORKFLOW_PAUSED` sai do catálogo. Antes: descartado, e manual recusado | ✅ |
| D-39 | O que a F3 fixou ao implementar os gatilhos | descoberto na B-15…B-18, B-48 | B-15, B-17, B-18, B-48 | 2026-12-07, na execução: **os fatos da sessão saem de um `SessionFactRecorder`** que o `StartSessionUseCase` chama ao abrir, a cada evento e ao fechar (porta `SessionFacts`, adapter `EmitterSessionFacts`, que carimba o `eventId`); `session.questionAsked`/`planProposed` saem de um ouvinte do `permission.requested` no adapter da sessão. **A profundidade de uma execução é a do fato + 1** (uma pessoa abre a sessão na 0; o disparo manual nasce na 1), e é descartada acima do `maxDepth`. **O disparo manual vale para qualquer workflow ativo**, com os `inputs` conferidos contra o que ele declara (`workflow.error.inputsInvalid`, `400`). **A fila da pausa guarda o fato inteiro**, e o esvaziamento o faz passar de novo pela admissão com a versão ativa naquele momento. O `.gitignore` da pasta observada é lido nos padrões simples (sem negação). A pasta perdida vai ao barramento (`workflow.watchLost`), e o push ao dono é ligado na B-24, com os outros avisos. O **S-254** (as sessões de execuções paralelas contando no teto) depende das sessões abertas pelo motor, e fica com a F5 | ✅ |

## F4 — O motor

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-19 | Fonte da verdade da execução | — | B-13, B-19 | 2026-12-06, **decidida pelo usuário**: o banco, do começo ao fim (proposta D-31) | ✅ |
| D-20 | A retenção das execuções (`runs.keep`) | — | — | 2026-12-06, no planejamento: **lida e validada aqui, executada no [plano 33](../33-workflow-run-exchange/README.md)**, que tem o aviso de expiração e a exportação que a acompanha | ✅ |
| D-21 | Retomar sozinho depois de reinício do backend | — | B-22 | 2026-12-06, no planejamento: **nunca neste plano**: a execução cuja sessão morreu fica `interrupted` e espera uma remediação. A retomada automática é do perfil `autonomous`, no [plano 34](../34-workflow-chained-work/README.md) | ✅ |
| D-22 | Como a instalação declara os tetos | — | B-10 | 2026-12-06, no planejamento: **variáveis de ambiente**, com o padrão da tabela do §6.9 da proposta: `RC_WORKFLOW_MAX_DEPTH` (5), `RC_WORKFLOW_MAX_RUNS_PER_HOUR` (60), `RC_WORKFLOW_MAX_TIMEOUT` (48h), `RC_WORKFLOW_MAX_COST_USD` (sem padrão: vazio é sem teto), `RC_WORKFLOW_MAX_SESSIONS` (200), `RC_WORKFLOW_MAX_VISITS` (10). Cada uma com comentário no `.env.example` e entrada pelo `pnpm env:docs`. As decisões revistas pelo usuário no mesmo dia trouxeram mais quatro, no mesmo molde: `RC_WORKFLOW_MAX_PARALLEL` (10, D-17), `RC_WORKFLOW_MAX_WATCHERS` (20, D-09), `RC_WORKFLOW_HELD_MAX` (20) e `RC_WORKFLOW_HELD_TTL` (24h, D-18) | ✅ |
| D-40 | Como "um executor por execução" se garante | o advisory lock do Postgres é por transação, e um passo age fora de qualquer transação (abre sessão, espera turno) | B-19 | 2026-12-07, na execução: **uma fila por `run_id` no processo** (`WorkflowRunExecutor.exclusive`): o passo, o fato, o prazo, o custo e a remediação de uma execução rodam um de cada vez; **entre processos, a `row_version`** deixa o segundo escritor sem o que gravar (S-97). O backend é um processo só por instalação; um lock de sessão do Postgres pediria uma conexão presa por execução em curso. `concurrency: queue` usa a mesma fila, pelo `workflowId`: a execução começa só sem outra começada e não terminada, e a próxima da fila é chamada quando uma termina (uma `interrupted` segura a fila) | ✅ |
| D-41 | O que o executor faz com um passo cuja `action` não tem `ActionHandler` | a F4 roda antes das ações da F5 | B-19 | 2026-12-07, na execução: **o passo falha com `definitionChanged`** (`params.action`), com as remediações `resumeWithOldVersion` e `stop` — a versão não roda como foi escrita nesta instalação. A validação já recusa as ações sem executor (B-09); o caso só existe entre a F4 e a F5, ou numa extensão desligada | ✅ |
| D-42 | A forma do pedido de remediação | a F4 dizia `{ error, action, text?, from? }`, sem o teto novo | B-23 | 2026-12-07, na execução: **`{ error, action, text?, value? }`**: `error` é o `seq` da entrada da linha do tempo que tem o erro; `value`, o teto novo de um `raiseLimitAndContinue` — número, ou duração para `timeout` —, acima do atual e dentro do da instalação (`400 INVALID_INPUT`, regra `aboveCurrent`·`aboveCeiling`). **De onde** vem do aparelho (`x-install-id`: `mobile`; sem ele, `web`), como no disparo manual; o `from` de "retomar a partir de" é o `resumeFrom` do plano 34. As visitas aumentadas de um passo ficam em `limits.visits.<passo>` | ✅ |
| D-43 | Quais remediações um erro oferece | a tabela do §11.3 lista verbos que só os planos 34/35 aplicam | B-23 | 2026-12-07, na execução: **o padrão do tipo, estreitado** pelo que este plano aplica (`retry`, `stop`, `raiseLimitAndContinue`, `resumeConversation`, `resumeWithOldVersion`), pela lista `remediations` do passo e pelo motor (`resumeConversation` só com conversa e `resume`, S-109); **`stop` sempre, por último** — um erro nunca é beco sem saída. O 34 acrescenta os dele ao conjunto aplicado | ✅ |
| D-44 | Como o prazo é "recalculado do que restava" depois de reiniciar | — | B-22 | 2026-12-07, na execução: **o prazo é absoluto** (`workflow_waits.until`, e o início da execução para o `timeout` dela); ao subir, é armado de novo com o que falta até ele, e o que venceu com o backend parado vence ao subir (S-107). O tempo parado conta: quem esperava não deixou de esperar | ✅ |
| D-45 | Como o aviso de 80 % sai uma vez só | — | B-21 | 2026-12-07, na execução: **pela própria transição do custo**: o turno que leva o total de abaixo para acima de 80 % é o único que avisa (S-103) — a fila da execução e a `row_version` impedem dois. Sem coluna nova: um teto aumentado pode avisar de novo, para o teto novo | ✅ |
| D-46 | Como os avisos chegam à central e ao telefone | — | B-24 | 2026-12-07, na execução: o `workflow` publica `workflow.runNotice` (só os do `notifyOn`); o `notification` **grava na central no servidor** (`notification.workflow.<aviso>`, `params` `workflow` e `steps`, `clientId` `workflow-<execução>-<aviso>` — idempotente) e manda o push `workflowRun` (o nome e a contagem, com o `runId` para abrir), **salvo quando uma tela do dono assiste à execução** (`WorkflowRunWatchers`, que o `workflow.watch` da F5 alimenta, S-121). A pasta perdida (`workflow.watchLost`) vira `notification.workflow.watchLost` na central, sem push. O toque no push e a tela da execução no app são da F8 | ✅ |
| D-47 | Quais fatos a trilha ganha na F4 | — | B-24 | 2026-12-07, na execução: **`workflow.activated`, `workflow.deactivated`, `workflow.triggered` (disparo manual: de onde, a execução ou guardado, quantos inputs — nunca os valores) e `workflow.remediated`**, na migration `0042` (a `CHECK` de `audit_events`). `workflow.controlled` entra com os controles, na F5. Desativar o que já estava desativado não grava (S-64) | ✅ |

## F5 — Ações e controles

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-23 | Um workflow pode aprovar permissão de ferramenta? | — | B-27 | 2026-12-06, **revista pelo usuário**: **sim, só no perfil `auto` (D-08) e só pelo que está na lista explícita `allow` da sessão**, escrita por `kind` canônico e escopo (ex.: `{kind: file.edit, under: src/}`, `{kind: shell, command: "pnpm test*"}`) — nunca por nome de ferramenta do motor (regra 12); o adapter traduz o `kind` como faz com as regras. Fora da lista, segue `rules-then-human`. Toda aprovação assim vai para a trilha com a origem `workflow` (execução e passo). Registrado na ADR-027. **Diverge da proposta** (D-01: nunca). Antes: nunca | ✅ |
| D-24 | `permissions` padrão do `session.start` | — | B-26, B-27 | 2026-12-06, no planejamento: **campo obrigatório, sem padrão**. A proposta (D-02) recomenda `rules-then-human` nos modelos de trabalho, que são do 34; num workflow escrito à mão, quem decide quanta autonomia dar a uma sessão é quem escreve, e o silêncio não decide | ✅ |
| D-25 | Saída estruturada: por sessão ou por turno? Como chega ao motor? | — | B-25, B-26 | 2026-12-06, no planejamento: **por sessão**. No SDK 0.3.277, `outputFormat` é opção do `query()` (`sdk.d.ts`), e o resultado vem em `structured_output` no `result` do turno. A porta ganha a capacidade `structuredOutput` e o `outputSchema` no `AgentSessionStart`; o turno concluído leva `structured` no evento interno da sessão (nunca no WS). `output.schema` só no `session.start`; no `session.prompt`, a saída usa o schema da sessão. `error_max_structured_output_retries` vira `invalidOutput` | ✅ |
| D-26 | O que o agente lê quando `rules-only` nega | — | B-27 | 2026-12-06, no planejamento: **um motivo canônico** (`deniedByPolicy: rulesOnly`), traduzido pelo adapter do motor na frase que o agente lê, como as outras negativas. O núcleo não escreve texto para o agente | ✅ |
| D-27 | Como o motor abre uma decisão e recebe a resposta | — | B-28 | 2026-12-06, no planejamento: **pela `OpenDecision` do [plano 31](../31-workflow-decisions/README.md)**, atrás de uma porta do `workflow` (`DecisionDesk`), e pelo fato `decision.answered` no barramento. Se a forma da `OpenDecision` mudar até lá, a porta absorve (R-04) | ✅ |

## F6 — Troca

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-28 | Como a importação sabe o destino | — | B-33 | 2026-12-06, no planejamento: **o usuário escolhe, com sugestão pelo `name`** (proposta D-34). Id de banco no arquivo prenderia o texto a uma instalação | ✅ |
| D-29 | Como a aba Texto mostra o registro, se o cabeçalho-resumo é do [plano 33](../33-workflow-run-exchange/README.md) (proposta D-39) | — | B-31 | 2026-12-06, no planejamento: **`GET /workflow-runs/:id/text`**, `text/yaml`, gerado pelo codec deste plano **sem** o cabeçalho em comentário. O 33 reusa o codec, acrescenta o cabeçalho no idioma de quem exporta e serve o download pela rota de exportação dele | ✅ |
| D-30 | Tetos da importação de workflow | — | B-33 | 2026-12-06, no planejamento: **256 KiB por `.yaml`**; `.zip` com até **100 entradas**, **2 MiB** compactado e **8 MiB** descompactado (contado ao descompactar, não pelo cabeçalho do zip); **1 000 aliases** YAML por documento. Todos em `RC_WORKFLOW_IMPORT_*`, ajustáveis | ✅ |
| D-31 | Exportar para uma pasta que já tem um arquivo com o mesmo nome | — | B-32 | 2026-12-06, no planejamento: **nunca sobrescreve sem `If-Match`** — a regra do módulo `files` (`409 FILE_EXISTS` com o `currentEtag`, e a tela oferece substituir) | ✅ |

## F7 — Web

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-32 | Com que componente a ativação mostra o diff contra a versão ativa | — | B-36 | 2026-12-06, no planejamento: **o editor de diff do Monaco**, que o web já carrega para o editor (plano 07), em somente leitura; sem versão ativa, o texto inteiro no mesmo editor | ✅ |
| D-33 | Como se cria um workflow antes do editor do [plano 36](../36-workflow-visual-editor/README.md) | — | B-36 | 2026-12-06, no planejamento: **só pela importação** — upload, texto colado ou arquivo de uma pasta permitida. "Novo" abre a importação com o texto colado. O editor é do 36 | ✅ |

## F8 — Mobile

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-34 | O que o app pode ativar | — | B-41 | 2026-12-06, no planejamento: **desligar qualquer um, e religar só a versão que já esteve ativa** — que alguém já revisou. Versão nunca ativada pede ler o texto ou o diff, e isso é no web (proposta §11.4, D-05) | ✅ |

## F9 — E2E

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| — | nenhuma decisão em aberto: a fase usa o que as anteriores decidiram | — | — | — | — |

---

## Ao decidir

1. Marque a linha com ✅ e preencha **Resultado**: a data, a escolha e o que ela muda.
2. Atualize o documento normativo correspondente — ou abra uma
   [ADR](../../architecture/shared/00-decisions.md), quando a decisão muda uma escolha de
   arquitetura. Decisão registrada só aqui é decisão que o resto do repositório não conhece.
3. Rode `pnpm plan progress`: o contador desta tabela sai daqui, no
   [progresso do plano](progress.md) e no [progresso geral](../progress.md).
4. Decisão que **bloqueia** fase sai da tabela de bloqueios do
   [progresso geral](../progress.md) no mesmo momento.

## Convenções

- `D-nn` é sequencial **no plano inteiro** e nunca é reaproveitado — decisão descartada mantém
  o número, com o motivo em **Resultado**.
- Fase sem decisão em aberto **diz isso**, com uma linha própria. Silêncio não é ausência.
- Decisão descoberta durante a execução entra aqui; a mudança que ela causou no plano vai para o
  [progresso](progress.md). Uma é a escolha, a outra é o efeito.

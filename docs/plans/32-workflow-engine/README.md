# Plano 32 — Workflow: motor e persistência

**Objetivo:** criar, importar, ativar e executar workflows de sessões — guardados no banco, com
versões, gatilhos de sessão, de pasta e manual, o motor que encadeia sessões e decisões, controles e
remediações básicas —, e acompanhar cada execução ao vivo no web e no app.

**Critério de conclusão — é um comando, não uma opinião:**

```bash
pnpm verify:full         # portões 1-11, sai com código 0
pnpm test:e2e:mobile     # o e2e do app, que o verify:full não roda
```

**Depende de:** [plano 31 — Caixa de decisões](../31-workflow-decisions/README.md) (a decisão
`explicit` aberta por `OpenDecision`, a caixa e o push de decisão),
[plano 28 — Núcleo neutro de agente](../28-agent-neutral-core/README.md) (porta de motor,
capacidades, `interaction` canônica, `conversation { engine, id }`),
[plano 24 — Perguntas estruturadas](../24-structured-questions/README.md) (a `interaction` de
pergunta) e [plano 03 — Regras e trilha](../03-rules-and-audit/README.md) (regras de permissão e a
trilha). A F5 só começa com o 31 concluído.

**Insumo:** [proposta — Workflow de sessões](../../discovery/02-workflow-de-sessoes.md), §3 a §8,
§11.1 a §11.3 (a parte genérica), §12, §15, §17 e §18, na revisão de 2026-12-06 (tudo no banco, com
importação e exportação), e o §10.13 da
[proposta de múltiplos motores](../../discovery/03-multiplos-motores-de-agente.md), que diz o que do
workflow tem de nascer neutro. A proposta é o **porquê**; este plano é o contrato. Onde os dois
divergem, vale o plano, e a divergência está em [decisions.md](decisions.md).

Arquivos irmãos: [matriz de cenários](scenarios.md) · [decisões em aberto](decisions.md) ·
[progresso](progress.md).

---

## Por quê

A proposta é grande demais para um plano, e foi fatiada em sete (31…37). Este é o **plano B** dela:
a base que todos os outros usam. Sem ele não há onde guardar um workflow, nada que dispare uma
execução nem nada que a registre — e os planos de trabalho encadeado (34), respostas automáticas
(35), editor (36), troca de execuções (33) e canais (37) são extensões do que ele cria.

Quatro escolhas dão forma ao plano:

| Escolha | Por quê |
|---|---|
| **O banco é a fonte da verdade, do começo ao fim** ([D-11](decisions.md#f2--persistência), [D-19](decisions.md#f4--o-motor)) | decisão do usuário em 2026-12-06. Uma transição é uma transação: não há segunda escrita nem projeção que possa ficar para trás. O texto YAML do workflow é guardado **inteiro** em cada versão, para que comentários, ordem e `layout` sobrevivam à ida e volta |
| **O formato nasce inteiro** ([D-07](decisions.md#f1--o-formato-do-workflow)) | decisão do usuário em 2026-12-06. O schema `workflow@1` deste plano já conhece todas as ações e gatilhos da proposta, inclusive os do 34, do 35 e do 37; o que esta instalação ainda não executa é `actionUnavailable`/`triggerUnavailable` na validação, e o plano que traz a ação só registra o executor dela. Um workflow escrito hoje não muda quando o plano chega. Nome que a proposta não conhece é `unknownAction`/`unknownTrigger` — nunca um passo que roda sem fazer nada |
| **Autonomia explícita: o perfil `auto` com a lista `allow`** ([D-08](decisions.md#f1--o-formato-do-workflow), [D-23](decisions.md#f5--ações-e-controles)) | decisão do usuário em 2026-12-06, divergindo da proposta D-01. Um workflow só aprova ferramenta numa sessão que ele abriu com `permissions: auto`, e só o que casa a lista `allow` daquele passo, escrita por `kind` canônico e escopo; o resto segue `rules-then-human`. A lista é avaliada **antes** de o pedido existir: continua não havendo rota nem porta pela qual uma execução responda um pedido publicado |
| **Ativação por versão, e a importação nunca ativa** (§15.1) | com o workflow no banco, uma sessão do agente não consegue escrevê-lo; o risco que sobra é o arquivo importado. Toda versão nova nasce inativa, e ativar mostra o que vai rodar |
| **Núcleo neutro** ([12-engines](../../architecture/shared/12-engines.md)) | o motor de workflow fala de `interaction.kind`, de capacidades e de `conversation { engine, id }`. Saída estruturada é uma capacidade nova (`structuredOutput`), e o que é do Claude (`outputFormat`) mora no adapter dele |

---

## Escopo

### Entra

| | |
|---|---|
| ADR do workflow no banco; as normas (backend/03, backend/05, 04, 05, 12-engines); os JSON Schemas de `workflow@1` e `run@1`; o contrato REST e WS | F0 |
| O formato do workflow: leitura preservando o texto, schema, linguagem de template e de condição, validação semântica, limites e tetos da instalação | F1 |
| O banco: workflows, versões imutáveis, ativações, execuções, linha do tempo dos passos, remediações, chaves de idempotência, esperas, o interruptor global; os casos de uso e as rotas de definição, versão e ativação | F2 |
| Os fatos da sessão no barramento, a origem `workflow` das sessões, os gatilhos `manual`, de sessão, `files.changed` (o observador de pasta que vive sem tela) e `workflow.runFinished`, e a admissão (concorrência com `parallel`, taxa, profundidade, a fila da pausa global, idempotência) | F3 |
| O executor: máquina de estados da execução e do passo, `next`/`goto`/`maxVisits`, esperas e prazos, limites e custo, reinício do backend, o catálogo de erros e as remediações genéricas, trilha, logs e avisos | F4 |
| A capacidade `structuredOutput`; as ações `session.*`, `notify`, `decision.request`, `wait` e `workflow.run`; as políticas de permissão das sessões abertas por workflow, com o perfil `auto` e a lista `allow`; os controles; a assinatura `workflow.watch` | F5 |
| O codec do formato da execução (a aba Texto); exportar e importar **workflows** — um `.yaml`, vários num `.zip`, de e para uma pasta permitida —, com pré-visualização e revalidação | F6 |
| O web: Workflows (lista, ativação, importar, exportar, interruptor global), disparo manual, Execuções (lista e painel sem desenho), controles, remediações, selo da sessão | F7 |
| O app: os mesmos, com o painel em versão vertical e a ativação limitada ao que já foi revisado | F8 |
| E2E: workflow importado, ativado, disparado e acompanhado no web e no app; gatilho de sessão; controles e remediação | F9 |

### Não entra

- **A caixa de decisões e o push de decisão** — são do [plano 31](../31-workflow-decisions/README.md);
  aqui o motor só abre a decisão pela porta dele e espera a resposta.
- **Executar** `foreach`, `repeat`, planejador, nota de passagem, `verify`, `preflight`, `diagnose`**, as
  remediações de trabalho (`retryWithGuidance`, `skipItem`, `takeOver`, `resumeFrom`,
  `grantRuleAndRetry`, `editAndResume`), os perfis de autonomia, git, a espera longa
  (estacionamento), os modelos do produto e a tabela de logs de verificação — são do
  [plano 34](../34-workflow-chained-work/README.md). O **schema** dessas ações já nasce aqui
  ([D-07](decisions.md#f1--o-formato-do-workflow)); o executor delas, não.
- **Exportar e importar execuções** (texto, pacote, Markdown, várias), a execução importada, a
  versão avulsa, a **retenção** (`runs.keep`) e o cabeçalho-resumo do texto da execução no idioma de
  quem lê — são do [plano 33](../33-workflow-run-exchange/README.md). Aqui a aba Texto mostra o
  registro no formato da execução, sem o cabeçalho ([D-29](decisions.md#f6--troca)).
- **Executar `question.answer`, `plan.decide` e o respondedor** — [plano 35](../35-workflow-auto-answers/README.md); o schema é daqui.
- **O editor visual, o histórico de versões na UI e o desenho do fluxo** — [plano 36](../36-workflow-visual-editor/README.md).
  Até ele, um workflow se escreve em qualquer editor e entra por importação.
- **Executar `email.send`, `webhook.call` e o gatilho `schedule`** — [plano 37](../37-workflow-mail-webhook-schedule/README.md); o schema é daqui.
- **Paralelismo dentro de uma execução** — passos simultâneos (proposta D-10). Execuções simultâneas
  do mesmo workflow entram, com `concurrency: parallel` e `maxParallel` ([D-17](decisions.md#f3--gatilhos)).

---

## Fases

Cada fase é um **arquivo próprio**, com suas tarefas detalhadas, cenários cobertos e critério
de conclusão. A ordem é dependência, não preferência — uma fase só começa com a anterior
verde. A exceção declarada: **F7 e F8** dependem só da F6, e podem correr em qualquer ordem entre si.

| Fase | Arquivo | Entrega | Tarefas | Estado |
|---|---|---|---|---|
| F0 | [Normas e contrato](F0-norms.md) | ADR; backend/03, backend/05, 04, 05, 12-engines emendados; schemas de formato, REST e WS gerados | B-01…B-04 | ✅ |
| F1 | [O formato do workflow](F1-format.md) | leitura com o texto preservado, schema, template, condição, validação semântica, tetos | B-05…B-10 | 🔲 |
| F2 | [Persistência](F2-persistence.md) | tabelas, repositórios, versões, ativação, interruptor global, rotas de definição | B-11…B-14 | 🔲 |
| F3 | [Gatilhos](F3-triggers.md) | fatos da sessão no barramento, origem `workflow`, índice de gatilhos, disparo manual, admissão, `files.changed` | B-15…B-18, B-48 | 🔲 |
| F4 | [O motor](F4-engine.md) | executor, estados, esperas, limites e custo, reinício, erros e remediações genéricas, avisos | B-19…B-24 | 🔲 |
| F5 | [Ações e controles](F5-actions-and-controls.md) | `structuredOutput`, ações de sessão e de aviso, políticas de permissão, controles, `workflow.watch` | B-25…B-30 | 🔲 |
| F6 | [Troca](F6-exchange.md) | codec do `run@1`, exportar e importar workflows | B-31…B-34 | 🔲 |
| F7 | [Web](F7-web.md) | Workflows, disparo, Execuções, painel, controles, selo | B-35…B-39 | 🔲 |
| F8 | [Mobile](F8-mobile.md) | os mesmos no app, painel vertical | B-40…B-43 | 🔲 |
| F9 | [E2E](F9-e2e.md) | tudo acima pela porta do usuário, no web e no app | B-44…B-47 | 🔲 |

Legenda: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

O andamento real fica em [progress.md](progress.md) — esta tabela é o índice, não o diário.

---

## Rastreio

Requisito → tarefa → documento normativo → cenários. **Nenhuma linha sem cenário.**

| Requisito | Tarefas | Documento normativo | Cenários |
|---|---|---|---|
| A escolha de guardar o workflow no banco e o módulo `workflow` estão registrados | B-01 | [00-decisions](../../architecture/shared/00-decisions.md) · [backend/03](../../architecture/backend/03-modules.md) · [backend/05](../../architecture/backend/05-persistence.md) | S-01 |
| Os formatos `workflow@1` e `run@1` têm schema, gerado de uma fonte só | B-02 | [05-websocket-protocol §Versionamento](../../architecture/shared/05-websocket-protocol.md) | S-02, S-03 |
| O contrato REST e WS do workflow, igual em TS e Dart, com os códigos de erro novos | B-03 | [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) · [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) | S-04, S-05 |
| A capacidade `structuredOutput` está na norma do núcleo | B-04 | [12-engines](../../architecture/shared/12-engines.md) | S-06 |
| O texto do workflow é lido sem perder comentário, ordem nem formatação | B-05 | [proposta §6.2](../../discovery/02-workflow-de-sessoes.md) | S-07…S-11 |
| O schema recusa o que não é `workflow@1`, apontando linha e coluna, e separa o desconhecido do ainda indisponível | B-06 | [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) | S-12…S-17, S-237, S-238 |
| Templates sem lógica, com filtros fechados e caminho inexistente como erro | B-07 | [proposta §6.6](../../discovery/02-workflow-de-sessoes.md) | S-18…S-23 |
| Condições com operadores fechados, a primeira verdadeira decide, e `matches` em tempo linear | B-08 | [proposta §6.7](../../discovery/02-workflow-de-sessoes.md) | S-24…S-28, S-235, S-236 |
| A validação semântica pega o que o schema não pega, inclusive capacidade de motor e a lista `allow` | B-09 | [proposta §6.10](../../discovery/02-workflow-de-sessoes.md) · [12-engines](../../architecture/shared/12-engines.md) | S-29…S-39, S-234, S-241 |
| Limites com padrão, e o teto da instalação vence | B-10 | [13-environment-variables](../../architecture/shared/13-environment-variables.md) | S-40…S-43 |
| Tabelas e migration versionada | B-11 | [backend/05](../../architecture/backend/05-persistence.md) | S-44, S-45 |
| O gatilho `files.changed`: pasta permitida, glob, debounce, observador sem tela | B-48 | [backend/03 §workspace](../../architecture/backend/03-modules.md) | S-245…S-251 |
| Versões imutáveis, gravação concorrente, apagar lógico | B-12 | [backend/05](../../architecture/backend/05-persistence.md) | S-46…S-52 |
| Cada transição de execução é uma transação | B-13 | [backend/05](../../architecture/backend/05-persistence.md) | S-53…S-57 |
| Rotas de workflow, versão, ativação e interruptor global | B-14 | [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) | S-58…S-66 |
| Os fatos da sessão chegam ao barramento sem a sessão conhecer o workflow | B-15 | [backend/03 §Comunicação assíncrona](../../architecture/backend/03-modules.md) | S-67…S-70 |
| A sessão aberta por workflow carrega a origem, a execução e a profundidade | B-16 | [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) | S-71…S-73 |
| Gatilhos casam pelo `where`, e o disparo manual valida os `inputs` | B-17 | [proposta §6.4](../../discovery/02-workflow-de-sessoes.md) | S-74…S-80 |
| A admissão aplica concorrência (com `parallel`), taxa, profundidade, a fila da pausa global e idempotência | B-18 | [proposta §8.4, §15.3](../../discovery/02-workflow-de-sessoes.md) | S-81…S-88, S-252…S-259 |
| O executor percorre o fluxo pelos estados do §8.3 | B-19 | [proposta §8.3](../../discovery/02-workflow-de-sessoes.md) | S-89…S-97 |
| Esperas e prazos sem ocupar thread | B-20 | [proposta §8.3](../../discovery/02-workflow-de-sessoes.md) | S-98…S-101 |
| Limites e custo param no ponto seguro, sem apagar trabalho | B-21 | [proposta §6.9, §8.6](../../discovery/02-workflow-de-sessoes.md) | S-102…S-106 |
| Reinício do backend: o que espera retoma, o que rodava fica `interrupted` | B-22 | [proposta §8.5](../../discovery/02-workflow-de-sessoes.md) | S-107…S-110 |
| Todo erro tem a mesma forma, e as remediações genéricas funcionam | B-23 | [proposta §11.3](../../discovery/02-workflow-de-sessoes.md) | S-111…S-117 |
| Trilha, log `debug` e avisos de execução | B-24 | [shared/03-logging](../../architecture/shared/03-logging.md) · [backend/03 §notification](../../architecture/backend/03-modules.md) | S-118…S-122 |
| Saída estruturada pela porta de motor, por capacidade | B-25 | [12-engines](../../architecture/shared/12-engines.md) · [backend/04a-claude](../../architecture/backend/04a-claude.md) | S-123…S-127 |
| As ações de sessão abrem, conduzem e fecham sessões pela porta do `session` | B-26 | [backend/03 §session](../../architecture/backend/03-modules.md) | S-128…S-133 |
| As cinco políticas de permissão; o workflow só aprova pela lista `allow` do perfil `auto`, antes do pedido existir | B-27 | [05 §O fluxo de permissão](../../architecture/shared/05-websocket-protocol.md) | S-134…S-139, S-239, S-240, S-242…S-244 |
| `notify`, `decision.request`, `wait` e `workflow.run` | B-28 | [proposta §6.5](../../discovery/02-workflow-de-sessoes.md) | S-140…S-145 |
| Controles idempotentes, com ponto seguro | B-29 | [proposta §11.2](../../discovery/02-workflow-de-sessoes.md) | S-146…S-153 |
| A assinatura `workflow.watch` e os eventos de execução | B-30 | [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) | S-154…S-158 |
| O registro sai no formato `run@1`, validado pelo schema | B-31 | [proposta §7](../../discovery/02-workflow-de-sessoes.md) | S-159…S-162 |
| Exportar workflows: um, vários, para uma pasta | B-32 | [proposta §17.3](../../discovery/02-workflow-de-sessoes.md) | S-163…S-168 |
| Importar workflows com pré-visualização, destino e revalidação | B-33 | [proposta §17.4, §15.5](../../discovery/02-workflow-de-sessoes.md) | S-169…S-182 |
| Importação e exportação na trilha | B-34 | [backend/03 §audit](../../architecture/backend/03-modules.md) | S-183, S-184 |
| O web lê e assina workflows e execuções | B-35 | [web/04-state-and-data](../../architecture/web/04-state-and-data.md) | S-185…S-187 |
| A tela Workflows no web | B-36 | [web/03-ui-system](../../architecture/web/03-ui-system.md) | S-188…S-194 |
| Disparo manual e lista de execuções no web | B-37 | [web/03-ui-system](../../architecture/web/03-ui-system.md) | S-195…S-198 |
| O painel da execução no web | B-38 | [web/03-ui-system](../../architecture/web/03-ui-system.md) | S-199…S-205 |
| Selo da sessão e indicador de "workflow rodando" | B-39 | [web/03-ui-system](../../architecture/web/03-ui-system.md) | S-206, S-207 |
| O app lê e assina workflows e execuções | B-40 | [mobile/03-state-and-data](../../architecture/mobile/03-state-and-data.md) | S-208, S-209 |
| Workflows no app | B-41 | [mobile/04-ui](../../architecture/mobile/04-ui.md) | S-210…S-212 |
| Execuções, painel vertical, controles e disparo no app | B-42 | [mobile/04-ui](../../architecture/mobile/04-ui.md) | S-213…S-217 |
| Selo da sessão e deep link do push no app | B-43 | [mobile/04-ui](../../architecture/mobile/04-ui.md) | S-218, S-219 |
| Fixtures e sementes de e2e | B-44 | [shared/06-testing-strategy](../../architecture/shared/06-testing-strategy.md) | S-220 |
| Tudo pela porta do usuário, no web | B-45 | [06-testing-strategy §E2E](../../architecture/shared/06-testing-strategy.md) | S-221…S-228 |
| Tudo pela porta do usuário, no app | B-46 | [06-testing-strategy §E2E](../../architecture/shared/06-testing-strategy.md) | S-229…S-232 |
| O portão completo | B-47 | [11-validation-protocol](../../architecture/shared/11-validation-protocol.md) | S-233 |

Detalhe de cada `S-nn` em [scenarios.md](scenarios.md).

---

## Árvore resultante

```
docs/architecture/shared/00-decisions.md        + ADR do workflow no banco
packages/contracts/schema/
├── formats/workflow.schema.json                 workflow@1
├── formats/run.schema.json                      run@1
├── http/workflows*.schema.json · workflow-runs*.schema.json
├── commands/workflow-watch.schema.json · workflow-unwatch.schema.json
└── events/workflow-*.schema.json                runUpdated, stepUpdated, errorRaised, remediationApplied, definitionChanged
backend/src/
├── domain/workflow/
│   ├── entities/                                Workflow, WorkflowVersion, WorkflowRun, RunStep
│   ├── value-objects/                           definição, gatilho, passo, limites, erro, estado
│   └── services/                                template, condição, validação semântica, máquina de estados
├── domain/engine/value-objects/engine-capabilities.value-object.ts   + structuredOutput
├── application/workflow/
│   ├── ports/                                   repositórios, sessão, decisão, notificação, codec, trilha
│   ├── trigger-index.ts · admission.ts · held-triggers.ts · folder-watchers.ts
│   ├── run-executor.ts · boot-recovery.ts
│   └── *.use-case(s).ts                         definição, versão, ativação, disparo, controles, remediação, troca
├── application/shared/session-facts.ts          fatos da sessão no barramento
├── adapter/inbound/http/workflow/ · adapter/inbound/ws/workflow/
├── adapter/outbound/persistence/workflow/       repositórios Drizzle
├── adapter/outbound/workflow/                   codec YAML, RE2, observador de pasta, ponte com session, decision, notification
├── adapter/outbound/engines/claude/sdk-options.factory.ts   outputFormat a partir do schema
└── infrastructure/database/{schema/workflow.schema.ts, migrations/<nnnn>_workflows.sql}
web/src/features/workflow/                       Workflows, Executar, Execuções, painel
mobile/lib/features/workflow/                    os mesmos, no app
e2e/specs/workflow-engine.spec.ts · mobile/integration_test/workflow_test.dart
```

---

## Riscos e decisões em aberto

| # | Assunto | Estado |
|---|---|---|
| R-01 | **O plano é o maior da série** (10 fases, 47 tarefas). Mitigação: as fases são cortes verticais pequenos no backend (F1…F6) antes das telas; F7 e F8 correm em qualquer ordem | **aberto** |
| R-02 | **A saída estruturada é por sessão, não por turno** — o `outputFormat` do SDK é opção do `query()`. Um `session.prompt` não muda o schema. Mitigação: `output.schema` só no `session.start`, recusado no `session.prompt` pela validação ([D-25](decisions.md#f5--ações-e-controles)) | **aberto** |
| R-03 | **O modelo não devolve a saída no schema**, e o SDK esgota as tentativas (`error_max_structured_output_retries`). Mitigação: vira o erro `invalidOutput`, com `retry`; cenário S-126 | **aberto** |
| R-04 | **O 31 ainda não existe**, e a forma da `OpenDecision` pode mudar. Mitigação: a F5 só começa com o 31 fechado; o workflow fala com a decisão por porta própria, e o vínculo execução ↔ decisão é tabela deste plano ([D-13](decisions.md#f2--persistência)) | **aberto** |
| R-05 | **Fatos da sessão disparando workflows em laço** (uma sessão aberta por workflow casando outro gatilho, ou a sessão de um `files.changed` mexendo na pasta que ele observa). Com o padrão `session.origin: any` ([D-16](decisions.md#f3--gatilhos)), a primeira barreira é a profundidade. Mitigação: `maxDepth` (o fato de uma sessão de workflow herda a profundidade dela), `maxRunsPerHour`, `concurrency: skip` por padrão, interruptor global; `origin: human` disponível para quem quer cortar na raiz (S-83…S-86, S-250) | **aberto** |
| R-06 | **O executor e um controle concorrendo** pela mesma execução (pausar no meio de uma transição). Mitigação: transição numa transação, com a versão da linha da execução, e um executor por execução (S-56, S-150) | **aberto** |
| R-07 | **Arquivo importado hostil** (YAML com âncoras recursivas, `.zip` que explode, caminho com `..`). Mitigação: tetos de bytes, de alias e de entradas, descompactado contado, recusa de caminho; cenários S-176…S-180 | **aberto** |
| R-08 | **Sessões de workflow ocupando as vagas da instalação** e deixando o humano sem sessão. Mitigação: `maxSessions` por execução, contagem no teto da instalação, erro `noCapacity` com espera (S-132) | **aberto** |
| R-09 | **Outra sessão do Claude Code na mesma árvore** rodando `verify` durante a execução deste plano. Mitigação: conferir `ps` antes de cada `pnpm verify` | **aberto** |
| R-10 | **Aprovação automática larga demais** (perfil `auto`, [D-23](decisions.md#f5--ações-e-controles)): uma lista `allow` com `shell` sem escopo vira "aprove tudo". Mitigação: escopo obrigatório em cada item, comando composto casado parte por parte, caminho normalizado antes de casar, cada aprovação na trilha com a execução e o passo, e a ativação destacando o `auto` e a lista (S-189, S-240…S-243) | **aberto** |
| R-11 | **Observadores de pasta esgotando os watches do sistema** (inotify). Mitigação: um observador por workflow ativo, `RC_WORKFLOW_MAX_WATCHERS`, pastas pesadas (`.git`, `node_modules`) ignoradas por padrão, e a ativação recusada acima do teto (S-248) | **aberto** |
| R-12 | **A fila da pausa disparando uma rajada ao despausar**. Mitigação: teto por workflow, validade, e o esvaziamento respeitando `concurrency` e `maxRunsPerHour` (S-255, S-256) | **aberto** |

---

## Como executar este plano

Sob o [protocolo de validação](../../architecture/shared/11-validation-protocol.md):

1. **Estágio 0** — revise a [matriz de cenários](scenarios.md) antes de começar, e feche as
   decisões 🔲 de [decisions.md](decisions.md) que bloqueiam a fase.
2. Uma fase por vez, em ordem. Fase é a unidade do ciclo de validação.
3. Ao fim de cada fase: `pnpm verify`. Vermelho → corrige e **reinicia do primeiro portão**.
4. Registre cada ciclo em [progress.md](progress.md).
5. Três ciclos sem progresso no mesmo portão → **pare e escale**.

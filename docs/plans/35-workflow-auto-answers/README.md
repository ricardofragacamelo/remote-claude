# Plano 35 — Respostas automáticas

**Objetivo:** um workflow ativado por um humano responde, sem incomodar ninguém, as perguntas
estruturadas e os planos que o agente apresenta — com uma resposta fixa ou com uma sessão
respondedora —, e quando não sabe, a pergunta volta para o humano com a recomendação dele.

**Critério de conclusão — é um comando, não uma opinião:**

```bash
pnpm verify:full         # portões 1-11, sai com código 0
pnpm test:e2e:mobile     # o e2e do app, que o verify:full não roda (o portão 9 é só o web)
```

**Depende de:** [plano 32 — Motor e persistência](../32-workflow-engine/README.md) (o módulo
`workflow`, o formato `workflow@1`, os gatilhos `session.questionAsked`/`session.planProposed`, a
capacidade `structuredOutput`, o índice de workflows ativos e o registro da execução) e
[plano 34 — Trabalho encadeado](../34-workflow-chained-work/README.md) (os perfis de autonomia, cujas
linhas de pergunta, plano e `needsDecision` ficam "humano" até este plano as ligar — só a
[F4](F4-profiles.md) depende do 34). Indiretamente, do [plano 31 — Caixa de decisões](../31-workflow-decisions/README.md),
que projeta na caixa o pedido que o workflow devolve ao humano, e dos planos já concluídos
[24 — Perguntas estruturadas](../24-structured-questions/README.md) (a `interaction` de pergunta e
`validateAnswers`) e [28 — Núcleo neutro](../28-agent-neutral-core/README.md) (a `PlanInteraction`,
`HUMAN_ONLY_KINDS`).

**Insumo:** [proposta — Workflow de sessões](../../discovery/02-workflow-de-sessoes.md), §13
(respostas automáticas e a sessão respondedora), §9.7 (perfis), §12 (o que um workflow nunca
aprova), §15.2 (injeção entre sessões) e as decisões D-01, D-15 e D-17 de lá; e o §10.13 da
[discovery 03](../../discovery/03-multiplos-motores-de-agente.md) ("o respondedor só com saída
estruturada nativa"). A proposta é o **porquê**; este plano é o contrato. Onde divergem, vale o
plano, e a divergência está em [decisions.md](decisions.md).

Arquivos irmãos: [matriz de cenários](scenarios.md) · [decisões em aberto](decisions.md) ·
[progresso](progress.md).

---

## Por quê

Com o plano 24, uma pergunta do agente chega ao humano e é respondida direito. Com o 34, um
trabalho roda por horas, sessão após sessão — e cada pergunta e cada plano de cada lote param a
execução até alguém pegar o celular. É o que impede o "o mais autônomo possível" do pedido
(proposta §1).

Este plano fecha isso sem abrir o que não pode abrir:

| Escolha | Por quê |
|---|---|
| **O workflow responde só pergunta e plano** — as `interaction` de `kind` `question` e `plan` —, **nunca permissão de ferramenta** | é conversa, não execução (proposta §12, D-01). Rodar um comando continua sendo das regras e do humano; um plano aprovado pelo workflow não aprova nenhuma ferramenta que o agente chamar depois |
| **A resposta passa pelo pedido de permissão que já existe** | herda `requestId`, idempotência, a primeira resposta vence, só o dono, trilha e `validateAnswers`. O workflow é mais um "respondente", como o humano no web ou no app |
| **O humano pode responder antes** | o pedido é publicado marcado "sendo respondido pelo workflow X"; quem estiver olhando a tela não precisa esperar |
| **Quem não sabe devolve, e com recomendação** | resposta fora das opções, `unsure`, confiança baixa, saída inválida ou tempo esgotado → o pedido volta ao humano, com o push que não foi mandado e a resposta do respondedor como **recomendação**. O respondedor ajuda mesmo quando não decide |
| **Uma exceção nova, escrita como tal** | hoje nenhuma regra nem Permitir tudo responde pergunta ou plano (`HUMAN_ONLY_KINDS`, plano 24 · D-25). Este plano abre uma porta só — um workflow ativado por versão por um humano — e a registra numa ADR |

---

## Escopo

### Entra

| | |
|---|---|
| As normas (05, 04, backend/03, 12-engines), a ADR da exceção, o contrato (`handledBy`, `via: 'workflow'`, `answeredBy`, `recommendation`, o evento de devolução) e as chaves de i18n e ARB | F0 |
| A porta `QuestionResponder` declarada pelo `permission`, o passo novo do `RequestPermissionUseCase`, a resolução pelo workflow (validada, primeira vence, auditada), a devolução ao humano com recomendação, o prazo do respondedor, a persistência | F1 |
| As ações `question.answer` e `plan.decide` no `workflow@1`, a validação semântica delas, o adapter que reivindica o pedido para o workflow certo, a resposta fixa (UC-07) e a resposta tirada de um passo anterior | F2 |
| A sessão respondedora (UC-08, UC-10): papel, prompt delimitado, saída estruturada com enum, `persistent` e `perQuestion`, `unsure` e confiança, o revisor de planos, custo e registro na execução | F3 |
| Os perfis `balanced` e `autonomous` do plano 34 ligados ao respondedor e ao revisor, os tetos de recusa de plano, `needsDecision` respondido no `autonomous`, as sobrescritas no YAML | F4 |
| Web e app: "sendo respondida pelo workflow", a recomendação no card e na caixa, "respondida pelo workflow X" na linha da ferramenta, os passos `question.answer`/`plan.decide` no painel da execução, o aviso de conflito | F5 |
| E2E: resposta fixa, respondedor que sabe e que não sabe, revisor que aprova e que recusa, humano que responde antes, conflito de dois workflows — no web e no app | F6 |

### Não entra

- **Aprovar permissão de ferramenta** — nem por resposta fixa, nem por respondedor, em perfil
  nenhum (proposta D-01). É das regras ([plano 15](../15-rules-management/README.md)), do pré-voo
  ([34](../34-workflow-chained-work/README.md)) e da lista `allow` do perfil `auto` do
  [32](../32-workflow-engine/decisions.md#f5--ações-e-controles) (32 · D-23), que vale só na sessão
  que o próprio workflow abriu.
- **O motor de workflow, os gatilhos e o formato** — do [32](../32-workflow-engine/README.md), que
  já traz o schema de `question.answer` e `plan.decide`
  ([32 · D-07](../32-workflow-engine/decisions.md#f1--o-formato-do-workflow)). Este plano registra o
  executor das duas ações e acrescenta as regras dela à validação semântica.
- **Os perfis em si, a nota de passagem e `needsDecision`** — do [34](../34-workflow-chained-work/README.md).
  Aqui só se liga o que eles deixaram "humano até o 35".
- **A caixa de decisões** — do [31](../31-workflow-decisions/README.md). Ela já mostra o pedido
  pendente; aqui ela ganha a recomendação.
- **O desenho do fluxo** — do [36](../36-workflow-visual-editor/README.md). O nó de `question.answer`
  e `plan.decide` entra no canvas pelo catálogo de ações, sem tarefa aqui.
- **Responder pergunta com a sessão de origem caída** — o estacionamento é do 34 (F0 e F5).
- **Resposta automática por regra ou por Permitir tudo** — continua proibida (plano 24 · D-25).

---

## Fases

Cada fase é um **arquivo próprio**, com suas tarefas detalhadas, cenários cobertos e critério
de conclusão. A ordem é dependência, não preferência — uma fase só começa com a anterior
verde. A exceção declarada: a **F4** só começa com o [plano 34](../34-workflow-chained-work/README.md)
concluído; F0…F3 dependem só do [32](../32-workflow-engine/README.md).

| Fase | Arquivo | Entrega | Tarefas | Estado |
|---|---|---|---|---|
| F0 | [Normas e contrato](F0-norms.md) | ADR da exceção; 05, 04, backend/03 e 12-engines emendados; schemas e tipos gerados; chaves desenhadas | B-01…B-03 | ✅ |
| F1 | [A porta de resposta](F1-answer-port.md) | `QuestionResponder`, reivindicação, resolução pelo workflow, devolução com recomendação, prazo do respondedor, persistência e trilha | B-04…B-08 | ✅ |
| F2 | [Resposta fixa](F2-fixed-answer.md) | `question.answer` e `plan.decide` no formato e na validação; o adapter do workflow; resposta fixa e tirada de passo | B-09…B-12 | ✅ |
| F3 | [Sessão respondedora](F3-responder.md) | o respondedor de pergunta e o revisor de plano, `persistent`/`perQuestion`, saída com enum, devolução com recomendação | B-13…B-16 | ✅ |
| F4 | [Perfis](F4-profiles.md) | `balanced` e `autonomous` respondendo pelo respondedor e pelo revisor, tetos de recusa, `needsDecision`, sobrescritas | B-17…B-20 | ✅ |
| F5 | [Clientes](F5-clients.md) | web e app: marca, recomendação, linha respondida, passos no painel, conflito | B-21…B-24 | ✅ |
| F6 | [E2E](F6-e2e.md) | tudo acima pela porta do usuário, no web e no app | B-25…B-27 | ✅ |

Legenda: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

O andamento real fica em [progress.md](progress.md) — esta tabela é o índice, não o diário.

---

## Rastreio

Requisito → tarefa → documento normativo → cenários. **Nenhuma linha sem cenário.**

| Requisito | Tarefas | Documento normativo | Cenários |
|---|---|---|---|
| A exceção "workflow responde pergunta e plano, nunca ferramenta" está escrita numa ADR e nas normas | B-01 | [00-decisions](../../architecture/shared/00-decisions.md) · [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) · [backend/03](../../architecture/backend/03-modules.md) · [12-engines](../../architecture/shared/12-engines.md) | S-01 |
| O contrato carrega `handledBy`, `via: 'workflow'`, `answeredBy`, `recommendation` e a devolução, igual em TS e Dart | B-02 | [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) · [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) | S-02…S-04 |
| Os textos novos nas três pontas, presos pelo mapa | B-03 | [shared/02-i18n](../../architecture/shared/02-i18n.md) | S-05 |
| Um pedido de pergunta ou plano é reivindicado por um workflow, e nunca um de ferramenta | B-04, B-05 | [05 §permissão](../../architecture/shared/05-websocket-protocol.md#o-fluxo-de-permissão) | S-06…S-17 |
| O workflow resolve com respostas validadas; a primeira resposta vence | B-06 | [05 §permissão](../../architecture/shared/05-websocket-protocol.md#o-fluxo-de-permissão) | S-18…S-27 |
| Quem não sabe devolve ao humano, com push e recomendação, e o prazo do humano começa ali | B-07 | [05 §permissão](../../architecture/shared/05-websocket-protocol.md#o-fluxo-de-permissão) | S-28…S-36 |
| A reivindicação, a resposta e a devolução ficam gravadas e na trilha | B-08 | [backend/05-persistence](../../architecture/backend/05-persistence.md) | S-37…S-41 |
| `question.answer` e `plan.decide` existem no formato e só valem sob o gatilho certo, com as capacidades certas | B-09 | [12-engines](../../architecture/shared/12-engines.md) · proposta §6.5, §13 | S-42…S-50 |
| O workflow certo reivindica; dois workflows não respondem | B-10 | proposta §13.1, D-17 | S-51…S-57 |
| A resposta fixa responde sem ninguém, e o rótulo fora das opções vira decisão | B-11, B-12 | proposta §13.2 | S-58…S-67 |
| O respondedor lê a pergunta delimitada e devolve uma escolha válida, `unsure` ou nada | B-13…B-15 | proposta §13.3, §15.2 | S-68…S-84 |
| O revisor aprova ou recusa um plano com o motivo | B-16 | proposta §13.3, UC-10 | S-85…S-90 |
| Os perfis respondem pelo respondedor e pelo revisor, com teto e com o humano no fim | B-17…B-20 | proposta §9.7 | S-91…S-101 |
| O web e o app mostram quem está respondendo, a recomendação e quem respondeu | B-21…B-24 | [web/03-ui-system](../../architecture/web/03-ui-system.md) · [mobile/04-ui](../../architecture/mobile/04-ui.md) | S-102…S-112 |
| Tudo pela porta do usuário, nas duas pontas | B-25…B-27 | [06-testing-strategy](../../architecture/shared/06-testing-strategy.md#e2e--o-sistema-inteiro-pela-porta-do-usuário) | S-113…S-121 |

Detalhe de cada `S-nn` em [scenarios.md](scenarios.md).

---

## Árvore resultante

```
docs/architecture/shared/00-decisions.md          + ADR: workflow responde pergunta e plano
packages/contracts/schema/
├── events/permission-requested.schema.json       + handledBy
├── events/permission-resolved.schema.json        + via 'workflow', answeredBy
└── events/permission-handed-over.schema.json     novo: devolução ao humano, com recomendação
backend/src/
├── domain/permission/
│   ├── entities/permission-request.entity.ts     handledBy, recommendation, PermissionVia 'workflow'
│   └── value-objects/workflow-answerer.ts        WorkflowAnswerer { workflowId, runId, step }
├── application/permission/
│   ├── ports/question-responder.port.ts          QuestionResponder (claim)
│   ├── request-permission.use-case.ts            + o passo da reivindicação
│   ├── answer-as-workflow.use-case.ts            a resolução pelo workflow
│   └── hand-over-to-human.use-case.ts            a devolução, com recomendação
├── application/workflow/
│   ├── actions/question-answer.action.ts
│   ├── actions/plan-decide.action.ts
│   ├── responder/                                 respondedor, revisor, perfis
│   └── validation/answer-actions.rule.ts
├── adapter/outbound/workflow/workflow-question-responder.ts   implementa a porta
└── infrastructure/database/migrations/            permission_requests.handled_by, .recommendation
backend/test/fakes/agent-sdk/fixtures/             responder-turn.json, reviewer-turn.json
web/src/features/permission/components/            HandledByWorkflowBanner, WorkflowRecommendation
mobile/lib/features/permission/presentation/widgets/   handled_by_workflow_banner.dart, workflow_recommendation.dart
e2e/specs/workflow-auto-answers.spec.ts
mobile/integration_test/workflow_auto_answers_test.dart
```

Os caminhos em `application/workflow/` seguem a estrutura que o [32](../32-workflow-engine/README.md)
fixar; se ela for outra, vale a dele.

---

## Riscos e decisões em aberto

| # | Assunto | Estado |
|---|---|---|
| R-01 | **Injeção de prompt pela pergunta.** O texto da pergunta e das opções é do agente, e vai para o prompt do respondedor. Mitigação: entra delimitado e rotulado como dado; a saída é um enum dos rótulos válidos, validado por `validateAnswers`; o respondedor roda em `readOnly` e não aprova ferramenta nenhuma (proposta §15.2) | **mitigado** |
| R-02 | **Um revisor aprova um plano ruim.** Mitigação: aprovar o plano não aprova ferramenta — cada chamada continua passando pelas regras e pelo humano; a aprovação fica na trilha e no registro da execução, com o motivo | **mitigado** |
| R-03 | **O respondedor ocupa vaga de sessão e custa.** Um `persistent` por workflow, perguntas em fila, teto próprio de respondedores (`RC_WORKFLOW_MAX_RESPONDERS`, padrão 2) além do limite global, e a pergunta sem vaga espera dentro do `respondWithin` ([D-17](decisions.md#f3--sessão-respondedora)), custo somado à execução | **mitigado** |
| R-04 | **Corrida entre o humano e o workflow.** Os dois resolvem o mesmo `requestId`; vale a primeira que chega ao `PermissionRegistry`, como entre dois clientes hoje. Cenários S-24, S-25 | **aberto** |
| R-05 | **Laço**: o respondedor é uma sessão, e as perguntas dele disparariam outro workflow. Mitigação: o padrão de gatilho do 32 passou a `origin: any` ([32 · D-16](../32-workflow-engine/decisions.md#f3--gatilhos)), então a barreira é a profundidade — a sessão do respondedor herda a da execução, e a reivindicação acima do `maxDepth` não acontece —; a pergunta do próprio respondedor é recusada com motivo ([D-15](decisions.md#f3--sessão-respondedora)); e quem quer cortar na raiz escreve `origin: human` no `where` | **mitigado** |
| R-06 | **O fake SDK não sabe devolver saída estruturada.** O respondedor depende dela, e o e2e dele também. A capacidade é do 32, e o gravador já grava com `outputFormat` desde o 34: as fixtures são gravadas, só a saída inválida à mão ([D-25](decisions.md#f6--e2e)) | **mitigado** |
| R-07 | **Os perfis do 34 mudam de forma** antes desta F4. Mitigação: a F4 só começa com o 34 concluído e relê a tabela dele | **mitigado** |
| R-08 | **O prazo da pergunta corre enquanto o workflow responde**, e o humano receberia a pergunta com o relógio quase vencido. Mitigação: o prazo humano só arma na devolução; enquanto o workflow responde, vale o prazo do respondedor ([D-04](decisions.md#f1--a-porta-de-resposta)) | **mitigado** |

---

## Como executar este plano

Sob o [protocolo de validação](../../architecture/shared/11-validation-protocol.md):

1. **Estágio 0** — revise a [matriz de cenários](scenarios.md) antes de começar, e feche as
   decisões 🔲 de [decisions.md](decisions.md) que bloqueiam a fase.
2. Uma fase por vez, em ordem. Fase é a unidade do ciclo de validação.
3. Ao fim de cada fase: `pnpm verify`. Vermelho → corrige e **reinicia do primeiro portão**.
4. Registre cada ciclo em [progress.md](progress.md).
5. Três ciclos sem progresso no mesmo portão → **pare e escale**.

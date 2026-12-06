# Plano 31 — Caixa de decisões

**Objetivo:** tudo o que espera uma decisão do usuário — as perguntas, os planos e as permissões
das sessões, e as decisões que o workflow vai abrir — chega numa caixa só, no web e no app, com
contexto, opções, recomendação e evidência, e se responde com um toque, com push e lembrete.

**Critério de conclusão — é um comando, não uma opinião:**

```bash
pnpm verify:full         # portões 1-11, sai com código 0
pnpm test:e2e:mobile     # o e2e do app, que o verify:full não roda
```

**Depende de:** [plano 24 — Perguntas estruturadas](../24-structured-questions/README.md) (a
`interaction` de pergunta e a validação de respostas, que este plano copia no molde),
[plano 28 — Núcleo neutro](../28-agent-neutral-core/README.md) (a `interaction` canônica de
pergunta e de plano, o `kind` e o rótulo), [plano 14](../14-audit-explained/README.md) (o molde da
assinatura `audit.follow`) e [plano 17](../17-devices/README.md) (a cerca do aparelho que decide) —
todos concluídos. A B-17 usa o menu lateral do [plano 30](../30-mobile-side-menu/README.md), que já
está no código — o 30 ainda tem o E2E aberto, e a B-17 não o espera ([D-19](decisions.md#f3--mobile)).

**Insumo:** [proposta — Workflow de sessões](../../discovery/02-workflow-de-sessoes.md), §10.1 a
§10.5 (de onde vêm as decisões, o objeto, a caixa, a notificação, os prazos) e as decisões D-03,
D-24 e D-28 de lá. A proposta é o **porquê**; este plano é o contrato. Onde os dois divergem, vale
o plano, e a divergência está em [decisions.md](decisions.md) (D-02, D-03, D-04).

Arquivos irmãos: [matriz de cenários](scenarios.md) · [decisões em aberto](decisions.md) ·
[progresso](progress.md).

---

## Por quê

A proposta de workflow parte de uma premissa: **o trabalho roda sozinho, e quando para, para por um
motivo que tem nome e vira uma decisão estruturada**. Isso só funciona se existir um lugar onde o
usuário encontra, de qualquer tela, tudo o que está esperando por ele. Hoje esse lugar não existe:
uma pergunta ou um plano aparecem no card da sessão que os fez, e quem não está com aquela sessão
aberta só sabe deles pelo push.

Por isso este plano vem **antes** do motor ([plano 32](../32-workflow-engine/README.md)) e é útil
sozinho: com ele, as perguntas, os planos e as permissões pendentes de todas as sessões ficam numa
lista, ordenada pelo que mais bloqueia, respondível de lá. E o workflow, quando chegar, abre as
decisões dele pelo mesmo caminho, com push, lembrete e prazo já prontos.

Três escolhas dão forma ao plano:

| Escolha | Por quê |
|---|---|
| **Um módulo `decision` do núcleo**, não do workflow ([D-01](decisions.md#f0--normas-e-contrato)) | a caixa serve às sessões sem workflow nenhum; o workflow abre decisões por um caso de uso, e a seta nunca volta |
| **Os pedidos de permissão aparecem por projeção, e se respondem pelo fluxo de permissão** ([D-02](decisions.md#f0--normas-e-contrato)) | o pedido de permissão já tem dono, prazo, idempotência, "a primeira resposta vence" e a cerca de quem observa a sessão. Copiá-lo numa tabela seria ter dois estados para a mesma coisa, e uma rota nova de resposta seria um segundo portão na cerca do produto |
| **As telas sabem das decisões por uma assinatura, não por difusão** ([D-03](decisions.md#f0--normas-e-contrato)) | o protocolo não tem fan-out por usuário, só por sessão e por assinatura; quem não está olhando a caixa relê pelo REST, como a central de notificações |

---

## Escopo

### Entra

| | |
|---|---|
| As normas (backend/03 e 05, 05-websocket-protocol, 04-errors-and-http, 02-i18n, web/03, mobile/04), o contrato da decisão, das rotas e dos frames `decision.*`, e as chaves de texto | F0 |
| O backend: o domínio `decision`, a tabela `decisions`, abrir (idempotente), retirar, responder, lote e "vista"; a projeção dos pedidos de permissão; as rotas; a assinatura; o push; lembretes, prazos e retenção; a trilha | F1 |
| O web: a caixa em `/decisions`, o card de cada tipo, os desfechos, os atalhos, o contador, o deep link e o lote de recomendações | F2 |
| O app: a caixa no menu lateral, o card com botões grandes, a chegada pelo push com o estado relido | F3 |
| E2E: decisões semeadas, perguntas e planos do SDK falso, duas telas, o lote, o prazo, no web e no app; a regressão do fluxo de permissão | F4 |

### Não entra

- **Quem abre decisões além das sessões.** O motor de workflow e as origens dele (`handoff`,
  `error`, `preflight`, `limit`, `restart`, `explicit` de um passo `decision.request`) são do
  [plano 32](../32-workflow-engine/README.md) e do [34](../34-workflow-chained-work/README.md). Aqui
  só existe a porta (`OpenDecisionUseCase`) e a prova de que ela funciona, com decisões semeadas.
- **O tipo `list`** (a lista de lotes do planejador, editável) — do [plano 34](../34-workflow-chained-work/README.md)
  ([D-04](decisions.md#f0--normas-e-contrato)).
- **Evidência que não seja a sessão** (log de verificação, diff de lote, arquivo da spec): o
  `decision` mostra o `ref` como texto, e o plano que produz cada uma ensina a tela a abri-la.
- **Responder automaticamente** (respondedor, resposta fixa, perfis) — do
  [plano 35](../35-workflow-auto-answers/README.md).
- **Mudar o fluxo de permissão.** A sessão continua mostrando o mesmo card, o push de permissão
  continua o mesmo, e o `permission.resolve` continua a única forma de responder um pedido.
- **Decisão de outro usuário**, mesmo com acesso à mesma pasta ([D-06](decisions.md#f0--normas-e-contrato)).
- **Silenciar o push quando a caixa está aberta.** A decisão não é de uma sessão; o lembrete só
  respeita a "vista" ([D-11](decisions.md#f1--backend), [D-13](decisions.md#f1--backend)).

---

## Fases

Cada fase é um **arquivo próprio**, com suas tarefas detalhadas, cenários cobertos e critério
de conclusão. A ordem é dependência, não preferência — uma fase só começa com a anterior
verde. A exceção declarada: **F2 e F3** dependem só da F1, e podem correr em qualquer ordem entre
si.

| Fase | Arquivo | Entrega | Tarefas | Estado |
|---|---|---|---|---|
| F0 | [Normas e contrato](F0-norms.md) | normas emendadas, contrato gerado em TS e Dart, chaves desenhadas | B-01…B-03 | 🔲 |
| F1 | [Backend](F1-decision-backend.md) | domínio, tabela, casos de uso, projeção, rotas, assinatura, push, jobs, trilha | B-04…B-11 | 🔲 |
| F2 | [Web](F2-web.md) | serviço e hook, a caixa, o card, deep link e lote | B-12…B-15 | 🔲 |
| F3 | [Mobile](F3-mobile.md) | dados e controller, a caixa no menu, o card, a chegada pelo push | B-16…B-19 | 🔲 |
| F4 | [E2E](F4-e2e.md) | tudo acima pela porta do usuário, no web e no app | B-20…B-22 | 🔲 |

Legenda: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

O andamento real fica em [progress.md](progress.md) — esta tabela é o índice, não o diário.

---

## Rastreio

Requisito → tarefa → documento normativo → cenários. **Nenhuma linha sem cenário.**

| Requisito | Tarefas | Documento normativo | Cenários |
|---|---|---|---|
| As normas dizem o que é uma decisão, de onde vem, como se responde e como chega às telas | B-01 | [backend/03](../../architecture/backend/03-modules.md) · [backend/05](../../architecture/backend/05-persistence.md) · [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) · [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) | S-01 |
| O contrato carrega a decisão, as rotas e os frames, igual em TS e Dart | B-02 | [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) | S-02…S-04 |
| Os textos novos nas três pontas, sem nome de motor | B-03 | [02-i18n](../../architecture/shared/02-i18n.md) · [12-engines](../../architecture/shared/12-engines.md) | S-05 |
| Uma decisão se abre válida, se responde validada, e a primeira resposta vence | B-04 | [backend/01](../../architecture/backend/01-clean-architecture.md) | S-06…S-19, S-99 |
| A decisão fica no banco, e responder é atômico entre processos | B-05 | [backend/05](../../architecture/backend/05-persistence.md) | S-20…S-24 |
| Abrir é idempotente; retirar, responder, lote e "vista" têm dono, cerca e trilha | B-06 | [backend/03](../../architecture/backend/03-modules.md) · [08-authentication](../../architecture/shared/08-authentication.md) | S-25…S-36, S-100 |
| Os pedidos de permissão pendentes aparecem na caixa, e se respondem pelo fluxo de permissão | B-07 | [05 §permissão](../../architecture/shared/05-websocket-protocol.md#o-fluxo-de-permissão) · [12-engines](../../architecture/shared/12-engines.md) | S-37…S-44 |
| As rotas listam, mostram, respondem e marcam, sem conteúdo no log | B-08 | [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) · [03-logging](../../architecture/shared/03-logging.md) | S-45…S-50, S-101 |
| As telas sabem das decisões ao vivo, pela assinatura | B-09 | [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) | S-51…S-56, S-102 |
| O celular sabe de uma decisão nova, sem conteúdo no push | B-10 | [backend/03 §notification](../../architecture/backend/03-modules.md#notification) | S-57…S-62 |
| Lembretes, prazos e retenção no tempo certo, uma vez | B-11 | [backend/05](../../architecture/backend/05-persistence.md) · [13-environment-variables](../../architecture/shared/13-environment-variables.md) | S-23, S-63…S-67 |
| O web lê, segue e converge | B-12 | [web/04-state-and-data](../../architecture/web/04-state-and-data.md) | S-68…S-70 |
| O web mostra a caixa e o contador | B-13 | [web/03-ui-system](../../architecture/web/03-ui-system.md) | S-71, S-72 |
| O web mostra e responde cada tipo, com os desfechos | B-14 | [web/03-ui-system](../../architecture/web/03-ui-system.md) | S-73…S-78, S-103, S-104 |
| O web abre por deep link e responde em lote | B-15 | [web/03-ui-system](../../architecture/web/03-ui-system.md) | S-79, S-80 |
| O app lê, segue e converge | B-16 | [mobile/03-state-and-data](../../architecture/mobile/03-state-and-data.md) | S-81 |
| O app mostra a caixa no menu | B-17 | [mobile/04-ui](../../architecture/mobile/04-ui.md) | S-82 |
| O app mostra e responde cada tipo | B-18 | [mobile/04-ui](../../architecture/mobile/04-ui.md) | S-83…S-86 |
| O push abre a decisão no estado certo | B-19 | [mobile/04-ui](../../architecture/mobile/04-ui.md) | S-87, S-88 |
| Tudo pela porta do usuário, no web e no app | B-20…B-22 | [06-testing-strategy](../../architecture/shared/06-testing-strategy.md#e2e--o-sistema-inteiro-pela-porta-do-usuário) | S-89…S-98 |

Detalhe de cada `S-nn` em [scenarios.md](scenarios.md).

---

## Árvore resultante

```
packages/contracts/schema/
├── definitions/decision.schema.json
├── http/decision-*.schema.json                  a página, a resposta, o lote
├── commands/decision-{follow,unfollow}.schema.json
└── events/decision-{opened,answered,superseded}.schema.json
backend/src/
├── domain/decision/                             Decision, validateDecision, validateDecisionAnswer, erros
├── application/decision/                        open, supersede, cancel, answer, answer-batch, seen, list
│   └── ports/                                   DecisionRepository, DecisionEvents
├── application/permission/permission-registry.ts   + pendingOfUser
├── application/notification/notify-decision.use-case.ts
├── adapter/inbound/http/decision/               o controller
├── adapter/inbound/ws/decision/                 decision.follow / unfollow
├── adapter/outbound/decision/emitter-decision.events.ts
├── adapter/outbound/persistence/                o repositório do Postgres
├── infrastructure/jobs/decision-{reminder,deadline,purge}.job.ts
└── infrastructure/database/migrations/00xx_decisions.sql
web/src/
├── app/DecisionsRoute.tsx
└── features/decisions/                          api, services, store, hooks, components (DecisionInbox, DecisionCard)
mobile/lib/features/decision/                    data, domain, presentation (decision_inbox_page, decision_card)
e2e/
├── fixtures/decisions.ts
└── specs/decision-inbox.spec.ts
mobile/integration_test/decision_inbox_test.dart
```

---

## Riscos e decisões em aberto

| # | Assunto | Estado |
|---|---|---|
| R-01 | **Um segundo caminho de resposta para permissão** furaria a cerca de "quem observa a sessão". Mitigação: a projetada só se responde pelo `permission.resolve`, com a sessão anexada; a rota devolve `409` ([D-02](decisions.md#f0--normas-e-contrato), [D-07](decisions.md#f0--normas-e-contrato)), com cenário (S-42) | **aberto** |
| R-02 | **O registro de pedidos é em memória**: a projeção some num reinício. Aceito: o pedido morre com o processo também, e a caixa não pode mostrar o que ninguém mais vai receber (S-44) | **aceito** |
| R-03 | **Nenhum produtor real de decisão `explicit`** até o [plano 32](../32-workflow-engine/README.md): a forma do objeto pode precisar mudar quando o motor a usar. Mitigação: o objeto segue o §10.2 da proposta, e a F0 do 32 o revisa; o contrato é versionado pelo gerador, e campos novos são opcionais | **aberto** |
| R-04 | **O plano 30 ainda está aberto**, e a entrada da caixa no app depende do menu lateral dele. Fechado pela [D-19](decisions.md#f3--mobile): o menu já está no código, e a B-17 o usa sem esperar o E2E do 30 | **fechado** |
| R-05 | **Um cliente sem assinatura perde a decisão nova** até reler. Mitigação: releitura no foco e na reconexão, o push no celular, e o contador da navegação segue a assinatura enquanto o web está aberto | **aberto** |
| R-06 | **Clientes antigos diante de um `kind` novo** (o `list` do plano 34). Mitigação: tipo desconhecido é desenhado como "abra no web para responder", sem botão — falha fechada, com cenário no plano que o introduzir | **aberto** |
| R-07 | **Outra sessão na mesma árvore** rodando o verify ao mesmo tempo derruba portões. Mitigação: antes de cada `pnpm verify`, conferir com `ps` se outra está rodando | **aberto** |
| R-08 | **Os jobs de lembrete e de prazo** competem com a resposta humana. Mitigação: os três escrevem pelo mesmo `UPDATE … WHERE status = 'open'`, e o lembrete grava o degrau antes de enviar (S-64, S-67) | **aberto** |

---

## Como executar este plano

Sob o [protocolo de validação](../../architecture/shared/11-validation-protocol.md):

1. **Estágio 0** — revise a [matriz de cenários](scenarios.md) antes de começar, e feche as
   decisões 🔲 de [decisions.md](decisions.md) que bloqueiam a fase.
2. Uma fase por vez, em ordem. Fase é a unidade do ciclo de validação.
3. Ao fim de cada fase: `pnpm verify`. Vermelho → corrige e **reinicia do primeiro portão**.
4. Registre cada ciclo em [progress.md](progress.md).
5. Três ciclos sem progresso no mesmo portão → **pare e escale**.

# F0 — Normas e contrato

Plano: [31 — Caixa de decisões](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** nada dentro do plano; das decisões da [F0](decisions.md#f0--normas-e-contrato)
(D-01…D-08, D-22 e D-23, todas ✅).
**Entrega:** as normas dizem o que é uma decisão, de onde ela vem, como se responde e como chega às
telas; o contrato gerado carrega o objeto decisão, as rotas e os frames `decision.*`, igual em
TypeScript e Dart; as chaves de texto estão desenhadas.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-01 — Emendar as normas ✅

Antes de qualquer código, os documentos normativos dizem o que este plano vai construir:

- [backend/03-modules](../../architecture/backend/03-modules.md): o módulo **`decision`** no
  catálogo e nas fronteiras. Ele conhece o `permission` (lê os pedidos pendentes pelo
  `PermissionRegistry`, para a projeção da D-02), o `notification` (push) e o `auth` (a cerca do
  aparelho); ninguém do núcleo o importa, e o `workflow` dos planos seguintes o chama por caso de
  uso (D-01). A regra entra no `dependency-cruiser` na mesma mudança que cria o módulo (B-04).
- [backend/05-persistence](../../architecture/backend/05-persistence.md): a tabela `decisions` e a
  regra de retenção da D-12.
- [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md): a assinatura
  `decision.follow`/`decision.unfollow` e os três eventos, no molde do `audit.follow` (D-03); e um
  parágrafo dizendo que uma decisão projetada de permissão **se responde pelo `permission.resolve`**,
  com a sessão anexada (D-02).
- [04-errors-and-http](../../architecture/shared/04-errors-and-http.md): os seis códigos da D-08.
  Conferir o `409` da D-07 contra a tabela de status; se a norma pedir outro, mudar a D-07 com o
  efeito.
- [02-i18n](../../architecture/shared/02-i18n.md) e o catálogo de push no
  [backend/03 §notification](../../architecture/backend/03-modules.md#notification): as chaves
  `push.decision.*` (D-05).
- [web/03-ui-system](../../architecture/web/03-ui-system.md) e [mobile/04-ui](../../architecture/mobile/04-ui.md):
  a caixa e o card de decisão como componentes do sistema, com a ordem da D-15 e os atalhos da D-18.

A forma do objeto decisão segue o [§10.2 da proposta](../../discovery/02-workflow-de-sessoes.md),
com os tipos da D-04. Os campos que só o workflow preenche (`sourceRef.runId`, `step`, `item`) são
opcionais e opacos para o `decision`: o [plano 32](../32-workflow-engine/README.md) os preenche.

### B-02 — O contrato ✅

Em `packages/contracts/schema/`:

- `definitions/decision.schema.json`: o objeto — `id`, `source`, `sourceRef` (opaco), `title`,
  `context`, `questions[1..4]` (`id`, `prompt`, `kind`, `options[2..4]` com `id`, `label`,
  `description`, `consequence`, `needsText`, `prefill`; `allowOther`; `recommendation` com
  `option` · `options[]` · `text`, `why` e `confidence` — uma por pergunta, [D-22](decisions.md#f0--normas-e-contrato)),
  o texto de resposta com `maxLength` 20 000 ([D-23](decisions.md#f0--normas-e-contrato)),
  `evidence[]` (`kind`, `ref`), `blocks`, `deadline`, `onDeadline`,
  `status`, `answer`, `answeredBy`, `answeredFrom`, `answeredAt`, `seenAt`, `createdAt`. Uma decisão
  projetada leva `session` e `permissionRequestId`, e nada de `questions` (a pergunta é a do pedido).
- `http/`: a página da lista, a decisão, o corpo da resposta, o corpo e o resultado do lote.
- `commands/decision-follow.schema.json`, `commands/decision-unfollow.schema.json`;
  `events/decision-opened.schema.json`, `decision-answered`, `decision-superseded`.
- os seis códigos no catálogo de erros das três pontas.

`pnpm contracts:generate` gera os tipos e os guards de TypeScript e Dart. Os frame types novos
entram na lista do `test/unit/contracts-guards.spec.mjs` da raiz, e o `vitest` da raiz e o
typecheck rodam antes do `pnpm verify` — é onde uma mudança de contrato costuma quebrar primeiro.

### B-03 — Chaves de texto ✅

As chaves de `en` e `pt-BR` desenhadas aqui, em três lugares: o push no backend
(`push.decision.title`, `push.decision.body`, `push.decision.reminder`), o web (a caixa, o card, os
estados "respondida por…", "retirada", "vencida", o lote, os erros) e o app (os mesmos, em ARB).
Nenhuma com nome de motor: onde a frase fala do agente, é `{agent}`.

As chaves **entram com o código que as usa** — as do push na F1, as do web na F2, as do app na F3
—, porque chave declarada e não usada é órfã para o `pnpm i18n:check` (lição do
[plano 24, D-33](../24-structured-questions/decisions.md)). A B-03 fecha com a lista desenhada e
guardada neste arquivo; o `i18n:check` do fim de cada fase prova que nenhuma ficou órfã.

**A lista desenhada** (2026-12-06). As do push e as de erro entraram com a F1 — os erros são
`messageKey` que o backend manda, e o `i18n:check` exige a tradução no web desde que o código existe;
as da tela entram com a F2 (web) e a F3 (app, em ARB, pelo mapa de `scripts/i18n-shared.json`):

| Onde | Chaves | Entra em |
|---|---|---|
| backend (push) | `push.decision.title`, `push.decision.body`, `push.decision.reminder` — frases nossas, sem nada da decisão ([D-28](decisions.md#f0--normas-e-contrato)) | F1 |
| web (erros) | `decision.error.notFound`, `.notOwned`, `.answerInvalid`, `.alreadyAnswered`, `.gone`, `.notAnswerableHere` | F1 |
| web (trilha) | `audit.eventKind.decisionAnswered` — o fato novo da trilha, explicado na tela de auditoria | F1 |
| web (tela) | `decisions.title`, `decisions.nav`, `decisions.help.*` (o que aparece ali e de onde vem), `decisions.empty.*`, `decisions.group.{run,session,item,other}`, `decisions.recent.*`, `decisions.card.*` (recomendada, porquê, confiança, consequência, responder, "Outro", texto, evidência), `decisions.outcome.*` (respondida por você / por outro aparelho / pelo prazo, retirada, cancelada, vencida, erro de rede), `decisions.batch.*` (aceitar recomendações, a lista, confirmar) | F2 |
| app | as mesmas da tela do web, em camelCase (`decisionsTitle`, …), e as de erro em `failure_messages.dart` | F3 |

Nenhuma com nome de motor: onde a frase fala do agente, é `{{agent}}` / `{agent}`.

---

## Cenários cobertos

S-01…S-05.

---

## Critério de conclusão

```bash
pnpm verify
```

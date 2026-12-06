# F1 — A porta de resposta

Plano: [35 — Respostas automáticas](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F0](F0-norms.md), e das decisões da [F1](decisions.md#f1--a-porta-de-resposta):
D-04…D-08 (todas ✅).
**Entrega:** o `permission` sabe que um pedido de pergunta ou plano pode ser reivindicado por um
workflow, aceita a resposta dele validada como a de um humano, e sabe devolvê-lo ao humano com uma
recomendação. Nada aqui conhece o formato do workflow: a porta é implementada na [F2](F2-fixed-answer.md).

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-04 — O domínio 🔲

Em `backend/src/domain/permission/`, sem framework:

- `PermissionVia` ([permission-request.entity.ts](../../../backend/src/domain/permission/entities/permission-request.entity.ts))
  ganha `'workflow'`; `PermissionAnswer` ganha `answeredBy?: WorkflowAnswerer`
  ([D-01](decisions.md#f0--normas-e-contrato));
- value object `WorkflowAnswerer` `{ workflowId, workflowName, runId, step }`;
- `PermissionRequest` ganha `handledBy: WorkflowAnswerer | null` e `recommendation` (a forma do
  contrato), com as transições `claim(answerer, respondBy)` e `handOver(reason, recommendation)`:
  só um pedido **pendente** de `interaction` `question` ou `plan` pode ser reivindicado; só um
  reivindicado pode ser devolvido; um resolvido não muda mais;
- função pura `claimable(request)`: `true` só para `interaction.kind ∈ HUMAN_ONLY_KINDS`
  ([mode-approval.ts](../../../backend/src/domain/permission/services/mode-approval.ts)) — é o
  ponto que faz "nunca ferramenta" ser verdade por construção, e não por cuidado de quem chama.

### B-05 — A porta e o passo novo do `RequestPermissionUseCase` 🔲

- `backend/src/application/permission/ports/question-responder.port.ts`: `QuestionResponder`, com
  `claim(request): Promise<WorkflowAnswerer | { conflict: readonly WorkflowRef[] } | null>`. O
  `permission` declara; o `workflow` implementa (F2). Um adapter nulo é o padrão quando o módulo de
  workflow não está registrado (testes, e o boot sem workflow).
- No [request-permission.use-case.ts](../../../backend/src/application/permission/request-permission.use-case.ts),
  depois do `autoAnswer.tryAnswer` e antes de armar o prazo e publicar
  ([D-07](decisions.md#f1--a-porta-de-resposta)): se `claimable(request)`, pergunta à porta,
  passando o pedido inteiro — com o `userId`, que a implementação usa para considerar só os
  workflows do dono da sessão ([D-08](decisions.md#f1--a-porta-de-resposta), B-10).
  - **reivindicado** → `request.claim(...)`; arma o prazo do respondedor (não o humano —
    [D-04](decisions.md#f1--a-porta-de-resposta)); publica `permission.requested` com `handledBy`;
    **não** chama `events.requested` (sem push — [D-05](decisions.md#f1--a-porta-de-resposta));
  - **conflito** → segue como hoje e, logo depois, publica `permission.handedOver` com
    `reason: 'conflict'` ([D-11](decisions.md#f2--resposta-fixa));
  - **nada** → como hoje, byte a byte (cenário de regressão).
- Uma porta que lança ou demora é tratada como "nada": a pergunta nunca pode ficar sem ninguém por
  causa do workflow. Teto de espera da porta configurável; o erro é logado em `warn` com o
  `requestId`, nunca engolido.
- O `PermissionDeadlines` ganha o prazo do respondedor, com o mesmo mecanismo do prazo humano: ao
  vencer, chama a devolução (B-07) com `reason: 'timeout'`.

### B-06 — A resposta pelo workflow 🔲

`backend/src/application/permission/answer-as-workflow.use-case.ts` — o caminho pelo qual o
`workflow` responde, chamado pelo adapter da F2, e não o `ResolvePermissionUseCase` do humano
(que exige dono e aparelho):

- só aceita um pedido **reivindicado pelo mesmo `WorkflowAnswerer`**; outro workflow, ou um
  pedido já devolvido, é recusado (`PermissionNotClaimedError`, interno — não sai pela API);
- valida com `validateAnswers` ([question.ts](../../../backend/src/domain/permission/services/question.ts))
  — a mesma do humano, sem reescrever. Uma resposta inválida **não** resolve: devolve ao humano
  com `reason: 'invalidAnswer'` (B-07);
- um plano aprovado é `allow`; recusado é `deny` com `reason` obrigatório — a mesma regra do
  humano;
- liquida pelo `settle-permission` que já existe, com `auto: true`, `via: 'workflow'`,
  `resolvedBy: null`, `answeredBy`; a primeira resposta vence, pelo `PermissionRegistry`: o humano
  que respondeu antes ganha, e a resposta do workflow vira um no-op logado;
- o modo da sessão depois de um plano aprovado (`thenMode`,
  [D-14](decisions.md#f2--resposta-fixa)) é aplicado pelo `ApplyPermissionModeUseCase` que já existe,
  e `allowAll` é recusado aqui também — defesa em profundidade além da validação do formato.

### B-07 — Devolver ao humano 🔲

`backend/src/application/permission/hand-over-to-human.use-case.ts`:

- `request.handOver(reason, recommendation)`; arma o **prazo humano inteiro**, contado dali;
  publica `permission.handedOver`; e só então chama `events.requested` — o push que a reivindicação
  segurou sai agora, com a chave de devolução (sem o texto da pergunta, como hoje — plano 24 · D-22);
- a recomendação é validada contra as perguntas publicadas antes de ser gravada; uma recomendação
  inválida é descartada (e logada), e o pedido vai sem ela — nunca uma recomendação de um rótulo
  que não existe;
- idempotente: devolver um pedido já devolvido ou já resolvido não faz nada.

### B-08 — Persistência e trilha 🔲

- Migration nova em `backend/src/infrastructure/database/migrations/`: em `permission_requests`,
  `handled_by jsonb null`, `recommendation jsonb null`, `handed_over_reason text null`, e o
  `answered_by jsonb null` da resolução. Nunca alterar migration aplicada
  ([backend/05](../../architecture/backend/05-persistence.md)).
- Mapper e repositório; o replay do `session.attach` e o `GET` de estado devolvem os campos.
- Trilha (módulo `audit`): a resolução pelo workflow grava a linha de decisão com `via: 'workflow'`
  e o `answeredBy`, e a explicação do [plano 14](../14-audit-explained/README.md) diz "respondida
  pelo workflow «nome», execução «id»" em vez de "quem respondeu de qual aparelho". A reivindicação
  e a devolução também são fatos da trilha.
- Log `debug` de cada borda: reivindicação pedida, resultado, devolução, resposta — com ids, `kind`
  e motivo, nunca o texto da pergunta nem da resposta.

Testes: unit do domínio e de cada caso de uso (com a porta falsa), integration com o banco e com
o `dependency-cruiser` (a regra nova de B-01).

---

## Cenários cobertos

S-06…S-41.

---

## Critério de conclusão

```bash
pnpm verify
```

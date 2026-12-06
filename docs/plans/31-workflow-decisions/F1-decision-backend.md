# F1 — Backend

Plano: [31 — Caixa de decisões](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F0](F0-norms.md), e das decisões da [F1](decisions.md#f1--backend): D-09…D-16,
D-24 e D-25 (todas ✅).
**Entrega:** o módulo `decision` abre, guarda, lista, retira e responde decisões; projeta na
mesma lista os pedidos de permissão pendentes; avisa as telas pela assinatura e o celular pelo push;
lembra, vence e apaga no tempo certo.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-04 — O domínio 🔲

Em `backend/src/domain/decision/`, sem framework:

- a entidade `Decision`, com as setas de estado do §8.3 da proposta reduzidas ao que uma decisão
  tem: `open → answered | superseded | cancelled | expired`, e nada sai de um estado final;
- `validateDecision(opening)`, função pura que recusa o que não se desenha: 0 ou mais de 4
  perguntas, menos de 2 ou mais de 4 opções numa `single`/`multi`, recomendação (por pergunta, D-22)
  que aponta opção inexistente ou não cabe no `kind`, `onDeadline: recommended` numa decisão que não é
  totalmente recomendada, prazo no passado (`DecisionInvalidError`
  — é erro de quem abre, um bug, não um erro de cliente);
- `validateDecisionAnswer(decision, answers)`, no molde do `validateAnswers` do plano 24
  (`backend/src/domain/permission/services/question.ts`): escolha única com mais de uma escolha,
  `multi` vazia, `confirm` fora de sim/não, `text` vazio depois de `trim` ou acima de 20 000
  caracteres (`DECISION_TEXT_MAX`, D-23 — vale também para o texto de opção com `needsText`), opção com
  `needsText` sem texto, "Outro" sem `allowOther` → `DecisionAnswerInvalidError`
  (`DECISION_ANSWER_INVALID`). `details[]` diz a regra e o `questionId`, nunca o texto digitado;
- **a primeira resposta vence**, como no `PermissionRequest`: `answer()` numa decisão respondida
  não lança erro de domínio genérico, devolve quem venceu, e o caso de uso transforma em
  `DECISION_ALREADY_ANSWERED` (D-16);
- `expire(now)`: aplica o `onDeadline` (D-09).

As regras do módulo entram no `dependency-cruiser` na mesma mudança: o `domain/decision` não
importa nada de fora do domínio.

### B-05 — Persistência 🔲

- migration nova em `backend/src/infrastructure/database/migrations/` (a próxima livre — hoje a
  última é `0039_audit_saved_views.sql`; conferir na hora), tabela `decisions`: `id`, `user_id`,
  `source`, `source_ref jsonb`, `idempotency_key` (única por usuário), `title`, `context`,
  `questions jsonb`, `recommendation jsonb`, `evidence jsonb`, `blocks`, `deadline`, `on_deadline`,
  `reminders_sent`, `seen_at`, `status`, `answer jsonb`, `answered_by`, `answered_from`,
  `answered_by_device_id`, `answered_at`, `closed_reason`, `created_at`; índices por
  `(user_id, status)` e pelo prazo das abertas;
- a porta `DecisionRepository` em `application/decision/ports/` e o adapter do Postgres em
  `adapter/outbound/persistence/`, no padrão do [backend/05](../../architecture/backend/05-persistence.md);
- responder é um `UPDATE … WHERE status = 'open'` na mesma transação que lê o vencedor quando não
  atualiza nada: é o que torna "a primeira vence" verdade também entre dois processos (S-22);
- I/O logado em `debug` com ids, estado e contagens — nunca título, contexto ou resposta.

### B-06 — Abrir, retirar e responder 🔲

Em `backend/src/application/decision/`:

- `OpenDecisionUseCase` — a porta de entrada que o [plano 32](../32-workflow-engine/README.md) e o
  [34](../34-workflow-chained-work/README.md) usam. Idempotente pela chave que quem abre dá (por
  exemplo, execução + passo + visita): a mesma chave devolve a mesma decisão, sem segundo evento;
- `SupersedeDecisionUseCase` e `CancelDecisionUseCase` — quem abriu retira (uma execução parada, um
  lote pulado); numa decisão já fechada, nada acontece;
- `AnswerDecisionUseCase` — dono (`DECISION_NOT_OWNED`), cerca do aparelho
  (`ResolveDeviceUseCase.ensureCanDecide`, D-06), estado (`DECISION_GONE` com o motivo), validação
  (B-04), gravação (B-05), evento, trilha;
- `AnswerDecisionBatchUseCase` — cada item independente, com o desfecho por id (D-14); responde
  cada pergunta pela recomendação dela, e a decisão que não é totalmente recomendada volta com o
  desfecho `notRecommended` (D-22);
- `MarkDecisionSeenUseCase` — `seenAt`, idempotente (D-11); numa projetada, nada (D-24);
- a porta `DecisionEvents` (`opened`, `answered`, `superseded`), com um adapter no barramento
  (`adapter/outbound/decision/emitter-decision.events.ts`, no molde dos `emitter-*.events.ts` que
  já existem). É por ela que quem abriu fica sabendo da resposta, sem que o `decision` o conheça;
- a trilha: um tipo novo `decision.answered` em
  `backend/src/domain/audit/value-objects/audit-event-kind.value-object.ts`, com quem, de qual
  aparelho e endereço, a opção escolhida — sem o texto livre (ele pode ser longo e é do usuário;
  fica no registro da decisão).

### B-07 — A projeção dos pedidos de permissão 🔲

- `PermissionRegistry` (`backend/src/application/permission/permission-registry.ts`) ganha
  `pendingOfUser(userId)` — hoje só há `pendingFor(sessionId)`;
- `ListOpenDecisionsUseCase` une as decisões abertas do banco com os pedidos pendentes do usuário,
  mapeados para a mesma forma: `source` pelo `interaction.kind` (`question`, `plan`) ou `permission`,
  título pelo rótulo canônico que o `permission-payloads.ts` já monta — **nunca** o nome da
  ferramenta nem o input cru (regra 12 do AGENTS.md);
- o id de uma projetada é derivado do pedido (`permission:<requestId>`), e responder por
  `POST /decisions/:id/answer` dá `409 DECISION_NOT_ANSWERABLE_HERE` (D-07);
- um listener da porta `PermissionEvents`
  (`backend/src/application/permission/ports/permission-events.port.ts`, que já publica
  `requested` e `resolved`) traduz pedido aberto em `decision.opened`, respondido por humano em
  `decision.answered`, e vencido pelo prazo ou fechado pela sessão encerrada em
  `decision.superseded` — **sem** gravar nada e **sem** push (D-13). Se o `resolved` não distinguir
  o prazo e o fim da sessão de uma resposta humana, a distinção entra nele (é o `auto`/`resolvedBy`
  que o `permission.resolved` já leva).

### B-08 — As rotas 🔲

Um controller em `backend/src/adapter/inbound/http/decision/`, com o `BearerAuthGuard`:

| Rota | Resposta |
|---|---|
| `GET /decisions?status=open\|recent&cursor=` | a página, na ordem da D-15 e da D-25, com as projetadas |
| `GET /decisions/:id` | a decisão, aberta ou com o desfecho |
| `POST /decisions/:id/answer` | `200` com a decisão respondida; `409`, `410`, `403`, `404`, `422` pela D-08 |
| `POST /decisions/:id/seen` | `204`, idempotente; numa projetada, `204` sem efeito e sem consulta (D-24) |
| `POST /decisions/answer-batch` | `200` com o desfecho por id; `400` vazio ou acima de 50 |

O corpo das respostas e as respostas devolvidas são marcados com `@OmitFromLog`, como as
notificações: o log de I/O diz ids, estados e contagens (S-49). Rotas documentadas no
[backend/03](../../architecture/backend/03-modules.md) na mesma mudança.

### B-09 — A assinatura WebSocket 🔲

Em `backend/src/adapter/inbound/ws/decision/`, no molde do
`backend/src/adapter/inbound/ws/audit/audit-follow.gateway-handler.ts`: `decision.follow` abre uma
assinatura com `seq` próprio (`EndableStream`), teto de 4 por connection, liberada quando a
connection cai; `decision.unfollow` pelo `unfollowHandler` que já existe. Os eventos carregam a
decisão inteira (a connection está autenticada e é do dono). Quem não segue relê pelo REST (D-03).
Seguir as decisões **não** é observar uma sessão: o `audience.isWatching` do push de permissão não
conta essa assinatura (D-26).

### B-10 — Push 🔲

`NotifyDecisionUseCase` em `backend/src/application/notification/`, ouvindo `decision.opened` e o
fechamento: um push por decisão aberta para os aparelhos aprovados, pelo `PushDispatcher`, com tag
`decision:<id>`, payload `{ kind: 'decision', decisionId }` e título e corpo genéricos no idioma do
aparelho (D-05); cancelado pela tag quando ela fecha (D-13). Decisão já fechada quando o push iria
sair não manda nada (S-59). A projetada não passa por aqui.

As chaves `push.decision.*` entram em `backend/src/shared/i18n/locales/{en,pt-BR}.json` nesta task.

### B-11 — Lembretes, prazos e retenção 🔲

Três jobs em `backend/src/infrastructure/jobs/`, no molde do `periodic-job.ts` e do `sweep-job.ts`:

- **lembrete** (`decision-reminder.job.ts`): os degraus de `RC_DECISION_REMINDERS` (padrão
  `30m,2h,8h`), só para decisão aberta, com `blocks` e sem `seenAt`; o degrau enviado é gravado em
  `reminders_sent` antes do envio, e um job que roda duas vezes no mesmo minuto não manda dois
  (D-10). A variável entra em `infrastructure/config/environment.ts` com validação, no
  `.env.example` com o comentário e no catálogo gerado por `pnpm env:docs` (AGENTS.md regra 13);
- **prazo** (`decision-deadline.job.ts`): aplica o `onDeadline` das vencidas, inclusive as que
  venceram com o backend desligado, pelo mesmo `UPDATE … WHERE status = 'open'` da resposta humana
  — quem chegar primeiro vence (S-67);
- **retenção** (`decision-purge.job.ts`): 30 dias depois de fechada, exceto as de uma execução
  (`source_ref` com `runId`, D-12).

---

## Cenários cobertos

S-06…S-67, S-99…S-102.

---

## Critério de conclusão

```bash
pnpm verify
```

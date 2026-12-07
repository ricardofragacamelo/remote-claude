# F5 — Ações e controles

Plano: [32 — Workflow: motor e persistência](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F4](F4-engine.md) e do [plano 31](../31-workflow-decisions/README.md) concluído (a
`OpenDecision` e a caixa). Das decisões da [F5](decisions.md#f5--ações-e-controles): D-23…D-27
(todas ✅).
**Entrega:** o agente devolve saída estruturada pela porta de motor; as ações `session.start`,
`session.prompt`, `session.interrupt`, `session.close`, `notify`, `decision.request`, `wait` e
`workflow.run` funcionam; as sessões abertas por workflow respeitam a política de permissão do passo;
os controles da execução funcionam e chegam ao vivo pela assinatura `workflow.watch`.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-25 — Saída estruturada pela porta de motor 🔲

- O dialeto curto do §6.8 da proposta (`text`, `number`, `boolean`, `enum`, `list`, `object`) vira
  JSON Schema no domínio (S-123).
- `AgentSessionStart` ganha `outputSchema?`; o núcleo só o manda se a sessão tem
  `structuredOutput` (S-127). O turno concluído (`EngineTurnUsage`/evento interno da sessão) ganha
  `structured?` — **não** vai para o WS ([D-25](decisions.md#f5--ações-e-controles)).
- No adapter do Claude: `outputFormat: { type: 'json_schema', schema }` em
  `adapter/outbound/engines/claude/sdk-options.factory.ts`, e o `structured_output` do `result` lido
  no `sdk-message.mapper.ts` (S-124). `error_max_structured_output_retries` vira o motivo canônico
  que o workflow traduz em `invalidOutput` (S-126). Nada disso sai de `engines/claude`
  (`pnpm neutral:check`).
- O motor valida a saída contra o schema de novo, do lado de cá: o que não valida falha o passo
  (S-125).
- O fake SDK (`backend/test/fakes/agent-sdk/scripted-query.ts`) registra o `outputFormat` recebido e
  devolve `structured_output` de uma fixture; o motor de teste
  (`backend/test/fakes/engine/test-engine.ts`) ganha a capacidade configurável.

### B-26 — As ações de sessão 🔲

Porta `WorkflowSessions` em `application/workflow/ports/`, com adapter que chama o `session` pelas
portas e casos de uso dele (`start-session.use-case.ts`, `drive-session.use-cases.ts`,
`session-ender.ts`) — o `workflow` nunca importa o `session` direto
([backend/03 §Fronteiras](../../architecture/backend/03-modules.md)):

- `session.start` (`workspace`, `prompt`, `engine?`, `model?`, `effort?`, `permissions`,
  `allow?`, `output.schema?`, `waitFor`, `closeAfter`, `resume?`): abre com a origem `workflow` (B-16), manda
  o prompt interpolado e devolve `sessionId`, `conversation`, `text`, `structured`, `cost` (S-128…S-130);
- `session.prompt` só numa sessão da execução ou do gatilho (S-131); `session.interrupt` e
  `session.close`;
- sem vaga na instalação (`SESSION_LIMIT_REACHED`), o passo espera vaga com `noCapacity` (S-132);
- falha do motor vira `sessionFailed` com o motivo canônico (S-133).

### B-27 — As políticas de permissão 🔲

Os cinco valores de [D-08](decisions.md#f1--o-formato-do-workflow), aplicados pelo `permission`,
que **não** sabe de workflow: a sessão carrega uma política de aprovação
(`approvalPolicy: 'human' | 'rulesOnly'`) e, no perfil `auto`, uma lista de aprovação da sessão
(`sessionAllow: { kind, under?, command? }[]`) no início, junto do modo de permissão. Para o
`permission`, é uma lista genérica de "o que esta sessão já tem aprovado"; quem a escreve é a ponte
do workflow.

| `permissions` | Modo | Política | Efeito |
|---|---|---|---|
| `ask-human` | o da sessão | `human` | como uma sessão normal (S-134) |
| `rules-then-human` | o da sessão | `human` | o que as regras autorizam roda; o resto vira pedido, que aparece na caixa do 31 (S-135). A espera longa é do 34 |
| `rules-only` | o da sessão | `rulesOnly` | o que as regras não autorizam é negado na hora, com o motivo canônico `deniedByPolicy` que o adapter traduz para o agente ([D-26](decisions.md#f5--ações-e-controles)) (S-136) |
| `read-only` | `readOnly` | `rulesOnly` | escrita negada pelo gate (S-137) |
| `auto` | o da sessão | `human` + `sessionAllow` | o que casa a lista `allow` roda sem perguntar; o resto segue como `rules-then-human` ([D-23](decisions.md#f5--ações-e-controles)) (S-239, S-240) |

**O perfil `auto`.** A lista é avaliada **depois das regras e antes de publicar o pedido** — o
pedido que ela aprova nunca chega a existir para a tela, e o que ela não aprova segue o caminho
normal. O casamento usa o `kind` canônico do pedido e o alvo canônico que o adapter já extrai para
as regras: `under` casa o caminho **normalizado** (sem `..`, dentro do `workspace`, S-242); `command`
casa o comando em glob, e um comando composto (`a && b`, `a; b`, pipe) só passa se **cada** parte
casar — a mesma divisão das regras do plano 15 (S-240). A lista é congelada na abertura da sessão:
uma versão nova do workflow não muda as sessões que já rodam (S-243). Cada aprovação vai para a
trilha como decisão da política da sessão, com a origem `workflow`, a execução e o passo (S-244), e
o `readOnly` do gate vence a lista.

O passo novo entra no `RequestPermissionUseCase`
(`backend/src/application/permission/request-permission.use-case.ts`), depois das regras e antes de
publicar o pedido. Fora da lista `allow`, **nenhuma rota, comando ou porta** deixa uma execução
resolver um pedido de permissão de ferramenta — e um pedido já publicado nunca é respondido por ela
([D-23](decisions.md#f5--ações-e-controles), S-138). O humano mudando o modo pela tela continua
podendo (S-139).

### B-28 — `notify`, `decision.request`, `wait` e `workflow.run` 🔲

- `notify` (`message`, `severity`, `channels`): pela porta de notificação, com a chave
  `workflow.notify` e o texto do usuário com limite de tamanho (S-140).
- `decision.request` (`title`, `context`, `questions[]`, `recommendation?`, `blocks`, `deadline?`,
  `onDeadline`): pela porta `DecisionDesk`, que chama a `OpenDecision` do 31
  ([D-27](decisions.md#f5--ações-e-controles)) e grava o vínculo em `workflow_run_decisions`; a
  execução fica `waiting` e acorda pelo fato `decision.answered` (S-141), uma vez só (S-142). As
  decisões de origem `error`, `limit` e `restart` (as remediações vistas na caixa) entram pela mesma
  porta.
- `wait` (`for` ou `until` + `timeout`) (S-143).
- `workflow.run` (`workflow`, `inputs`): admite o filho com a profundidade + 1 pela admissão da
  [B-18](F3-triggers.md#b-18--a-admissão-), espera o fim e devolve as saídas (S-144); inativo ou
  acima do `maxDepth` falha o passo (S-145).

### B-29 — Os controles 🔲

`POST /workflow-runs/:id/{pause,resume,stop,abort,continue}`, `POST /workflow-runs/:id/guidance
{ text, target: 'current' }` (o `nextItem` é do 34), `PATCH /workflow-runs/:id/limits` — cada um
idempotente, `202`, com a transição gravada e uma entrada no registro (quem, de onde, quando):

| Controle | Ponto seguro (§11.2 da proposta) |
|---|---|
| pausar · retomar | fim do turno corrente (S-146) |
| parar · continuar | fim do turno; continuar retoma do passo onde parou (S-147) |
| abortar | imediato: interrompe a sessão; o passo fica `cancelled` (S-148) |
| orientar (`current`) | entra na fila da sessão corrente (S-149) |
| limites | dentro do teto da instalação (S-152) |

Controle inválido para o estado é `409 WORKFLOW_RUN_STATE_CONFLICT`; o mesmo controle repetido no
mesmo estado é `202` sem efeito (S-151). Dois controles concorrentes terminam num estado coerente
(S-150). O interruptor global pausa todas as execuções do dono (S-153).

### B-30 — A assinatura `workflow.watch` 🔲

Handler em `adapter/inbound/ws/workflow/`, no molde do `audit-follow.gateway-handler.ts` (assinatura
sem replay, `seq` próprio, liberação na desconexão — `subscription.release.ts`):

- `workflow.watch { runId? }`: com `runId`, uma execução; sem, todas do usuário (S-154, S-155);
  de outra pessoa, `FORBIDDEN` (S-156);
- eventos `workflow.runUpdated`, `workflow.stepUpdated`, `workflow.errorRaised`,
  `workflow.remediationApplied`, `workflow.definitionChanged`, cada um com o trecho do registro na
  forma do `run@1`, para o cliente aplicar sem reler (S-154);
- sem replay: o cliente reconecta e relê pelo REST (S-157); `unwatch` idempotente (S-158).

Testes: unit para o dialeto, as políticas e a tabela de controles; integration com o fake SDK
(saída estruturada), o motor de teste, o `permission` real e o 31 real; integration do handler WS
(S-123…S-158).

---

## Cenários cobertos

S-123…S-158, S-239, S-240, S-242…S-244.

---

## Critério de conclusão

```bash
pnpm verify
```

# F5 — Espera longa

Plano: [34 — Trabalho encadeado](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F4](F4-preflight-autonomy-git.md), e das decisões da
[F0](decisions.md#f0--spike-do-estacionamento) — **D-01** e **D-02** — e da
[F5](decisions.md#f5--espera-longa) — **D-24** —, que o spike fechou em 2026-12-10: estacionar
funciona com `resume` ([discovery 01 §16](../../discovery/01-descoberta-claude-agent-sdk.md#16--estacionar-e-retomar-com-uma-chamada-pendente-2026-12-10)).
D-25…D-27 já estão ✅.
**Entrega:** uma decisão de uma sessão de workflow espera sem prazo; a sessão fica viva por
`holdFor` e, depois, é estacionada — fechada, com a conversa guardada e a vaga liberada — e reaberta
quando a resposta chega; enquanto um lote espera, os lotes que não dependem dele seguem.

**Por quê:** o `canUseTool` segura o loop do agente, e segurar por horas um subprocesso, um socket
e uma vaga de sessão não é razoável. Negar no prazo, como a permissão faz hoje, é certo para quem
está na frente da tela e errado para um trabalho de horas com o dono fora de casa
([proposta §10.5](../../discovery/02-workflow-de-sessoes.md)).

**Motor sem `resume`** (o spike aprovou o estacionamento para o Claude), a B-24 usa o recuo da
[D-24](decisions.md#f5--espera-longa): depois do `holdFor` a sessão é encerrada e a vaga liberada;
a resposta faz o lote rodar de novo numa sessão nova, a partir da nota de passagem do lote anterior
e com a resposta no prompt.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-23 — Prazos das sessões de workflow 🔲

- os pedidos de uma sessão aberta por workflow (pergunta, plano e, em `rules-then-human`, permissão
  de ferramenta fora das regras) **não vencem** em `RC_QUESTION_TIMEOUT_MS` nem em
  `RC_PERMISSION_TIMEOUT_MS`: viram decisões (o 31 já os projeta na caixa) com o `holdFor` como
  único prazo, e sem `deadline` por padrão ([D-25](decisions.md#f5--espera-longa));
- o ponto de encaixe é o cálculo de prazo do pedido
  ([`permission-deadlines.ts`](../../../backend/src/application/permission/permission-deadlines.ts)):
  a origem da sessão (`workflow`, que o 32 grava) escolhe a política; sessão humana continua igual
  (S-141). O núcleo decide pela origem, nunca pelo nome da ferramenta;
- `rules-then-human`: o que as regras autorizam roda; o resto vira decisão com a espera desta fase
  — o 32 entrega o valor `permissions` no `session.start`; esta task completa o comportamento dele
  ([proposta §12](../../discovery/02-workflow-de-sessoes.md));
- `RC_WORKFLOW_HOLD_FOR_MS` (padrão 600000), sobrescrito por `holdFor` no passo até 6 × o valor da
  instalação ([D-27](decisions.md#f5--espera-longa)): validado em
  `infrastructure/config/environment.ts`, comentado no `.env.example` e no catálogo gerado
  ([13-environment-variables](../../architecture/shared/13-environment-variables.md), `pnpm env:docs`);
- `deadline` + `onDeadline: recommended | stop`, quando o workflow pede, pelo prazo opcional do 31.

### B-24 — Estacionar e reabrir 🔲

Com o desenho da [D-01](decisions.md#f0--spike-do-estacionamento):

- resposta antes do `holdFor`: chega pelo `canUseTool`, como hoje (S-144);
- `holdFor` vence: o motor interrompe e fecha a sessão pela porta de motor
  (`AgentSessionHandle.interrupt`/`close`), grava a conversa (`ConversationRef`), a interação
  pendente e o lote em `workflow_waits` (do 32), marca o lote `blocked` e libera a vaga;
- a resposta chega pela caixa: o motor reabre a conversa com `resume`
  ([`start-session.use-case.ts`](../../../backend/src/application/session/start-session.use-case.ts)
  já retoma) e o prompt da D-01 — pergunta, plano aprovado, plano rejeitado com motivo, permissão
  aprovada; para a permissão, uma regra `session` na sessão reaberta, concedida em nome de quem
  respondeu e com a origem gravada (a espera), que deixa a chamada repetida passar — e as iguais
  seguintes no mesmo lote — até morrer com a sessão ([D-01](decisions.md#f0--spike-do-estacionamento));
- a corrida entre a resposta e o vencimento do `holdFor` termina com uma resposta entregue, nunca
  zero nem duas (S-146); a mesma resposta entregue duas vezes reabre uma vez (S-152);
- a espera sobrevive ao reinício do backend: está no banco (S-150);
- motor sem `resume` (ou sem a capacidade da [D-02](decisions.md#f0--spike-do-estacionamento)): não
  estaciona: depois do `holdFor` encerra a sessão e libera a vaga, e a resposta faz o lote rodar de
  novo numa sessão nova, com a nota de passagem do lote anterior e a resposta no prompt (S-151,
  [D-24](decisions.md#f5--espera-longa));
- o adapter do motor guarda o que é do motor; o núcleo guarda só a referência opaca
  ([shared/12-engines](../../architecture/shared/12-engines.md)).

Testes: integration com as fixtures `park-*.json` da F0; unit da corrida com relógio falso.

### B-25 — Lotes independentes 🔲

- `dependsOn` nos itens (lista do YAML, dos `inputs` ou do planejador) e
  `domain/workflow/services/item-dependencies.ts`: **sem declaração, o lote seguinte depende do
  anterior** ([D-26](decisions.md#f5--espera-longa)); referência a lote inexistente ou ciclo é
  recusado na validação;
- `blocks: item` → o motor começa o próximo lote que não depende do bloqueado, e volta ao bloqueado
  quando a resposta chega, **depois** do lote em curso — sequencial, nunca dois ao mesmo tempo;
  `blocks: run` → a execução fica `waiting`;
- `needsDecision` em `balanced` não para a execução quando o próximo lote não depende (S-157);
- todos os lotes restantes dependentes do bloqueado: `waiting`, sem girar (S-158);
- "pular lote" (B-16, B-17) passa a listar os dependentes que também são pulados.

### B-26 — Conversa que não reabre, e o diagnóstico 🔲

- conversa estacionada que não existe mais no store do motor (apagada, outra máquina): o lote falha
  com `sessionFailed`, com as remediações `retry` (lote do zero) e `stop` (S-159);
- parar uma execução com conversa estacionada descarta a espera e libera a pasta (S-161);
- o diagnóstico da instalação do [plano 18](../18-logs-and-diagnostics/README.md) ganha as
  conversas estacionadas (execução, lote, desde quando, o que esperam), como a
  [proposta §19](../../discovery/02-workflow-de-sessoes.md) pede.

---

## Cenários cobertos

S-139…S-161.

---

## Critério de conclusão

```bash
pnpm verify
```

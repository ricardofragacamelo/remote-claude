# F3 — Erros e remediação

Plano: [34 — Trabalho encadeado](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F2](F2-verify.md), e das decisões da [F3](decisions.md#f3--erros-e-remediação):
D-14…D-17 (todas ✅).
**Entrega:** a verificação que falha é corrigida até `maxVisits` vezes por sessões novas; falta de
progresso escala antes; o erro escalado chega com diagnóstico e com as remediações de trabalho
como opções numa decisão; o humano controla cada lote e orienta a sessão corrente ou o próximo
lote.

**Por quê:** "falhou" sem "por quê" e sem "o que fazer" é o que mantém o humano na frente da tela.
O diagnóstico transforma a falha numa causa provável e numa orientação pré-preenchida, e as
remediações são os verbos que a tela oferece como botões
([proposta §11.3](../../discovery/02-workflow-de-sessoes.md)).

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-14 — Correção e falta de progresso 🔲

- o laço implementar → verificar → corrigir → verificar com `goto` para trás, `maxVisits` (padrão 3,
  teto 10) e `onExhausted`, sobre o que o 32 já conta por passo; a sessão de correção é **nova**,
  recebe o `summary` da falha, a nota do lote e, quando houver, `remediation.guidance`;
- `domain/workflow/services/no-progress.ts`, função pura
  ([D-15](decisions.md#f3--erros-e-remediação)): duas falhas seguidas com o mesmo resumo,
  normalizado, escalam com `noProgress` antes da terceira; no `repeat`, `remaining` que não encolhe
  em duas iterações seguidas também;
- os `kind` de trabalho no catálogo de erros da execução, com a forma do §11.3 e as remediações
  oferecidas por padrão: `verificationFailed`, `noProgress`, `invalidOutput` (da B-04, agora com
  `retry` e `retryWithGuidance`) e `permissionDenied` (ferramenta negada por regra, por
  `rules-only` ou pelo humano, e a sessão que não seguiu; S-74);
- as visitas sobrevivem ao reinício (S-75).

### B-15 — `diagnose` 🔲

- a ação `diagnose` (`error`, padrão o último): uma sessão curta em modo `readOnly` — o gate
  recusa escrita, não o prompt (S-77) —, com o erro, o trecho do log, a nota do lote e o diff do
  lote (da `GitPort` da F4; antes dela, o diff que a sessão tiver), pedindo saída estruturada:
  `probableCause`, `evidence`, `confidence` (`high`·`medium`·`low`), `suggestedRemediation`,
  `guidance`;
- **não corrige nada**: o diagnóstico entra no erro (`error.diagnosis`), e quem corrige é a
  remediação;
- `suggestedRemediation` fora das que o erro oferece é descartada (S-80); diagnóstico que falha
  deixa o erro sem `diagnosis`, e as remediações continuam (S-78);
- automático em todo erro escalado nos modelos do produto, explícito nos workflows do usuário
  ([D-14](decisions.md#f3--erros-e-remediação)); exige `structuredOutput` (S-81).

### B-16 — As remediações de trabalho 🔲

Sobre o caso de uso de remediação do 32 (`POST /workflow-runs/:id/remediations`, `409` quando o
erro já foi remediado), as remediações que só fazem sentido com lotes:

| Remediação | O que faz |
|---|---|
| `retryWithGuidance` | nova sessão de correção com o texto do humano (pré-preenchido pelo diagnóstico); texto vazio é `400` |
| `skipItem` | marca o lote `skipped` e diz quais dependentes também serão pulados (as dependências chegam na F5; até lá, nenhum) |
| `resumeFrom` | retoma de um passo e lote escolhidos; os `done` anteriores não rodam de novo; passo inexistente na versão que roda é `WORKFLOW_STEP_NOT_FOUND` |
| `grantRuleAndRetry` | abre a concessão de regra preenchida com o que foi negado, pelo mesmo rascunho que o card de permissão usa ([`draft-permission-rule.ts`](../../../backend/src/application/permission/draft-permission-rule.ts)); concedida, tenta de novo |
| `takeOver` · `handback` | pausa a execução e entrega a sessão do lote ao humano; devolver roda a verificação e segue se passar ([D-17](decisions.md#f3--erros-e-remediação)) |
| `editAndResume` | exportar, editar fora, importar como versão nova do mesmo workflow, ativar e retomar do passo escolhido ([D-16](decisions.md#f3--erros-e-remediação)); o registro guarda as duas versões e o ponto da troca |

Remediação que o erro não oferece é `WORKFLOW_REMEDIATION_STALE` (409), o código que o
[32](../32-workflow-engine/README.md) já usa para erro remediado ou remediação fora da lista. Cada uma aplicada vira uma entrada em
`remediations` com o `outcome`, e a execução volta a `running` no mesmo registro.

### B-17 — Controles por lote e orientação 🔲

- `POST /workflow-runs/:id/items/:index/{skip,retry,takeover,handback}` e
  `POST /workflow-runs/:id/guidance` `{ text, target: current | nextItem }` — o contrato no
  [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) (seção REST do
  workflow, aberta pelo 32);
- "pular" com o lote rodando pede abortar antes (`409 WORKFLOW_ITEM_STATE_CONFLICT`); "repetir"
  só com a execução pausada ou parada; índice inexistente é `404 WORKFLOW_ITEM_NOT_FOUND` — os dois
  códigos novos no catálogo;
- orientar `current` entra como prompt na sessão do lote (na fila, se ela estiver no meio de um
  turno, como o `prompt` que já existe); `nextItem` fica guardado e entra uma vez no prompt do
  próximo lote;
- cada controle é idempotente, com `ack` e evento de resultado, e vira entrada no registro e na
  trilha (quem, de onde, quando).

### B-18 — Erro escalado vira decisão 🔲

- `onItemFailure: escalate` e `onExhausted` abrem uma decisão pelo `OpenDecision` do 31 com
  `source: error`: título do erro, contexto curto, as remediações oferecidas como opções (com a
  consequência — "+1 sessão; ~US$ 1,50" quando o motor informa custo), a recomendação e o texto
  pré-preenchido do diagnóstico, e as evidências (`verification` → o log, `diff` → o diff do lote,
  `session`);
- responder a decisão aplica a remediação pela B-16; aplicar pelo painel fecha a decisão como
  `superseded` (S-102);
- `itemFailed` em `notifyOn` gera a chave `workflow.itemFailed`, push de prioridade alta, com
  workflow e lote — nunca o texto do erro (D-03 da proposta).

---

## Cenários cobertos

S-68…S-104.

---

## Critério de conclusão

```bash
pnpm verify
```

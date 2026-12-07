# F2 — Resposta fixa

Plano: [35 — Respostas automáticas](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F1](F1-answer-port.md), e das decisões da [F2](decisions.md#f2--resposta-fixa):
D-09…D-14 (todas ✅).
**Entrega:** `question.answer` e `plan.decide` existem no `workflow@1`, valem só sob o gatilho
certo, e um workflow ativado responde uma pergunta com uma resposta escrita no YAML (UC-07) ou
aprova e recusa um plano com uma decisão fixa — sem ninguém, e devolvendo ao humano quando a
resposta não serve.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-09 — As ações no formato e na validação 🔲

No schema de `workflow@1` do [32](../32-workflow-engine/README.md), que já conhece as duas ações
([32 · D-07](../32-workflow-engine/decisions.md#f1--o-formato-do-workflow)) — aqui elas ganham o
executor e saem de `actionUnavailable`; se a forma de um campo mudar ao implementar, a emenda é
aditiva ([D-09](decisions.md#f2--resposta-fixa)):

- `question.answer`: exatamente um de `answers` (mapa `header` ou `q1…q4` → rótulo, lista de
  rótulos, ou `{ other }` — [D-10](decisions.md#f2--resposta-fixa), [D-13](decisions.md#f2--resposta-fixa)),
  `from` (o caminho de uma saída de passo anterior com a mesma forma) ou `responder` (F3); mais
  `respondWithin` (padrão 3 min, teto 10 min — [D-04](decisions.md#f1--a-porta-de-resposta));
- `plan.decide`: exatamente um de `decision` (`approve`·`reject`) + `reason` (obrigatório no
  `reject`), `from` ou `responder`; mais `thenMode` (`ask`·`acceptEdits`, padrão `ask` —
  [D-14](decisions.md#f2--resposta-fixa)) e `respondWithin`.

Regras novas na validação semântica do 32 (`400` com `details[]` no salvar e na importação):

- `question.answer` só num workflow com `trigger.on: session.questionAsked`; `plan.decide` só com
  `session.planProposed` — em qualquer outro, erro;
- no máximo **uma** ação de resposta por caminho do fluxo: duas respostas ao mesmo pedido é erro
  de desenho;
- o motor do gatilho sem a capacidade `questions` (ou `planApproval`) é aviso — o workflow nunca
  dispara; `responder` num motor sem `structuredOutput` é **erro**
  ([D-20](decisions.md#f3--sessão-respondedora));
- `thenMode: allowAll` é erro, com a explicação (proposta D-01);
- a resposta fixa é checada contra a forma (rótulo vazio, mais de quatro perguntas, `other`
  acima do `maxLength` de `QUESTION_LIMITS`); se casa com as opções reais só se sabe na hora, e é
  um erro **do passo** (B-11), não da validação.

### B-10 — A reivindicação: o adapter do workflow 🔲

`backend/src/adapter/outbound/workflow/workflow-question-responder.ts` implementa a
`QuestionResponder` da F1 (o lugar exato segue a estrutura do 32):

- lê o índice de workflows **ativos** do 32 pelos gatilhos `session.questionAsked` e
  `session.planProposed`, e casa o `where` com o pedido (pasta, origem da sessão, `header` das
  perguntas, texto do plano), na versão ativa;
- considera só os workflows do **dono** da sessão ([D-08](decisions.md#f1--a-porta-de-resposta)) e
  respeita o `session.origin` do `where` — padrão `any`
  ([32 · D-16](../32-workflow-engine/decisions.md#f3--gatilhos)) —, sem reivindicar acima do
  `maxDepth` da cadeia (o laço, proposta §15.3);
- filtra os que **têm** ação de resposta alcançável a partir do gatilho; os que só notificam seguem
  pelo barramento ([D-12](decisions.md#f2--resposta-fixa));
- **um** casou → cria a execução em `queued` com a chave de idempotência `(workflowId, requestId)`
  do 32, na mesma transação, e devolve o `WorkflowAnswerer`; **dois ou mais** → `conflict`, sem
  criar nada, e marca os workflows em conflito para a tela ([D-11](decisions.md#f2--resposta-fixa));
  **nenhum** → `null`;
- limites do 32 valem (`maxRunsPerHour`, `concurrency`, interruptor global): um workflow que não
  pode rodar agora **não reivindica** — a pergunta vai ao humano como se ele não existisse, e o
  motivo fica no log.

### B-11 — Executar `question.answer` com resposta fixa 🔲

No executor do 32, a ação `question.answer`:

- monta os `QuestionAnswer[]` a partir do mapa, achando a pergunta pelo `header` (ou `q1…q4`) e o
  rótulo pelo texto **exibido**; `header` inexistente ou repetido, rótulo que não é opção, mais de
  uma escolha numa pergunta de escolha única → falha do passo com o erro `invalidAnswer` (forma do
  §11.3 da proposta) e **devolução** ao humano pela F1, nunca uma resposta parcial;
- chama o `AnswerAsWorkflowUseCase` (F1); o humano que respondeu antes faz o passo terminar
  `skipped` com o motivo "respondida por você antes", e a execução segue o `next`;
- `from: steps.<id>.output.<campo>`: a mesma montagem a partir de uma saída anterior, com o mesmo
  erro se a forma não servir;
- a saída do passo (`answers`, `answeredBy`) entra no registro da execução do 32, e a execução
  termina como qualquer outra.

### B-12 — Executar `plan.decide` com decisão fixa 🔲

- `approve` → `allow`, e o `thenMode` aplicado; `reject` → `deny` com o `reason` do YAML
  (interpolado pelos templates do 32, delimitado quando vier de outra sessão);
- a saída (`decision`, `reason`) entra no registro; os mesmos casos de "humano antes" e de erro da
  B-11.

Testes: unit da validação nova e da montagem de respostas (todas as formas e erros), integration
do adapter com o banco e o índice de ativos, integration do executor com o fake SDK — a
`question-turn.json` e a `plan-turn.json` de
`backend/test/fakes/agent-sdk/fixtures/` já existentes servem de entrada.

---

## Cenários cobertos

S-42…S-67.

---

## Critério de conclusão

```bash
pnpm verify
```

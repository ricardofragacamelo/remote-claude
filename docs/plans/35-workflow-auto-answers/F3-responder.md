# F3 — Sessão respondedora

Plano: [35 — Respostas automáticas](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F2](F2-fixed-answer.md), e das decisões da [F3](decisions.md#f3--sessão-respondedora):
D-15…D-20 (✅).
**Entrega:** uma pergunta ou um plano é levado a uma sessão com um papel (o "arquiteto", o
"revisor"), que devolve uma escolha estruturada. A escolha válida e confiante responde; o resto
volta ao humano **com a recomendação** do respondedor (UC-08, UC-10).

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-13 — O respondedor de pergunta ✅

O campo `responder` de `question.answer`: `role` (texto), `workspace`, `session`
(`persistent`·`perQuestion`), `allowUnsure` (padrão `true`), `minConfidence`
([D-18](decisions.md#f3--sessão-respondedora)), `engine` e `model` opcionais. Permissões **fixas
em `readOnly`**, não configuráveis: o respondedor lê, não escreve, não roda.

- **Prompt** ([D-19](decisions.md#f3--sessão-respondedora)): o papel; a pergunta, as opções e as
  descrições **delimitadas e rotuladas como dado** (proposta §15.2); o contexto mínimo (título da
  sessão de origem, pasta, lote quando há). Nunca a conversa de origem.
- **Saída estruturada** (capacidade `structuredOutput` do 32): por pergunta, um enum com os
  rótulos válidos **daquela** pergunta (lista, quando múltipla), mais `unsure`; e `why`
  (`maxLength`) e `confidence` (`low`·`medium`·`high`). O schema é gerado do pedido, por pergunta.
- A sessão abre pela porta de sessão do 32, com `origin: workflow`, a execução e a profundidade
  da cadeia; o custo dela soma na execução.
- A pergunta que o **próprio** respondedor faz é recusada na hora, com motivo, e nunca reivindicada
  ([D-15](decisions.md#f3--sessão-respondedora)).

### B-14 — `persistent` e `perQuestion` ✅

- `persistent` ([D-16](decisions.md#f3--sessão-respondedora)): uma conversa por versão de workflow
  e pasta, guardada na execução do 32 (referência `conversation { engine, id }`); cada pergunta
  retoma a conversa (capacidade `resume`) e a fecha ao terminar — a vaga não fica presa entre
  perguntas. Sem `resume`, cai para `perQuestion` com aviso de validação.
- Fila: o mesmo respondedor responde uma pergunta por vez; a segunda espera, dentro do
  `respondWithin` dela.
- Teto de respondedores vivos na instalação ([D-17](decisions.md#f3--sessão-respondedora)): o
  respondedor ocupa vaga no limite global do `SessionRegistry` **e** conta no teto próprio
  `RC_WORKFLOW_MAX_RESPONDERS` (padrão 2), documentado no `.env.example` e no catálogo
  (`pnpm env:docs`). Sem vaga, a pergunta espera na fila dentro do `respondWithin` dela; vaga
  liberada, responde; vencido o prazo, é devolvida (`reason: 'timeout'`, com `noCapacity` no
  registro).

### B-15 — O que fazer com a resposta do respondedor ✅

- escolha válida (`validateAnswers`) **e** confiança ≥ `minConfidence` → responde pela F1
  (`AnswerAsWorkflowUseCase`), e o passo registra "respondido pelo respondedor: «rótulo»,
  porque «why»" — a nota que o [34](../34-workflow-chained-work/README.md) põe em
  `decisionsTaken` do lote;
- `unsure` → devolve com `reason: 'unsure'` (ou falha o passo, se `allowUnsure: false`);
  confiança abaixo → `lowConfidence`, com a escolha como recomendação; saída que não valida no
  schema → `invalidOutput`; escolha fora das opções (o enum deveria impedir; defesa) →
  `invalidAnswer`; sessão que caiu → `failed`; `respondWithin` vencido → `timeout` (o prazo da F1
  interrompe a sessão);
- em toda devolução com escolha, ela vai como **recomendação** (`answers`, `why`, `confidence`), e a
  caixa do [31](../31-workflow-decisions/README.md) e o card a mostram (F5).

### B-16 — O revisor de plano ✅

O campo `responder` de `plan.decide`, com a mesma forma da B-13. O prompt leva o papel e o plano
(markdown da `PlanInteraction`, delimitado); a saída é `{ decision: approve|reject, reason,
confidence }`.

- `approve` confiante → `allow` com `thenMode`; `reject` → `deny` com o `reason` do revisor, que o
  agente lê para refazer o plano;
- confiança abaixo, saída inválida, tempo → devolve ao humano com a recomendação do revisor;
- o plano aprovado não aprova ferramenta nenhuma: cada chamada que o agente fizer depois passa pelas
  regras e pelo humano (R-02); cenário que prova isso.

Testes: unit da geração do schema por pergunta e do tratamento de cada saída; integration com o
fake SDK devolvendo saída estruturada (válida, `unsure`, inválida, lenta) e com a retomada da
conversa `persistent`.

---

## Cenários cobertos

S-68…S-90 e S-122.

---

## Critério de conclusão

```bash
pnpm verify
```

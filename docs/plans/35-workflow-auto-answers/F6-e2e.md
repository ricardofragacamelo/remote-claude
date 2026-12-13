# F6 — E2E

Plano: [35 — Respostas automáticas](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F5](F5-clients.md), e da decisão da [F6](decisions.md#f6--e2e): **D-25 (🔲)
bloqueia a B-25**.
**Entrega:** os casos da proposta (UC-07, UC-08, UC-10) e os perfis do 34 provados pela porta do
usuário, no web e no app. Ao fim, o portão completo do plano.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-25 — As fixtures do respondedor e do revisor ✅

Em `backend/test/fakes/agent-sdk/fixtures/`: `responder-turn.json` (saída estruturada com um rótulo
válido e confiança alta), uma variante `unsure`, uma de confiança baixa, e `reviewer-turn.json`
(aprova e recusa). A `question-turn.json` e a `plan-turn.json` existentes são as sessões de origem.
Gravadas ([D-25](decisions.md#f6--e2e)): entradas novas em `WORKFLOW_SCENARIOS`
(`scripts/lib/workflow-recordings.mjs`), com o `outputFormat` do respondedor e do revisor. Só a
saída inválida é escrita à mão (`handWritten: true`), como a `invalid-handoff-turn` do 34.

### B-26 — E2E do web ✅

`e2e/specs/workflow-auto-answers.spec.ts` (Playwright, pela UI): importar e ativar um workflow de
resposta fixa (a importação é do 32) e ver a pergunta respondida sem card, com "respondida pelo
workflow" na linha; o respondedor que sabe; o que não sabe, com a recomendação pré-selecionada e o
push na central; o revisor que aprova e o que recusa (o agente recebe o motivo); o humano que
responde antes, com o workflow terminando `skipped`; dois workflows em conflito; e uma permissão de
**ferramenta** que nenhum workflow toca. Inclui a checagem de acessibilidade dos componentes novos
(axe), como os specs do plano 14.

### B-27 — E2E do app ✅

`mobile/integration_test/workflow_auto_answers_test.dart`: o card "sendo respondida", a devolução
com a recomendação e o toque que confirma, a linha respondida pelo workflow, o painel da execução
com os passos de resposta. Depois, o portão completo: `pnpm verify:full` e `pnpm test:e2e:mobile`
(o portão 9 só roda o e2e do web).

---

## Cenários cobertos

S-113…S-121.

---

## Critério de conclusão

```bash
pnpm verify:full
pnpm test:e2e:mobile
```

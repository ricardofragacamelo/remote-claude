# F9 — E2E

Plano: [32 — Workflow: motor e persistência](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F7](F7-web.md) e [F8](F8-mobile.md). Sem decisão em aberto
([F9](decisions.md#f9--e2e)).
**Entrega:** o plano inteiro provado pela porta do usuário, no web e no app, com o fake SDK; o
portão completo verde.

Ler [shared/06-testing-strategy](../../architecture/shared/06-testing-strategy.md) antes de começar.
O `pnpm verify:full` roda só o e2e do web (portão 9); o do app roda à parte, com
`pnpm test:e2e:mobile`, que liga e desliga o emulador sozinho.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-44 — Fixtures e sementes 🔲

- Fixtures de turno com saída estruturada válida e inválida em
  `backend/test/fakes/agent-sdk/fixtures/` (`structured-output-turn.json`,
  `structured-output-invalid-turn.json`), e o fake SDK registrando o `outputFormat` recebido
  (S-220).
- Workflows de exemplo em `e2e/fixtures/` (um de revisão automática como o §6.1 da proposta, um com
  `decision.request`, um com `goto` para trás e `maxVisits`), e helpers de API para criar, importar e
  ativar sem passar pela tela quando o cenário não é sobre isso.

### B-45 — E2E do web 🔲

`e2e/specs/workflow-engine.spec.ts`, com S-221…S-228: importar, pré-visualizar, ativar revisando,
disparar e ver o sucesso; gatilho de turno concluído com o selo da sessão revisora; decisão na caixa
do 31 acordando a execução; pausar, retomar e parar; `invalidOutput` e `retry`; o `412` de duas
abas; exportar e importar de volta sem versão nova; o interruptor global recusando o disparo.

### B-46 — E2E do app 🔲

`mobile/integration_test/workflow_test.dart`, com S-229…S-232: acompanhar uma execução até o fim,
pausar e retomar, disparar pelo formulário, desligar e religar a versão que estava ativa.

### B-47 — O portão completo 🔲

`pnpm verify:full` e `pnpm test:e2e:mobile` com código 0 (S-233). Antes, conferir com `ps` que
nenhuma outra sessão está rodando `verify` na mesma árvore (R-09). Vermelho → corrige e reinicia do
primeiro portão.

---

## Cenários cobertos

S-220…S-233.

---

## Critério de conclusão

```bash
pnpm verify:full
pnpm test:e2e:mobile
```

# F1 — Backend — teste

Plano: [42 — Dados, teste e execução no editor de workflow](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F0.
**Entrega:** o dry-run que começa num passo e simula falhas, o escopo de dados de um passo, os casos
de teste guardados e rodados juntos, e os avisos de boas práticas.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-03 — Começar num passo e simular falhas ✅

`domain/workflow/services/dry-run.ts`:

- `from` começa o caminho no passo, e as saídas anteriores vêm dos exemplos (D-02);
- `failures` faz o passo falhar e segue o caminho de erro (`onError`, remediações, `onExhausted`),
  com `simulated: true`;
- dentro de um lote, a falha simulada vale para todos os itens.

Um `from` de passo inexistente é recusado com `WORKFLOW_DRY_RUN_UNKNOWN_STEP` (422), e um `failures`
com nome inexistente também. O teto de 2 000 passos continua valendo.

### B-04 — O escopo de dados ✅

- `domain/workflow/services/data-scope.ts` calcula, sobre o grafo, o que cada passo lê (D-03): os
  dominadores do passo dão as saídas que sempre existem, e os outros antecessores, as que talvez
  existam.
- `POST /workflows/scope` com o texto em edição, autenticado. Um texto inválido calcula sobre o
  esboço do plano 39.
- Log `debug` do passo e da contagem, sem o texto.

### B-05 — Os casos de teste ✅

- A migration de `workflow_test_cases` (D-04) — a `0060`, junto da coluna do agente e do índice das estatísticas.
- Os casos no arquivo do workflow, como um bloco `testCases:` ([D-18](decisions.md#f1--backend--teste)).
- O repositório.
- O CRUD em `/workflows/:id/test-cases`, só do dono:
  - nome repetido dá 409 (`WORKFLOW_TEST_CASE_NAME_TAKEN`);
  - o 51º dá 409 (`WORKFLOW_TEST_CASES_LIMIT`).
- `POST /workflows/:id/test-cases/run` roda todos sobre o texto do corpo e devolve, por caso, o
  resultado com o caminho e a divergência.
- A exportação do workflow leva os casos, e a importação os recria. Um caso com nome que colide
  ganha sufixo.

### B-06 — As boas práticas ✅

`application/workflow/` ganha `practice-warnings.ts`, com as regras de D-05 e D-17 (o passo inalcançável é o erro de sempre, com a correção de apagar — [D-20](decisions.md#f1--backend--teste); o laço sem teto é o `repeat` sem `maxIterations` — [D-21](decisions.md#f1--backend--teste)), chamado pelo
`WorkflowValidator` depois do semântico. Cada aviso tem o caminho e a correção quando há. Os
avisos não mudam `valid`. Um teste por regra cobre o caso positivo, o negativo e o de fronteira (o
laço com `maxVisits` e o fechamento em todos os caminhos menos um).

---

## Cenários cobertos

S-09…S-44.

## Critério de conclusão

```bash
pnpm verify
```

# F2 — Backend — execução e versões

Plano: [42 — Dados, teste e execução no editor de workflow](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F1.
**Entrega:** as estatísticas por passo e o histórico de ativações, com voltar à versão anterior.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-07 — As estatísticas por passo 🔲

- `GET /workflows/:id/step-stats` (D-06), só do dono, com `runs` de 1 a 50 (fora disso, 400).
- A agregação é uma consulta só, sobre as últimas N execuções terminadas e não importadas.
- O índice em `workflow_run_steps (workflow_id, step_name)` vai pela migration versionada.
- Um workflow sem execução devolve a lista vazia, com 200.
- O teste de integração mede a consulta com 50 execuções de 30 passos.

### B-08 — O histórico de ativações 🔲

- A migration de `workflow_activations` (D-08), com a carga da ativação atual de cada workflow.
- `WorkflowDefinitions.activate` e a desativação escrevem a linha na mesma transação.
- `GET /workflows/:id/activations` lista o histórico, do mais novo para o mais velho, e diz qual é a
  anterior.
- Voltar não tem rota própria: é a ativação de sempre com a versão anterior (R-03). Se não houver
  anterior, a lista diz `previous: null`.

---

## Cenários cobertos

S-45…S-60.

## Critério de conclusão

```bash
pnpm verify
```

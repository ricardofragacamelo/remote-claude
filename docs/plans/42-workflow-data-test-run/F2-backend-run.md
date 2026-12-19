# F2 — Backend — execução e versões

Plano: [42 — Dados, teste e execução no editor de workflow](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F1.
**Entrega:** as estatísticas por passo e o histórico de ativações, com voltar à versão anterior.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-07 — As estatísticas por passo ✅

- `GET /workflows/:id/step-stats` (D-06), só do dono, com `runs` de 1 a 50 (fora disso, 400).
- A agregação é uma consulta só, sobre as últimas N execuções terminadas e não importadas.
- O índice das estatísticas vai pela migration versionada — em `workflow_runs (workflow_id, finished_at DESC)`, porque `workflow_run_steps` não tem o workflow ([D-22](decisions.md#f2--backend--execução-e-versões)).
- A rota aceita `version` (`all` · `active`) e `trigger` (o `on` do gatilho, ou manual), com `all` como padrão ([D-17](decisions.md#f0--normas-e-contrato)).
- A mesma migration dá à linha do passo o **agente efetivo** com que a sessão abriu — motor, modelo e
  esforço resolvidos (o escrito, o herdado do topo pelo `sessionAgent`, ou o padrão configurado),
  gravado na abertura —, e a resposta traz, por passo, os números de todas e a divisão por agente;
  as execuções anteriores à coluna entram como agente desconhecido ([ADR-034](../../architecture/shared/00-decisions.md#adr-034--agente-modelo-e-esforço-andam-juntos-e-o-padrão-é-o-configurado-do-agente), [D-16](decisions.md#f0--normas-e-contrato)).
- Um workflow sem execução devolve a lista vazia, com 200.
- O teste de integração mede a consulta com 50 execuções de 30 passos.

### B-08 — O histórico de ativações ✅

- A `workflow_activations` já existe (migration `0041`) e já é escrita a cada ativação e desativação ([D-17](decisions.md#f0--normas-e-contrato)): sem migration, só conferir que a escrita fica na mesma transação.
- `GET /workflows/:id/activations` lista o histórico, do mais novo para o mais velho, e diz qual é a
  anterior.
- Voltar não tem rota própria: é a ativação de sempre com a versão anterior (R-03). Se não houver
  anterior, a lista diz `previous: null`.

---

## Cenários cobertos

S-45…S-60, S-135.

## Critério de conclusão

```bash
pnpm verify
```

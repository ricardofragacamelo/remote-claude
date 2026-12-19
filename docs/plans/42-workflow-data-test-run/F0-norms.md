# F0 — Normas e contrato

Plano: [42 — Dados, teste e execução no editor de workflow](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** o [plano 41](../41-workflow-assistant-modes/README.md) concluído.
**Entrega:** as normas e o contrato de tudo o que este plano acrescenta ao backend.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-01 — As normas 🔲

- [web/03 · Editor de workflow e fluxo](../../architecture/web/03-ui-system.md#editor-de-workflow-e-fluxo)
  ganha:
  - os dados disponíveis e o completar;
  - o teste a partir de um passo e as falhas simuladas;
  - os casos de teste e o rascunho;
  - o modo Execução do editor;
  - as camadas "onde mais falha" e "estimativa";
  - o painel Permissões;
  - a comparação de versões;
  - a linha do tempo.
- [backend/05](../../architecture/backend/05-persistence.md) registra a tabela nova (`workflow_test_cases`); a `workflow_activations` já existe ([D-17](decisions.md#f0--normas-e-contrato)).
- O documento das rotas do workflow registra as rotas novas, com os códigos de erro em
  [04-errors-and-http](../../architecture/shared/04-errors-and-http.md).

### B-02 — O contrato 🔲

- O dry-run aceita `from` e `failures`, e o passo do resultado traz `simulated` (D-01).
- `workflow-scope`: a resposta do escopo (D-03).
- `workflow-test-case` e `workflow-test-case-result` (D-04).
- `workflow-step-stats` (D-06), com a divisão por agente efetivo (motor, modelo, esforço) de cada passo ([D-16](decisions.md#f0--normas-e-contrato)).
- `workflow-activation` (D-08).
- O escopo com o grupo Disparo, os filtros `version` e `trigger` das estatísticas, as chaves dos quatro avisos do email, do webhook e do agendamento, e `testCases` no formato de exportação ([D-17](decisions.md#f0--normas-e-contrato)).
- As chaves dos quatro avisos novos (D-05), no catálogo de mensagens dos dois idiomas.
- `pnpm contracts:generate`, com os testes da raiz atualizados.

---

## Cenários cobertos

S-01…S-08.

## Critério de conclusão

```bash
pnpm verify
```

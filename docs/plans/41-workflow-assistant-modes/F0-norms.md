# F0 — Normas e contrato

Plano: [41 — O assistente de workflow, além do ao vivo](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** o [plano 40](../40-workflow-canvas-editing/README.md) concluído.
**Entrega:** as normas das intenções e o contrato delas: a conversa com propósito, o turno com
intenção, foco e anexos, e os achados da revisão.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-01 — As normas ✅

- A ADR-032 (o assistente de construção) é emendada com:
  - os propósitos e as intenções (D-01);
  - os anexos e a política deles (D-03), dizendo que um segredo não é recusado pelo nome (D-14);
  - a conversa a partir de uma execução (D-05).
- [web/03](../../architecture/web/03-ui-system.md#editor-de-workflow-e-fluxo) ganha a prévia da
  proposta no desenho, os pedidos prontos e o ponto de entrada de cada situação.
- [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) e as rotas do
  assistente documentam os campos novos.

### B-02 — O contrato ✅

- `workflow-builder-conversation`: `purpose` e `runId`, ambos opcionais, para aceitar um servidor
  antigo.
- `workflow-builder-turn`: `intent`, `focus`, `attachments` e `findings`.
- `workflow-builder-finding`: definição nova (D-02).
- O DTO do turno aceita `intent`, `focus` e `attachments`, até 5 itens de até 512 caracteres. O de
  abrir aceita `purpose`, `runId` e `workflowId` nulo.
- `pnpm contracts:generate`, com os testes da raiz atualizados.
- O app só recebe os tipos gerados. A paridade de interface no app é só o "Abrir no web" da F3.

---

## Cenários cobertos

S-01…S-09.

## Critério de conclusão

```bash
pnpm verify
```

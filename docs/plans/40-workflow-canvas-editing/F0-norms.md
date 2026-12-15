# F0 — Normas, formato e contrato

Plano: [40 — Edição no desenho do workflow](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** o [plano 39](../39-workflow-editor-redesign/README.md) concluído.
**Entrega:** as normas dos gestos e dos modos; as chaves `$direction` e `$notes` no `layout`; o
grafo com a direção e as notas; o catálogo de padrões no contrato; o contexto de atalhos do editor.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-01 — As normas ✅

[web/03 · Editor de workflow e fluxo](../../architecture/web/03-ui-system.md#editor-de-workflow-e-fluxo)
ganha:

- os gestos do canvas: o "+" na ligação, o menu do nó, a seleção múltipla e o laço, copiar e colar,
  a busca e as notas;
- o modo Configuração e o modo foco;
- o zoom semântico, com os dois limiares;
- o histórico de edições;
- a tabela de atalhos do contexto `workflowEditor`.

A [ADR-029](../../architecture/shared/00-decisions.md) (o texto como fonte) é emendada com as chaves
reservadas do `layout` (D-01), dizendo que o motor as ignora como ignora as posições.

### B-02 — O formato e o contrato ✅

- `formats/workflow.schema.json`: o `layout` passa a declarar `$direction` (`down` | `right`) e
  `$notes` (até 50 itens `{ id, x, y, text ≤ 2 000 }`), e mantém as posições livres para os nomes de
  passo. Um texto antigo sem as chaves continua válido.
- `definitions/workflow-graph.schema.json`: `direction` (opcional) e `notes` (opcional).
- `definitions/workflow-pattern.schema.json`: um padrão do catálogo (D-02).
- `pnpm contracts:generate` gera o código das três pontas, e os testes da raiz ganham os guards novos
  (`contracts-guards.spec.mjs`).
- [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) e o documento das
  rotas HTTP do workflow ganham `GET /workflow-patterns`.

### B-03 — O contexto de atalhos do editor ✅

`KEY_CONTEXTS` (`web/src/features/commands/`) ganha `workflowEditor` (D-03). O canvas e a paleta o
ativam com `useKeyContext`. A tabela de atalhos do web ([web/03](../../architecture/web/03-ui-system.md))
lista os atalhos dele, e o teste do registro recusa um atalho repetido no mesmo contexto.

---

## Cenários cobertos

S-01…S-10.

## Critério de conclusão

```bash
pnpm verify
```

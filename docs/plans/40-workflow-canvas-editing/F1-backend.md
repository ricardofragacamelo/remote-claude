# F1 — Backend

Plano: [40 — Edição no desenho do workflow](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F0.
**Entrega:** o layout na direção pedida, as notas no grafo e o catálogo de padrões validado.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-04 — A direção e as notas no desenho ✅

- `adapter/outbound/workflow/dagre-graph-layout.ts`: o `rankdir` vem da direção (D-05), e os
  espaçamentos se ajustam ao eixo.
- `application/workflow/workflow-graphs.ts`: `fixedPositions` lê só os nomes de passo e ignora toda
  chave com `$`. O grafo leva `direction` e `notes` (D-06), no caminho válido e no esboço do plano 39.
- `workflow.payload.ts` mapeia os dois campos.
- Log `debug` da direção e da contagem de notas, sem o texto das notas.

### B-05 — O catálogo de padrões ✅

- `application/workflow/workflow-patterns.ts`: os quatro padrões de D-02, cada um com o fragmento
  YAML e as chaves de i18n.
- `GET /workflow-patterns` no controller do catálogo, autenticado como o de ações.
- Um teste insere cada padrão num workflow mínimo, renomeia os passos como o web faz e passa pelo
  validador inteiro (esquema e semântica): nenhum erro.
- Um teste de unidade garante que cada fragmento só referencia nomes dele mesmo.

### B-06 — A validação do `layout` ✅

No `WorkflowValidator`:

- nota com `id` repetido é **aviso**, com o caminho (`layout.$notes[3]`) e sem correção automática
  ([D-18](decisions.md#f1--backend));
- `$direction` fora do enum, posição que não é número e texto acima do teto são erros de esquema, e o
  esboço do plano 39 continua desenhando o texto.

As mensagens novas têm chave de i18n nos dois idiomas.

---

## Cenários cobertos

S-11…S-24.

## Critério de conclusão

```bash
pnpm verify
```

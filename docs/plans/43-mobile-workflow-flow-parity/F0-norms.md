# F0 — Normas e tema

Plano: [43 — O desenho do workflow no app, em paridade com o editor](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** o [plano 42](../42-workflow-data-test-run/README.md) concluído.
**Entrega:** o mapa de paridade do desenho e as cores de categoria no tema do app.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-01 — O mapa de paridade 🔲

- A seção do desenho em [mobile/04](../../architecture/mobile/04-ui.md) (D-02), com a tabela de
  paridade.
- O `render-parity.json` ganha as chaves do desenho: as categorias, os limiares do zoom e as faixas
  de "onde mais falha".
- O teste de paridade confere que o web e o app leem os mesmos valores.

### B-02 — As cores de categoria 🔲

- `FlowColors` (D-01) como `ThemeExtension` nos dois temas.
- `flow_looks.dart` ganha `categoryOf(NodeKind)`, com o mesmo mapa do web.
- O teste de contraste cobre as seis cores sobre a superfície do nó.

---

## Cenários cobertos

S-01…S-08.

## Critério de conclusão

```bash
pnpm verify
```

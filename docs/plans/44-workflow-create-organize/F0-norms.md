# F0 — Normas e contrato

Plano: [44 — Criar e organizar workflows](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** o [plano 43](../43-mobile-workflow-flow-parity/README.md) concluído.
**Entrega:** as normas da galeria e da lista organizada, e o contrato do modelo com desenho, das
etiquetas, do favorito, de duplicar e da lista com busca e filtro.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-01 — As normas 🔲

- [web/03](../../architecture/web/03-ui-system.md) ganha a galeria do "Novo workflow" (D-01) e a
  barra da lista (D-06).
- [mobile/04](../../architecture/mobile/04-ui.md) ganha a lista organizada do app (D-07).
- [backend/05](../../architecture/backend/05-persistence.md) registra `workflow_tags` e a coluna
  `favorite`.
- O documento das rotas do workflow ganha as rotas novas e os parâmetros da lista.

### B-02 — O contrato 🔲

- `workflow-template`: `graph` opcional (D-02).
- `workflow-summary` (o item da lista): `tags` e `favorite`.
- `workflow-tag-count`: a etiqueta com a contagem.
- Os corpos de `PUT …/tags`, `PUT …/favorite` e `POST …/duplicate`.
- A origem de versão `duplicate`.
- Os pedidos de executar e de personalizar um modelo aceitam `model` e `effort` ao lado do `engine`
  ([D-09](decisions.md#f0--normas-e-contrato), [ADR-034](../../architecture/shared/00-decisions.md#adr-034--agente-modelo-e-esforço-andam-juntos-e-o-padrão-é-o-configurado-do-agente)).
- `pnpm contracts:generate`, com os testes da raiz atualizados, e o código do app compilando.

---

## Cenários cobertos

S-01…S-08.

## Critério de conclusão

```bash
pnpm verify
```

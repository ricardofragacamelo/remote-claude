# F4 — E2E

Plano: [39 — Editor de workflow redesenhado e o assistente ao vivo](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F3.
**Entrega:** o editor e o assistente pela porta do usuário, e os portões completos.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-20 — Web: o editor e o assistente ✅

`e2e/specs/workflow-editor.spec.ts` e `workflow-builder.spec.ts` atualizados para a tela nova, e os
cenários novos: arrastar da paleta e o passo nascer válido; um erro de esquema desenhado pelo
esboço; Corrigir e Corrigir tudo; desfazer e refazer pela barra; o modo Texto; o assistente com a
conversa ao vivo (o texto do agente e um cartão de ferramenta aparecem antes da proposta); o axe nas
duas telas, nos dois temas.

### B-21 — Os portões completos ✅

`pnpm verify:full` e `pnpm test:e2e:mobile`. Antes, conferir se outra sessão está rodando validação
na mesma árvore.

---

## Critério de conclusão da fase

```bash
pnpm verify:full
pnpm test:e2e:mobile
```

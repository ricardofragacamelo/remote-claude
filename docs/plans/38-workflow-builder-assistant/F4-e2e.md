# F4 — E2E

Plano: [38 — Assistente de construção de workflow](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F3](F3-web-panel.md).
**Entrega:** o assistente pela porta do usuário, com o motor falso, e os portões completos.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-17 — Web: o assistente ✅

`e2e/specs/workflow-builder.spec.ts` e `e2e/scenarios/workflow-builder.json`, com o SDK falso
roteirizado: pedir, ver o laço corrigir, ver o diff, aplicar, salvar e conferir o texto (S-84, S-85);
descartar e sair encerrando a sessão (S-86); o axe (S-87).

### B-18 — Os portões completos ✅

`pnpm verify:full` e `pnpm test:e2e:mobile`. Antes, conferir se outra sessão está rodando validação
na mesma árvore.

---

## Cenários cobertos

S-84…S-88.

---

## Critério de conclusão

```bash
pnpm verify:full
pnpm test:e2e:mobile
```

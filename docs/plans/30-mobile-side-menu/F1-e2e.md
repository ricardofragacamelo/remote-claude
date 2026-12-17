# F1 — E2e

Plano: [30 — Menu lateral no app](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F0](F0-menu.md).
**Entrega:** os e2e do app que abriam ações pela barra abrem pelo menu, e o plano fecha com o portão
completo.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-06 — Os e2e pelo menu ✅

Um robô do menu em `integration_test/support/` (abre o ☰, toca um item do `Drawer`), usado pelo e2e das
pastas (as sessões da pasta, a nova sessão e o ☰ aceso), do diagnóstico, do servidor e da fatia vertical
— todos os que tocavam um tooltip da barra que saiu (R-02).

**Já entregue** no commit da F0 (671e9efc, 2026-11-30), conferido em 2026-12-17
([D-06](decisions.md#f1--e2e)): `integration_test/support/side_menu_robot.dart` (`fromTheSideMenu`) é
usado por oito e2e do app, e o e2e do app passou inteiro com eles (67/67 no fechamento do plano 41).

### B-07 — O portão completo 🔲

`pnpm verify:full`, e `pnpm test:e2e:mobile` — o portão 9 é só o web.

---

## Cenários cobertos

S-19…S-21.

---

## Critério de conclusão

```bash
pnpm verify:full && pnpm test:e2e:mobile
```

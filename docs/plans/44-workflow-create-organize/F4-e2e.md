# F4 — E2E

Plano: [44 — Criar e organizar workflows](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F3.
**Entrega:** criar e organizar pela porta do usuário, no web e no app, e os portões completos.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-13 — Web e app: criar e organizar 🔲

**Web** (`e2e/specs/workflow-create-organize.spec.ts`):

- criar pela galeria a partir de um modelo, e o editor abrir com o texto dele;
- numa lista semeada com 15 workflows: buscar, filtrar por estado e por duas etiquetas, favoritar,
  ver a ordem com os favoritos primeiro e o filtro sobreviver ao recarregar;
- etiquetar com o completar;
- duplicar e o novo abrir inativo;
- o axe na galeria e na lista;
- a tela de modelos (`/workflows/run`) no `e2e/scenarios/page-never-scrolls.json`, sem a página rolar
  (regra 15 do AGENTS, [D-09](decisions.md#f0--normas-e-contrato)).

**App** (`workflow_test.dart`): buscar, filtrar, favoritar com um toque e a miniatura na tela de
modelos.

### B-14 — Os portões completos 🔲

`pnpm verify:full` e `pnpm test:e2e:mobile` saindo com 0.

---

## Cenários cobertos

S-83…S-87, S-92.

## Critério de conclusão

```bash
pnpm verify:full
pnpm test:e2e:mobile
```

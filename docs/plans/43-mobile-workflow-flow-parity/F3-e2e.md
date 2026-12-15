# F3 — E2E

Plano: [43 — O desenho do workflow no app, em paridade com o editor](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F2.
**Entrega:** o desenho no app pela porta do usuário, e os portões completos.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-12 — App: o desenho em paridade 🔲

`mobile/integration_test/workflow_flow_test.dart` ganha:

- o nó com a cor de categoria e a descrição;
- uma versão com erro desenhada pelo esboço;
- um workflow horizontal com uma nota;
- o zoom afastado com os nós resumidos;
- buscar um passo e a folha dele abrir;
- a camada "onde mais falha" depois de execuções semeadas;
- a linha do tempo de uma execução com lote, crescendo ao vivo.

Os workflows e as execuções vêm do seed do runner, sem esperas por tempo (R-04).

### B-13 — Os portões completos 🔲

`pnpm verify:full` e `pnpm test:e2e:mobile` saindo com 0. O e2e do web do plano 42 continua
verde, porque este plano não toca no web, a não ser o `render-parity.json`.

---

## Cenários cobertos

S-67…S-71.

## Critério de conclusão

```bash
pnpm verify:full
pnpm test:e2e:mobile
```

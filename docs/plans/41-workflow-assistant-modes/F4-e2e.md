# F4 — E2E

Plano: [41 — O assistente de workflow, além do ao vivo](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F3.
**Entrega:** o assistente em cada situação, pela porta do usuário, e os portões completos.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-16 — Web: o assistente em cada situação 🔲

`e2e/specs/workflow-assistant-modes.spec.ts`, com as gravações de D-13:

- a proposta vista no desenho com as três marcas, e aplicada;
- um pedido pronto;
- perguntar sobre um passo pelo menu do nó;
- um `@` de arquivo da pasta, e a recusa de um arquivo grande;
- criar descrevendo até o editor abrir com o workflow novo;
- a revisão na ativação com três achados e o "Ver no editor";
- a execução falha até a conversa `diagnose` com a proposta;
- explicar o workflow até a descrição aplicada;
- o axe na prévia e na revisão.

### B-17 — Os portões completos 🔲

`pnpm verify:full` e `pnpm test:e2e:mobile` saindo com 0. O e2e do app ganha o "Abrir no editor" da
execução falha, conferindo que o link sai com a URL certa.

---

## Cenários cobertos

S-89…S-94.

## Critério de conclusão

```bash
pnpm verify:full
pnpm test:e2e:mobile
```

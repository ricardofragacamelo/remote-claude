# F5 — E2E

Plano: [42 — Dados, teste e execução no editor de workflow](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F4.
**Entrega:** o ciclo de escrever, testar, executar e comparar pela porta do usuário, e os portões
completos.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-23 — Web: o ciclo no editor ✅

`e2e/specs/workflow-data-test-run.spec.ts`:

- inserir uma expressão pelo painel de dados e pelo completar;
- testar a partir de um passo;
- simular uma falha e ver o caminho de erro;
- guardar dois casos e rodar todos, um divergindo;
- fechar a aba com texto não salvo e recuperar o rascunho;
- corrigir um aviso de laço sem teto;
- executar do editor e ver os estados ao vivo;
- ligar "onde mais falha" depois de três execuções;
- ver a estimativa no formulário;
- abrir Permissões;
- comparar duas versões;
- ativar vendo o diff;
- voltar à anterior;
- a linha do tempo de uma execução com lote;
- o axe nas vistas novas;
- o editor com o modo Execução, a comparação de versões e a linha do tempo no
  `e2e/scenarios/page-never-scrolls.json`, sem a página rolar (regra 15 do AGENTS, [D-16](decisions.md#f0--normas-e-contrato)). Se o spec
  só abre caminhos fixos, ele ganha um workflow semeado para o caminho do editor.

### B-24 — Os portões completos ✅

`pnpm verify:full` e `pnpm test:e2e:mobile` saindo com 0. O app só recebe os tipos gerados, e a
paridade (linha do tempo e onde mais falha) é do plano 43.

---

## Cenários cobertos

S-129…S-134, S-139.

## Critério de conclusão

```bash
pnpm verify:full
pnpm test:e2e:mobile
```

# F6 — E2E

Plano: [36 — Editor e fluxo visual](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** todas as fases anteriores. Nenhuma decisão em aberto.
**Entrega:** editar, sincronizar, salvar, conflitar, testar e acompanhar uma execução pelo desenho,
pela porta do usuário, no web e no app, e o plano fechado com os portões completos.

Leia antes: [06-testing-strategy §E2E](../../architecture/shared/06-testing-strategy.md#e2e--o-sistema-inteiro-pela-porta-do-usuário).

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-31 — Web: o editor 🔲

`e2e/specs/workflow-editor.spec.ts`:

- criar um workflow vazio, acrescentar três passos pela paleta, ligá-los, salvar, e conferir no
  texto salvo os três passos **e** o comentário escrito à mão no topo (S-147);
- escrever um passo no texto e ver o nó; quebrar a indentação, ver o aviso e o desenho preservado;
  consertar (S-148);
- renomear um passo pelo formulário e conferir os `goto` e os templates no texto (S-149);
- dois contextos do mesmo usuário salvando o mesmo workflow: o conflito, o diff e "copiar o meu para
  um workflow novo" (S-88, S-150);
- histórico: diff entre a 1 e a 2, restaurar a 1 cria a 3 (S-152);
- "Testar" com lotes, parar numa condição sem exemplo, escolher o ramo, ver os prompts (S-153);
- o axe no editor (S-151).

### B-32 — Web e app: o fluxo da execução 🔲

Um cenário novo em `e2e/scenarios/` com o SDK falso (`backend/test/fakes/agent-sdk/`), sobre os
cenários de execução que os planos 32 e 34 criarem — um trabalho em lotes em que a verificação de
um lote falha e passa depois de uma remediação.

- `e2e/specs/workflow-flow.spec.ts`: o nó corrente muda de cor ao vivo até o fim (S-154); clicar no
  nó falho, ver o erro e o diagnóstico, aplicar a remediação e ver o nó voltar a andar (S-155); a
  mesma remediação em dois contextos (S-124); "ver no fluxo" a partir da caixa de decisões (S-156);
  uma execução importada pelo pacote do plano 33, desenhada sem controles (S-159); o axe na aba
  Fluxo (S-151).
- `mobile/integration_test/workflow_flow_test.dart`: a mesma execução desenhada no app com os mesmos
  nós e estados que o web (S-157); tocar no nó falho e aplicar a remediação (S-158). O login é o do
  e2e de hoje.

### B-33 — Os portões completos 🔲

`pnpm verify:full` e `pnpm test:e2e:mobile` — o portão 9 só roda o e2e do web. Antes, conferir se
outra sessão está rodando validação na mesma árvore.

---

## Cenários cobertos

S-88, S-124, S-147…S-160.

---

## Critério de conclusão

```bash
pnpm verify:full
pnpm test:e2e:mobile
```

# F4 — E2E

Plano: [40 — Edição no desenho do workflow](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F3.
**Entrega:** a edição no desenho pela porta do usuário, e os portões completos.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-22 — Web: a edição no desenho ✅

`e2e/specs/workflow-canvas-editing.spec.ts`, com os cenários em `e2e/scenarios/workflow-canvas-editing.json`:

- inserir pelo "+" numa ligação, e o texto ter o passo entre os dois;
- duplicar, renomear e apagar pelo menu e pelo atalho;
- selecionar três passos pelo laço e envolver em "repetir até";
- copiar de um workflow e colar em outro, com o nome que colide renomeado;
- buscar um passo e vê-lo enquadrado;
- criar, editar e apagar uma nota, e ela continuar no texto depois de salvar;
- inserir um padrão;
- editar o gatilho e uma entrada no modo Configuração;
- trocar a direção;
- voltar três edições pelo histórico;
- rodar um comando pela paleta do app;
- exportar o PNG (o download existe e não está vazio);
- o modo foco, e o zoom afastado mostrar os nós resumidos;
- o axe nos três modos, nos dois temas.

Os specs do 36 e do 39 continuam verdes.

### B-23 — Os portões completos ✅

`pnpm verify:full` e `pnpm test:e2e:mobile` saindo com 0. O app só recebe os tipos gerados do
contrato neste plano, e a paridade do desenho é do plano 43.

---

## Cenários cobertos

S-107…S-113.

## Critério de conclusão

```bash
pnpm verify:full
pnpm test:e2e:mobile
```

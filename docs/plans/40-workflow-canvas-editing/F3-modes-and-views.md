# F3 — Modos e vistas

Plano: [40 — Edição no desenho do workflow](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F2.
**Entrega:** o modo Configuração, a descrição no nó, a direção do desenho, o histórico de edições,
os comandos na paleta do app, exportar imagem, os nomes automáticos, o modo foco e o zoom semântico.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-14 — O modo Configuração ✅

- `EditorTopBar` ganha o terceiro modo.
- `ConfigurationPanel` tem as seções de D-11. Cada campo lê o valor do modelo do documento e escreve
  por `setField` no topo, e as listas (entradas, avisos, quem responde) usam as operações de item
  novas (`addItem`, `removeItem`, `moveItem`).
- Os erros do topo aparecem ao lado do campo, com o mesmo Corrigir do painel de problemas.
- Cada seção tem a ajuda do formato (o que o campo faz e um exemplo), como o inspetor de passo.

### B-15 — A descrição de cada passo ✅

- O inspetor ganha o campo "Descrição", que é o `notes` do passo (D-04).
- `FlowNode` mostra as duas primeiras linhas, e o tooltip mostra o texto inteiro.
- O zoom semântico esconde a descrição.

### B-16 — A direção do desenho ✅

- `FlowToolbar` ganha o botão ↓|→, que escreve `layout.$direction`.
- As alças dos nós e o caminho das ligações seguem o eixo.
- Com posições fixas no texto, a troca oferece "Reorganizar" (D-05).

### B-17 — O histórico de edições ✅

- `useEditHistory` guarda o rótulo e a profundidade na pilha de cada operação. As operações de
  `workflow-document.ts` devolvem o rótulo e os parâmetros dele.
- A digitação no texto se agrupa por pausa (D-12).
- `EditHistoryPopover` na barra: a lista, o ponto atual marcado e clicar para ir.
- Uma edição depois de voltar corta o futuro, como o desfazer.

### B-18 — Os comandos na paleta do app ✅

- `useWorkflowEditorCommands` registra os comandos de D-16 com `useCommands`.
- As chaves vão para `commands.workflowEditor.*`.
- O teste do registro confere que os comandos somem quando o editor desmonta.

### B-19 — Exportar imagem ✅

- `lib/graph-svg.ts` desenha o SVG a partir do grafo, e `lib/flow-image.ts` o leva a PNG num canvas
  do navegador ([D-21](decisions.md#f3--modos-e-vistas), no lugar da biblioteca da D-13).
- O botão fica no menu ⋯ do canvas, e o comando vem da B-18.
- O orçamento do `editor-bundle` (`node scripts/editor-bundle.mjs`) é medido, e o chunk novo fica
  fora do carregamento inicial.
- Um erro do navegador ao gerar a imagem é logado e avisa a pessoa. O texto não muda.

### B-20 — Os nomes automáticos ✅

- `lib/step-names.ts` (D-14): o rótulo curto traduzido de cada ação (`workflowEditor.stepName.*`), o
  campo que distingue o passo, a conversão para ASCII e o sufixo em caso de colisão.
- `useEditorTools.add`, o "+" da B-07, o duplicar da B-08 e a colagem da B-10 usam o mesmo nome.

### B-21 — O modo foco e o zoom semântico ✅

- O modo foco (D-15) entra no `useEditorLayout`, guardado com a disposição.
- `FlowNode` lê o zoom do React Flow (`useStore`) e escolhe a forma pelos limiares da constante
  `SEMANTIC_ZOOM`. O grupo mostra a contagem de passos quando está resumido.

---

## Cenários cobertos

S-67…S-106.

## Critério de conclusão

```bash
pnpm verify
```

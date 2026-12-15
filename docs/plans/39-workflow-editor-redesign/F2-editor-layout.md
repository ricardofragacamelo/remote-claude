# F2 — O editor

Plano: [39 — Editor de workflow redesenhado e o assistente ao vivo](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F1.
**Entrega:** o editor na tela inteira, a barra que diz o estado, os modos, a paleta, o canvas e os
nós novos, o inspetor e o painel de problemas com ajuda e correção.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-09 — A moldura `fill` ✅

`ScreenFrame` com `fill` (D-03): sem largura máxima, o cabeçalho numa linha baixa, o corpo com a
altura que sobra. A rota `/workflows/:id/edit` usa, sem a caixa de altura fixa.

### B-10 — A barra do topo ✅

`EditorTopBar` (D-04): salvamento, validade (abre e foca os problemas), o modo, desfazer e refazer
com o atalho no tooltip e desligados sem histórico, as três ações, o botão do assistente e a ajuda;
o que não cabe abaixo de `md` vai para o menu ⋯.

### B-11 — Os modos e a disposição ✅

`WorkflowEditor` (D-05): Desenho = paleta · canvas · inspetor; Texto = texto · desenho ao vivo; o
painel de problemas embaixo; a coluna do assistente à direita quando aberta. Tamanhos, modo e o
que está aberto guardados por visitante (`useEditorLayout`); um valor guardado que não se reconhece
cai no padrão.

### B-12 — A paleta ✅

`ActionPalette` refeita (D-06, D-07): busca (`N` foca), grupos por categoria, ícone, nome e a linha
do que faz; arrastar ou clicar, com o aviso de onde entra; o passo nasce do `starter`; as
indisponíveis recolhidas, com o plano; recolher a uma faixa de ícones.

### B-13 — O canvas ✅

`FlowPanel` (D-15): a barra sobre o canvas (Desenho/Lista, zoom, enquadrar, Reorganizar, legenda em
popover); minimapa só acima de 12 nós; o canvas vazio que ensina; a nota do esboço (D-08); o desenho
do esboço não fica acinzentado e aceita os gestos.

### B-14 — Os nós ✅

`FlowNode` (D-09, D-16): o cartão com a faixa e o quadro do ícone na cor da categoria, o nome do
passo, o rótulo da ação, a marca de erro com a contagem e o tooltip das mensagens; o estado da
execução sobre o cartão novo, no editor e na aba Fluxo.

### B-15 — O inspetor e os problemas ✅

O inspetor com Passo · Teste · Versões (D-14), o Passo que ensina e o **Ver no texto**. O painel de
problemas (D-17, D-18): linha, passo, campo, mensagem, a ajuda do campo e o exemplo; **Corrigir**,
**Corrigir tudo** (uma edição só) e **Pedir ao assistente** (D-19); a ação rápida do editor de texto
com as mesmas correções.

---

## Critério de conclusão da fase

```bash
pnpm verify
```

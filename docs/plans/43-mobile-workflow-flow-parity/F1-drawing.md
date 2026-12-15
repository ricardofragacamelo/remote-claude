# F1 — O desenho

Plano: [43 — O desenho do workflow no app, em paridade com o editor](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F0.
**Entrega:** o nó redesenhado com a cor de categoria e a descrição, o esboço de uma versão com
erro, a direção, as notas e a legenda nova.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-03 — O nó redesenhado 🔲

`flow_node_box.dart` segue o nó do web (39 · D-09):

- a faixa da categoria à esquerda e o ícone num quadro na cor dela;
- o tipo da ação em letra pequena, o nome do passo e as duas primeiras linhas da descrição (`notes`);
- o erro como borda, ícone e contagem.

A folha do nó mostra a descrição inteira. O `Semantics` do nó diz o nome, o tipo, o estado e os
erros.

### B-04 — O esboço 🔲

- A entidade `FlowGraph` lê `sketch` (D-03).
- A página do workflow mostra a faixa do esboço, e os nós quebrados levam a marca.
- Um grafo sem `sketch` (servidor antigo) desenha como hoje.

### B-05 — A direção 🔲

- `FlowGraph` lê `direction`.
- O pintor e o nó escolhem as alças pelo eixo (D-04), e o enquadramento inicial segue o eixo maior.

### B-06 — As notas 🔲

- `FlowGraph` lê `notes`.
- `flow_note.dart` desenha cada nota atrás dos nós (D-05), e o toque abre a folha com o texto.

### B-07 — A legenda 🔲

- `flow_legend.dart` ganha as categorias, com a cor e o nome traduzido, além dos estados que já tem.
- A legenda se recolhe a um botão, como o web flutuante do 39.

---

## Cenários cobertos

S-09…S-38.

## Critério de conclusão

```bash
pnpm verify
```

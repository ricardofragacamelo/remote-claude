# F2 — Gestos no desenho

Plano: [40 — Edição no desenho do workflow](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F1.
**Entrega:** montar e reorganizar o workflow no próprio canvas. Cada gesto é uma operação de
`workflow-document.ts` que só troca as linhas de que trata, desfaz em um passo e entra no
histórico da F3 com um rótulo.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-07 — O "+" nas ligações ✅

- `workflow-flow/components/FlowEdge.tsx`: um botão ⊕ no meio da ligação, que aparece ao passar o
  mouse ou com o foco. Tem rótulo acessível ("Inserir passo entre A e B") e não aparece numa
  execução nem num desenho só de leitura.
- O botão abre a busca da paleta num popover. Escolher uma ação aplica `insertBetween` (D-07) com o
  `starter` dela e escolhe o passo novo.
- `workflow-document.ts` ganha a operação `insertBetween`, para os três tipos de ligação (`next`,
  ramo de decisão, ramo de condição).

### B-08 — O menu do nó e os atalhos ✅

- `FlowNode` ganha o botão ⋯ e o clique direito, com o mesmo menu:
  - Duplicar (Ctrl+D): uma cópia logo depois, com nome novo;
  - Renomear (F2): edição no próprio nó, com a operação `rename`, que segue as referências;
  - Adicionar depois: a busca da paleta;
  - Ver no texto;
  - Apagar (Del): `removeStep`, que religa o anterior ao seguinte quando havia uma sequência simples.
- O menu também abre pelo teclado (Shift+F10 ou a tecla de menu).
- Tem um ponto de extensão para itens de outros recursos: o plano 41 põe ali "Perguntar ao
  assistente".
- Os atalhos valem só no contexto `workflowEditor`.

### B-09 — A seleção múltipla ✅

- O canvas passa a ter seleção (D-08). A seleção vira `selected: string[]` no estado do editor, e
  os gestos de um passo valem para o primeiro.
- No inspetor, com mais de um passo: a contagem; Apagar; Envolver em "para cada"; Envolver em
  "repetir até".
- Mover vários passos é uma operação `position` com todos.
- `workflow-document.ts` ganha `removeSteps` e `wrap` (a sequência contígua vira o corpo do grupo,
  e o que apontava para o primeiro passa a apontar para o grupo).

### B-10 — Copiar e colar ✅

- Ctrl+C, Ctrl+X e Ctrl+V no canvas (D-09): o copiar escreve o fragmento na área de transferência,
  e o colar lê, valida, renomeia e insere depois do passo escolhido (ou no fim).
- `lib/step-clipboard.ts`: serializar e ler o fragmento, puro e testável.
- A colagem recusada diz por quê ("O texto copiado não são passos de workflow", "3 passos têm ação
  desconhecida") e não muda o texto.

### B-11 — Buscar passo ✅

- `FlowSearch`: a caixa sobre o canvas (D-10), com a contagem, próximo e anterior, e o
  enquadramento do nó (`fitView` do nó).
- Na vista Lista, a mesma busca filtra a lista.
- Tem rótulo acessível e anuncia a contagem a leitores de tela (`aria-live`).

### B-12 — Notas no desenho ✅

- Um nó do tipo nota no canvas. Nasce pelo botão 🗒 da barra do canvas, ou por duplo clique no
  vazio.
- O texto se edita no próprio nó, até 2 000 caracteres, com a contagem perto do teto. A nota se move
  e se apaga como um passo.
- As operações `addNote`, `editNote`, `moveNote` e `removeNote` escrevem em `layout.$notes` e só nas
  linhas da nota.
- A nota não entra na busca de passos nem no minimapa, e aparece na vista Lista numa seção própria.

### B-13 — Os padrões na paleta ✅

- A paleta ganha as abas **Passos** e **Padrões**.
- Um padrão se arrasta ou se clica como uma ação, e entra pela mesma colagem da B-10 (nomes
  renomeados e ligações internas), inteiro num só desfazer.
- `useWorkflowPatterns` busca o catálogo pelo service e o guarda no cache como o de ações.

---

## Cenários cobertos

S-25…S-66.

## Critério de conclusão

```bash
pnpm verify
```

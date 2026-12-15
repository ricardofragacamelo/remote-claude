# Plano 40 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** F4 — e2e
**Última atualização:** 2026-12-15
**Bloqueios:** depende do plano 39 concluído (a ordem dos planos é dependência)

```
F0 ████████████████████ 100%   ✅ concluída
F1 ████████████████████ 100%   ✅ concluída
F2 ████████████████████ 100%   ✅ concluída
F3 ████████████████████ 100%   ✅ concluída
F4 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-norms.md) | B-01…B-03 | 3/3 | ✅ |
| [F1](F1-backend.md) | B-04…B-06 | 3/3 | ✅ |
| [F2](F2-canvas-gestures.md) | B-07…B-13 | 7/7 | ✅ |
| [F3](F3-modes-and-views.md) | B-14…B-21 | 8/8 | ✅ |
| [F4](F4-e2e.md) | B-22, B-23 | 0/2 | 🔲 |
| **Total** | **B-01…B-23** | **21/23** | 🔄 |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 112 | 8 | 0 | 104 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 22 | 0 | 0 | 22 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-12-15 | F0, F1 | — | — | — | ✅ `pnpm verify` exit 0 (o portão 7 em 1 877 s) |
| 2 | 2026-12-15 | F2 | 7 — cobertura | cinco arquivos abaixo de 90 %: `useCanvasEditing`, `useEditorTools`, `document-gestures`, `FlowNoteNode` e `ActionPicker` — caminhos sem teste (o "Adicionar depois", o "Ver no texto", a colagem e a cópia recusadas, as listas inline, o `layout` que não é mapa, a saída de esgotamento, o nome em uso de uma cópia e de um grupo) e dois ramos que nunca acontecem | os testes dos caminhos e o código sem os ramos impossíveis; a F3, pronta na cópia, entrou junto, e a F2 e a F3 fecham no mesmo verify | ❌ |
| 3 | 2026-12-15 | F2, F3 | 7 — cobertura | `ConfigurationPanel` em 89,28 % dos ramos: o campo estruturado sem teste de sair sem mudar e de esvaziar | os dois casos no teste do painel | ❌ |
| 4 | 2026-12-15 | F2, F3 | — | — | — | ✅ `pnpm verify` exit 0 (o portão 7 em 1 686 s) |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| 2026-12-15 | F0 e F1 fecham juntas, num `pnpm verify` só | o contrato da F0 declara `GET /workflow-patterns`, e a checagem de rotas reprova enquanto o controller da F1 não existe | F0, F1 |
| 2026-12-15 | as posições das notas no **grafo** são inteiras; no texto continuam `number` | o gerador de contrato não aceita `number`, e as posições dos nós no grafo já são inteiras (arredondadas pelo backend) | B-02, S-06 |
| 2026-12-15 | a nota repetida é aviso sem correção, e a posição que não é número é erro de esquema ([D-18](decisions.md#f1--backend)) | o ajv recusa `.nan` como `number`; tirar um item de lista não é correção de campo | B-06, S-22, S-23 |
| 2026-12-15 | o contexto `workflowEditor` liga pelo foco (`useFocusKeyContext`), não pela montagem | os contextos de antes eram por montagem; o do editor vale só com o foco no canvas ou na paleta (D-03) | B-03, S-09 |
| 2026-12-15 | a F2 foi preparada numa cópia de rascunho enquanto o verify da F0 e da F1 rodava, e copiada para a árvore depois do commit delas | a árvore fica parada durante um verify (memória do projeto) | F2 |
| 2026-12-15 | o nó do grafo ganha `description` ([D-19](decisions.md#f2--gestos-no-desenho)) | a busca acha pela descrição, e o nó e o app a mostram do mesmo grafo | B-11, B-15, plano 43 |
| 2026-12-15 | as operações do texto viraram três módulos: `yaml-text.ts` (onde as coisas estão e como se trocam), `workflow-document.ts` (as do 36 e do 39) e `document-gestures.ts` (as deste plano) | as onze operações novas dobrariam um arquivo de 830 linhas; os auxiliares repetidos (aplicar em sequência, nome livre, nome válido, tirar a posição) moram num lugar só, e a duplicação voltou aos 2 clones antigos | B-07…B-13 |
| 2026-12-15 | o ⋯ do nó fica ao lado do nó, não dentro dele; renomeando, o nó deixa de ser botão | o axe reprovou controle dentro de controle (`nested-interactive`) | B-08, S-38 |
| 2026-12-15 | Apagar um passo só usa a mesma remoção de vários, que religa a sequência e tira a posição dele do `layout` | a remoção antiga não religava; uma regra só para um e para vários | B-08, S-36 |
| 2026-12-15 | o canvas mostra só a recusa dos gestos dele (colar, renomear no nó, o "+", duplicar, a área de transferência), lida na hora por `lastRefusal()` | mostrar a recusa de todo gesto repetia a do inspetor | B-10, S-35, S-49 |
| 2026-12-15 | a busca, de nenhum escolhido, vai ao primeiro com Enter e ao último com Shift+Enter | o teste achou o Shift+Enter indo ao penúltimo | B-11, S-55 |
| 2026-12-15 | o S-42 (o laço com Shift) é do próprio React Flow e não roda no jsdom: fica no E2E da F4 | o gesto de arrastar do canvas não existe no jsdom | B-09, S-42 |
| 2026-12-15 | os campos estruturados do topo se editam pelo YAML deles ([D-20](decisions.md#f3--modos-e-vistas)); a imagem é um SVG desenhado do grafo, sem biblioteca ([D-21](decisions.md#f3--modos-e-vistas)); o nome novo é o verbo da ação ([D-22](decisions.md#f3--modos-e-vistas)) | o controle escrito só mostrava; instalar `html-to-image` exigia rede e lockfile; o exemplo do `starter` não serve de nome | B-14, B-19, B-20 |
| 2026-12-15 | na forma completa, o nó mostra a descrição no lugar do tipo; o tipo fica no ícone, no tooltip e no nome acessível | o nó tem 64 px: o nome, o tipo e duas linhas de descrição não cabem | B-15, S-73 |
| 2026-12-15 | o histórico guarda, em cada entrada, as versões do texto que ela cobre, e ir a uma entrada é desfazer ou refazer no próprio texto até a versão dela | o Ctrl+Z do editor de texto e a lista nunca divergem (R-03) | B-17, S-85 |
| 2026-12-15 | o comando "Histórico" não entrou na paleta do app: o histórico é o menu ⏱ da barra | abrir um menu da barra a partir da paleta não tem como se ligar sem estado compartilhado novo; os outros 14 comandos entraram | B-18, D-16 |
| 2026-12-15 | o S-71 (editar no texto atualiza o formulário sem tirar o foco) fica no E2E da F4 | o caso pede as duas vistas na tela e o foco real do navegador | B-14, S-71 |
| 2026-12-15 | nos testes do editor, os menus de ícone abrem pelo teclado | as colunas redimensionáveis leem todo clique da página pela posição, e no jsdom tudo está em 0,0 — sobre a alça | B-17, B-19 |

---

## Escopo reduzido ou adiado

Tirar coisa do escopo é decisão legítima; **omitir que tirou, não**.

| Data | O que saiu | Por quê | Para onde foi |
|---|---|---|---|
| — | — | — | — |

---

## Riscos — acompanhamento

Riscos do [plano](README.md#riscos-e-decisões-em-aberto).

| # | Risco | Estado | Observação |
|---|---|---|---|
| R-01 | um gesto reescreve linhas que não são dele (comentários, aspas, ordem) | 🔲 aberto | cada gesto é uma operação de `workflow-document.ts`, que só troca as linhas de que trata; os testes comparam byte a byte o resto do texto |
| R-02 | colar de outro workflow traz um `next` para um passo que não existe | 🔲 aberto | a colagem renomeia o que colide e corta as ligações para fora do que foi copiado; o passo colado nunca aponta para um nome inexistente |
| R-03 | o histórico com rótulo diverge do desfazer do editor de texto | 🔲 aberto | o histórico é uma camada de rótulos sobre a pilha do próprio modelo; voltar a um ponto é desfazer N vezes, nunca restaurar um texto guardado |
| R-04 | exportar imagem pesa no pacote do editor | 🔲 aberto | a biblioteca de imagem é carregada sob demanda, e o orçamento do `editor-bundle` é medido na B-19 |
| R-05 | as notas e a direção quebram o desenho de um texto antigo | 🔲 aberto | as duas são opcionais, e o backend ignora no `layout` toda chave que não é nome de passo |

---

## Como atualizar

1. Ao **começar** uma fase: estado → 🔄 aqui e no [índice do plano](README.md#fases).
2. Ao **concluir** uma tarefa: marque a task com ✅ no arquivo da fase e rode `pnpm plan progress`
   — ele reescreve os contadores **deste** arquivo e os do [progresso geral](../progress.md).
   Progresso de fase é registrado nos dois lugares, sempre.
3. A cada **ciclo de correção**: uma linha no histórico de validação.
4. Ao **concluir** uma fase: 🔄 → ✅, somente com `pnpm verify` verde.
5. Ao **concluir o plano**, ou ao mover escopo para outro: uma linha no histórico do
   [progresso geral](../progress.md) — é ele que responde em que pé o projeto está.
6. Ao **bloquear**: ⛔ com o motivo, e escale — não fique em três ciclos sem progresso. Bloqueio
   que impede uma fase de começar entra também na tabela de decisões em aberto do
   [progresso geral](../progress.md).

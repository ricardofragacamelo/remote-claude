# Plano 40 — Edição no desenho do workflow

**Objetivo:** montar e reorganizar um workflow sem sair do desenho. O plano entrega:

- inserir passos no meio de uma ligação;
- o menu do nó com atalhos;
- seleção múltipla, copiar e colar;
- padrões prontos;
- a busca de passos e as notas no canvas;
- o modo Configuração e a descrição de cada passo;
- a direção do desenho;
- o histórico de edições e os comandos na paleta do app;
- exportar imagem;
- nomes automáticos;
- o modo foco e o zoom semântico.

**Critério de conclusão — é um comando, não uma opinião:**

```bash
pnpm verify:full         # portões 1-11, sai com código 0
pnpm test:e2e:mobile     # o e2e do app, que o verify:full não roda (o portão 9 é só o web)
```

**Depende de:** [plano 39 — Editor de workflow redesenhado](../39-workflow-editor-redesign/README.md), que
entrega os modos, a paleta, o inspetor, o desfazer e refazer, o esboço e os tokens de categoria.

**Insumo:** as sugestões que o usuário escolheu em 2026-12-15, nas três rodadas de perguntas do plano
39 ([39 · D-20](../39-workflow-editor-redesign/decisions.md#f0--normas-contrato-e-desenho),
[39 · D-21](../39-workflow-editor-redesign/decisions.md#f0--normas-contrato-e-desenho)). A edição no
desenho reúne 16 delas:

| # | Feature | Como foi pedida |
|---|---|---|
| 1 | "+" nas ligações | um botão + no meio de cada ligação insere um passo ali |
| 2 | Menu do nó e atalhos | duplicar, renomear, apagar, adicionar depois, ver no texto; Del, Ctrl+D, F2 |
| 3 | Padrões prontos | blocos de vários passos que já funcionam juntos |
| 4 | Buscar passo no desenho | Ctrl+F acha pelo nome ou pela ação, enquadra e escolhe |
| 5 | Notas no desenho | notas soltas no canvas, guardadas no texto |
| 6 | Seleção múltipla | Shift+clique ou laço; mover, apagar, envolver num grupo |
| 7 | Copiar e colar passos | entre workflows, como YAML, renomeando o que colide |
| 8 | Descrição por passo | mostrada no nó e no tooltip |
| 9 | Modo Configuração | formulário do que hoje só se edita no texto |
| 10 | Direção do desenho | vertical ou horizontal, guardada por workflow |
| 11 | Histórico de edições | a lista das edições, com voltar a qualquer ponto |
| 12 | Comandos na paleta do app | as ações do editor no Ctrl+Shift+P, com os atalhos |
| 13 | Exportar imagem | SVG ou PNG do desenho |
| 14 | Nomes automáticos | o passo novo nasce com um nome legível |
| 15 | Modo foco | só o desenho ou só o texto, em tela cheia |
| 16 | Zoom semântico | afastado, nós resumidos; perto, detalhes |

Arquivos irmãos: [matriz de cenários](scenarios.md) · [decisões](decisions.md) ·
[progresso](progress.md).

---

## Por quê

O plano 39 pôs a paleta à vista e fez o desenho seguir o texto, mas o desenho ainda é mais vitrine
do que bancada:

- para pôr um passo entre dois, a pessoa arrasta da paleta e religa as setas à mão;
- para apagar ou duplicar um passo, precisa ir ao inspetor ou ao texto;
- não há como mexer em vários passos de uma vez;
- o que não é passo (nome, gatilho, entradas, limites) só se edita no texto.

Os editores que o 39 pesquisou resolvem isso no próprio canvas: o "+" na ligação do n8n e do Zapier,
o menu de contexto e os atalhos do n8n, os "Patterns" do Workflow Studio e a seleção por laço do
React Flow. O texto continua a fonte (ADR-029). Cada gesto vira uma operação do documento, que
muda só as linhas que toca, desfaz em um passo e entra no histórico com um rótulo.

## O desenho

```
┌─ barra do 39 … │ ↶ ↷ ⏱ Histórico │ Desenho|Texto|Configuração │ … ─────────────────────────────┐
├──────────────┬────────────────────────────────────────────────┬────────────────────────────────┤
│ Passos       │ ┌ Desenho|Lista ─ − + ⤢ ─ ↓|→ ─ 🔍 ─ 🗒 ─ ⛶ ┐ │ Passo                          │
│ Padrões      │        ┌───────────────┐                       │  nome  [rodar-testes]          │
│ [ buscar ]   │        │▌▣ rodar-testes│  ⋯  ← menu do nó      │  descrição [Roda a suíte…]     │
│  …           │        │ Roda a suíte… │                       │  …                             │
│              │        └───────┬───────┘                       │                                │
│              │                ⊕   ← "+" no meio da ligação    │                                │
│              │        ┌───────▼───────┐   ┌─ nota ─────────┐  │                                │
│              │        │▌◇ decidir     │   │ revisar o teto │  │                                │
│              │        └───────────────┘   └────────────────┘  │                                │
└──────────────┴────────────────────────────────────────────────┴────────────────────────────────┘
```

---

## Escopo

| Entra | Fase |
|---|---|
| Normas (web/03, ADR-029 emendada), o formato (`layout.$direction`, `layout.$notes`), o contrato (o grafo com direção e notas, o catálogo de padrões), o contexto de atalhos do editor | F0 |
| Backend: a direção no layout, as notas no grafo, o catálogo de padrões validado | F1 |
| Web — gestos no desenho: o "+" na ligação, o menu do nó e os atalhos, a seleção múltipla, copiar e colar, a busca, as notas, os padrões na paleta | F2 |
| Web — modos e vistas: o modo Configuração, a descrição no nó, a direção, o histórico, os comandos, exportar imagem, os nomes automáticos, o modo foco, o zoom semântico | F3 |
| E2E e os portões completos | F4 |

| Não entra | Por quê |
|---|---|
| "Perguntar ao assistente" no menu do nó | é do [plano 41](../41-workflow-assistant-modes/README.md), que traz o pedido com o passo como contexto; o menu deste plano já nasce com o ponto de extensão |
| O app desenhar notas, direção e descrição | é do [plano 43](../43-mobile-workflow-flow-parity/README.md), a paridade do desenho no app |
| Edição colaborativa (duas pessoas no mesmo texto) | o editor é de uma pessoa; a concorrência entre abas continua pelo `412` do plano 32 |
| Um campo `description` novo no passo | o formato já tem `notes` em todo passo (até 2 000 caracteres), e ele vira a descrição ([D-04](decisions.md#f0--normas-formato-e-contrato)) |

---

## Fases

| Fase | Arquivo | Entrega | Tarefas | Estado |
|---|---|---|---|---|
| F0 | [Normas, formato e contrato](F0-norms.md) | normas, `layout.$direction`/`$notes`, padrões, contexto de atalhos | B-01…B-03 | ✅ |
| F1 | [Backend](F1-backend.md) | direção no layout, notas no grafo, catálogo de padrões | B-04…B-06 | ✅ |
| F2 | [Gestos no desenho](F2-canvas-gestures.md) | "+", menu, seleção múltipla, copiar e colar, busca, notas, padrões | B-07…B-13 | ✅ |
| F3 | [Modos e vistas](F3-modes-and-views.md) | Configuração, descrição, direção, histórico, comandos, imagem, nomes, foco, zoom | B-14…B-21 | ✅ |
| F4 | [E2E](F4-e2e.md) | a edição pela porta do usuário; os portões completos | B-22, B-23 | 🔲 |

## Mapa de normas

| Área | Tarefas | Norma | Cenários |
|---|---|---|---|
| Normas, formato e contrato | B-01…B-03 | [web/03](../../architecture/web/03-ui-system.md#editor-de-workflow-e-fluxo), [ADR-029](../../architecture/shared/00-decisions.md), [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) | S-01…S-10 |
| Backend | B-04…B-06 | [backend/03](../../architecture/backend/03-modules.md) | S-11…S-24 |
| Gestos no desenho | B-07…B-13 | [web/01](../../architecture/web/01-architecture.md), [web/03](../../architecture/web/03-ui-system.md) | S-25…S-66 |
| Modos e vistas | B-14…B-21 | [web/03](../../architecture/web/03-ui-system.md), [shared/02-i18n](../../architecture/shared/02-i18n.md) | S-67…S-106 |
| E2E e portões | B-22, B-23 | [06-testing-strategy](../../architecture/shared/06-testing-strategy.md) | S-107…S-112 |

---

## Riscos e decisões em aberto

| # | Risco | Mitigação |
|---|---|---|
| R-01 | um gesto reescreve linhas que não são dele (comentários, aspas, ordem) | cada gesto é uma operação de `workflow-document.ts`, que só troca as linhas de que trata; os testes comparam byte a byte o resto do texto (S-29, S-45) |
| R-02 | colar de outro workflow traz um `next` para um passo que não existe | a colagem renomeia o que colide e corta as ligações para fora do que foi copiado; o passo colado nunca aponta para um nome inexistente (S-47…S-50) |
| R-03 | o histórico com rótulo diverge do desfazer do editor de texto | o histórico é uma camada de rótulos sobre a pilha do próprio modelo; voltar a um ponto é desfazer N vezes, nunca restaurar um texto guardado à parte (S-85) |
| R-04 | exportar imagem pesa no pacote do editor | a biblioteca de imagem é carregada sob demanda, e o orçamento do `editor-bundle` é medido na B-19 (S-91) |
| R-05 | as notas e a direção quebram o desenho de um texto antigo | as duas são opcionais, e o backend ignora no `layout` toda chave que não é nome de passo (S-12, S-16) |

Decisões: todas tomadas no planejamento, com o motivo, em [decisions.md](decisions.md).

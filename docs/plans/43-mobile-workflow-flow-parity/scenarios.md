# Plano 43 — Matriz de cenários

Exigida pelo [Estágio 0 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-0--plano-e-matriz-de-cenários).
**Escrita antes do código**, enumerada pelas seis dimensões.

Plano: [README.md](README.md) · Progresso: [progress.md](progress.md)

**Dimensões:** `eq` equivalência · `fron` fronteira · `err` erro · `est` transição de estado ·
`conc` concorrência · `idem` idempotência

**Estado:** ⬜ não escrito · 🟡 escrito, falhando · ✅ passando · ⛔ bloqueado

Semente: o pedido "Desenho no app" de 2026-12-15 e a regra de paridade: o app mostra o que o web
mostra, com o mesmo conteúdo. Os cenários cobrem cada elemento novo do desenho web no app, só de
leitura, sem cálculo próprio.

---

## Normas e tema — B-01, B-02

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-01 | a seção de paridade do desenho existe e todo link resolve (`pnpm docs:check`) | eq | unit | — | B-01 | ⬜ |
| S-02 | nenhum texto novo nomeia um motor (`pnpm neutral:check`) | eq | unit | — | B-01 | ⬜ |
| S-03 | o `render-parity.json` tem as categorias, os limiares e as faixas, e os dois clientes leem os mesmos valores | eq | unit | — | B-01 | ⬜ |
| S-04 | cada tipo de nó tem a mesma categoria no web e no app | eq | unit | — | B-02 | ⬜ |
| S-05 | as seis cores passam no contraste sobre a superfície do nó, nos dois temas | fron | unit | — | B-02 | ⬜ |
| S-06 | um tipo de nó desconhecido (servidor mais novo) cai na categoria neutra | err | unit | — | B-02 | ⬜ |
| S-07 | trocar o tema do sistema troca as cores sem reabrir a página | est | widget | — | B-02 | ⬜ |
| S-08 | as chaves ARB novas existem nos dois idiomas, e o `i18n:check` passa | eq | unit | — | B-01, B-02 | ⬜ |

## O desenho — B-03…B-07

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-09 | o nó de sessão tem a faixa e o ícone na cor de agente, o tipo e o nome | eq | widget | — | B-03 | ⬜ |
| S-10 | cada uma das seis categorias desenha a sua cor | eq | widget | — | B-03 | ⬜ |
| S-11 | a descrição de uma linha aparece inteira; a de cinco linhas, só as duas primeiras com reticências | fron | widget | — | B-03 | ⬜ |
| S-12 | um nó sem descrição não deixa espaço vazio | fron | widget | — | B-03 | ⬜ |
| S-13 | a folha do nó mostra a descrição inteira, até 2 000 caracteres, com rolagem | fron | widget | — | B-03 | ⬜ |
| S-14 | o nó com dois erros tem a borda, o ícone e a contagem | eq | widget | — | B-03 | ⬜ |
| S-15 | o `Semantics` do nó diz o nome, o tipo, o estado e os erros | eq | widget | — | B-03 | ⬜ |
| S-16 | o nó na escala de fonte do sistema em 200 % não corta o nome | fron | widget | — | B-03 | ⬜ |
| S-17 | o nó de uma execução mantém o estado (cor e palavra) por cima da categoria | eq | widget | — | B-03 | ⬜ |
| S-18 | um grafo com `sketch: true` mostra a faixa do esboço e os nós quebrados marcados | eq | widget | — | B-04 | ⬜ |
| S-19 | um grafo sem `sketch` (servidor antigo) desenha como antes | fron | unit | — | B-04 | ⬜ |
| S-20 | a faixa do esboço diz que a correção é no web | eq | widget | — | B-04 | ⬜ |
| S-21 | a versão sem desenho (texto que nem é YAML) mostra o aviso, sem quebrar a página | err | widget | — | B-04 | ⬜ |
| S-22 | `direction: right` põe as alças à direita e à esquerda | eq | widget | — | B-05 | ⬜ |
| S-23 | sem `direction`, as alças ficam embaixo e em cima, como hoje | fron | widget | — | B-05 | ⬜ |
| S-24 | o enquadramento inicial de um workflow horizontal mostra o eixo maior inteiro | eq | widget | — | B-05 | ⬜ |
| S-25 | um `direction` desconhecido cai no vertical | err | unit | — | B-05 | ⬜ |
| S-26 | as notas aparecem atrás dos nós, na posição do grafo | eq | widget | — | B-06 | ⬜ |
| S-27 | uma nota longa corta em 6 linhas, e o toque abre a folha com o texto inteiro | fron | widget | — | B-06 | ⬜ |
| S-28 | um grafo sem `notes` não desenha nenhuma | fron | unit | — | B-06 | ⬜ |
| S-29 | uma nota sobre um nó não rouba o toque do nó | conc | widget | — | B-06 | ⬜ |
| S-30 | 50 notas desenham sem cair abaixo de 60 quadros no teste de desempenho do widget | fron | widget | — | B-06 | ⬜ |
| S-31 | a legenda tem as seis categorias, traduzidas, além dos estados | eq | widget | — | B-07 | ⬜ |
| S-32 | a legenda recolhe e abre, e a escolha fica enquanto a página está aberta | est | widget | — | B-07 | ⬜ |
| S-33 | a legenda passa no teste de acessibilidade (rótulo e tamanho de toque) | eq | widget | — | B-07 | ⬜ |
| S-34 | o mapeador do grafo lê `sketch`, `direction` e `notes` | eq | unit | — | B-04…B-06 | ⬜ |
| S-35 | o mapeador ignora um campo desconhecido do grafo (servidor mais novo) | err | unit | — | B-04…B-06 | ⬜ |
| S-36 | o log `debug` da leitura do grafo leva a contagem de nós e notas, nunca o texto | eq | unit | — | B-04…B-06 | ⬜ |
| S-37 | uma execução ao vivo continua atualizando os estados com o nó redesenhado | est | widget | — | B-03 | ⬜ |
| S-38 | o grafo lido duas vezes desenha igual | idem | unit | — | B-04…B-06 | ⬜ |

## Navegação e camadas — B-08…B-11

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-39 | na escala 0,6 o nó é completo, e em 0,59 só ícone e nome | fron | widget | — | B-08 | ⬜ |
| S-40 | na escala 0,35 o nó tem ícone e nome, e em 0,34 só a faixa com o nome | fron | widget | — | B-08 | ⬜ |
| S-41 | o grupo resumido mostra a contagem | eq | widget | — | B-08 | ⬜ |
| S-42 | o nó resumido mantém o `Semantics` completo | eq | widget | — | B-08 | ⬜ |
| S-43 | a pinça para fora e para dentro troca a forma nos limiares, sem piscar | est | widget | — | B-08 | ⬜ |
| S-44 | a busca acha pelo nome, pelo rótulo e pela descrição, sem caixa nem acento | eq | unit | — | B-09 | ⬜ |
| S-45 | a busca sem resultado diz "nenhum passo" | fron | widget | — | B-09 | ⬜ |
| S-46 | tocar num resultado enquadra o nó e abre a folha | est | widget | — | B-09 | ⬜ |
| S-47 | a busca não acha notas | eq | unit | — | B-09 | ⬜ |
| S-48 | as regras de busca dão os mesmos resultados do web para o mesmo conjunto de casos | eq | unit | — | B-09 | ⬜ |
| S-49 | a camada "onde mais falha" pinta os nós nas três faixas, com a legenda | eq | widget | — | B-10 | ⬜ |
| S-50 | as faixas nas fronteiras (0 %, 10 %, 10,1 %, 30 %, 30,1 %) iguais às do web | fron | unit | — | B-10 | ⬜ |
| S-51 | um passo sem histórico fica neutro, com "sem dados" | fron | widget | — | B-10 | ⬜ |
| S-52 | a folha do nó mostra a taxa, a duração, o custo e a última falha | eq | widget | — | B-10 | ⬜ |
| S-53 | o erro ao buscar as estatísticas mostra a mensagem e desliga a camada | err | widget | — | B-10 | ⬜ |
| S-54 | ligar a camada duas vezes busca uma vez (cache do provider) | idem | unit | — | B-10 | ⬜ |
| S-55 | o log `debug` do datasource leva o workflow e a contagem | eq | unit | — | B-10 | ⬜ |
| S-56 | sair da página no meio da busca não atualiza um widget desmontado | conc | widget | — | B-10 | ⬜ |
| S-72 | a folha do nó de um passo que rodou com dois agentes mostra a divisão por agente (nome, modelo e esforço), como o tooltip do web; com um agente só, nenhuma divisão ([D-11](decisions.md#f2--navegação-e-camadas)) | eq | widget | — | B-10 | ⬜ |
| S-57 | a linha do tempo mostra uma barra por passo, na cor do estado, com a espera em hachura | eq | widget | — | B-11 | ⬜ |
| S-58 | 200 linhas mostram tudo; 201 agrupam por passo | fron | unit | — | B-11 | ⬜ |
| S-59 | "expandir" um grupo mostra os itens, e a rolagem segue fluida (lista preguiçosa) | est | widget | — | B-11 | ⬜ |
| S-60 | a execução em curso faz a barra do passo rodando crescer a cada evento do watch | est | widget | — | B-11 | ⬜ |
| S-61 | um passo parado sem fim desenha até a parada | fron | unit | — | B-11 | ⬜ |
| S-62 | a pinça horizontal tem limites, e o toque duplo volta ao enquadramento | fron | widget | — | B-11 | ⬜ |
| S-63 | cada linha tem `Semantics` com o passo, o estado e a duração | eq | widget | — | B-11 | ⬜ |
| S-64 | um evento do watch fora de ordem não encolhe uma barra | conc | unit | — | B-11 | ⬜ |
| S-65 | a mesma execução aberta duas vezes dá a mesma linha do tempo | idem | unit | — | B-11 | ⬜ |
| S-66 | as chaves ARB novas existem nos dois idiomas | eq | unit | — | B-08…B-11 | ⬜ |

## E2E e portões — B-12, B-13

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-67 | no app: o nó com cor e descrição, e o esboço de uma versão com erro | eq | e2e | — | B-12 | ⬜ |
| S-68 | no app: um workflow horizontal com uma nota, e o zoom afastado resumindo os nós | eq | e2e | — | B-12 | ⬜ |
| S-69 | no app: buscar um passo, e a camada "onde mais falha" | est | e2e | — | B-12 | ⬜ |
| S-70 | no app: a linha do tempo de uma execução com lote, crescendo ao vivo | est | e2e | — | B-12 | ⬜ |
| S-71 | `pnpm verify:full` e `pnpm test:e2e:mobile` saem com 0 | eq | e2e | — | B-13 | ⬜ |

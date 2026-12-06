# Plano 36 — Decisões em aberto e gaps

Toda decisão que este plano ainda não tomou, e todo gap que impede tomá-la. Existe para
**facilitar a decisão** — e para que nenhuma seja tomada por omissão, que é como um plano acaba
construído sobre uma resposta que ninguém deu.

Plano: [README.md](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Estado:** 🔲 aberta · 🔄 em análise · ✅ decidida · ⛔ travada por terceiro

Decisão em aberto **não** impede planejar; impede **começar a fase** que depende dela.

As decididas no planejamento (2026-12-06) seguem a recomendação da
[proposta](../../discovery/02-workflow-de-sessoes.md) quando ela tem uma; as que a proposta não fez
foram decididas pelo que o código e as normas de hoje já pedem, com o motivo escrito. Ficam
abertas as que dependem de medida, de licença ou de um comportamento que o usuário vê e a proposta
não fixou.

---

## F0 — Normas, ADR e contrato

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-01 | Quem é a fonte da verdade no editor: o texto ou um modelo do canvas? | — | B-10, B-11 | 2026-12-06, no planejamento: **o texto**. O canvas edita o `Document` da lib `yaml` sobre o texto do Monaco; não existe modelo do canvas que se serialize. Segue o princípio 3 e o §16.2 da proposta ("sincronizado nos dois sentidos sobre o `Document` da lib `yaml`, o que preserva comentários e ordem") | ✅ |
| D-02 | Biblioteca de layout: `elkjs` ou `@dagrejs/dagre`? | a licença do `elkjs` é **EPL-2.0**: falta o aceite para a distribuição ([plano 19](../19-distribution/README.md)) e o aviso de licença no pacote. O `dagre` é MIT, mas trata grupos (nó composto) com menos cuidado: falta medir os grupos `foreach`/`repeat` com laço de correção dentro | B-01, B-06 | — *(recomendação: `elkjs`, como a proposta D-07, se a EPL-2.0 for aceita; senão `dagre`, com os grupos desenhados como moldura em volta dos filhos)* | 🔲 |
| D-03 | Onde o layout é calculado: no backend, uma vez, ou em cada cliente? | — | B-05, B-06, B-27 | 2026-12-06, no planejamento: **no backend**, junto da projeção do grafo, e servido com as posições. Uma implementação só para o editor, o painel e o app: o app não roda a biblioteca sem um WebView, e a mesma projeção em TypeScript e em Dart seria duplicação que diverge. O custo é a latência de um pedido por validação, que o debounce absorve (R-04) | ✅ |
| D-04 | Monaco: trazer o `monaco-yaml` (completar e explicar pelo JSON Schema) ou só os marcadores de erro vindos do backend, com o completar pelo catálogo? | o tamanho que o `monaco-yaml` e o worker dele somam ao chunk do Monaco, e se o worker cabe no carregador de hoje ([engine-loader.ts](../../../web/src/features/editor/lib/engine-loader.ts)). Medir com o `editor-bundle` | B-14 | — *(recomendação: marcadores sempre do backend — uma validação só —, e o `monaco-yaml` só para completar e explicar, se couber no orçamento do chunk; senão, completar pelo catálogo da B-07)* | 🔲 |
| D-05 | Biblioteca do canvas no web | — | B-01, B-09 | 2026-12-06, no planejamento: **React Flow (`@xyflow/react`, MIT)**, como a proposta D-07 recomenda, atrás de `import()` | ✅ |
| D-06 | De onde vêm o formulário do nó, a paleta e a ajuda de cada campo | — | B-07, B-15, B-16 | 2026-12-06, no planejamento: de um **catálogo de ações servido pelo backend** (`GET /workflow-actions`), derivado do mesmo JSON Schema que valida o `workflow@1` (plano 32). O web não conhece ação nenhuma pelo nome; ação nova aparece no editor sem tela nova. Rótulo e ajuda são `messageKey` (regra 2 do AGENTS.md) | ✅ |

## F1 — Canvas

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-07 | Teto do grafo desenhável e prazo do layout | quanto o layout escolhido na D-02 leva para 50, 200 e 500 passos com grupos e laços, na máquina de referência do projeto | B-06 (só os números) | — *(recomendação: medir na B-06, fixar o teto em passos e o prazo do layout como constantes com teste de fronteira; acima do teto, o desenho recolhe os grupos e a lista acessível vira a vista principal)* | 🔲 |
| D-08 | Identidade de um nó | — | B-05 | 2026-12-06, no planejamento: **o nome do passo**, único no workflow inteiro (a validação semântica do plano 32 garante); gatilho e terminais têm ids reservados (`$trigger`, `$end`, `$fail`), que o formato não aceita como nome de passo | ✅ |

## F2 — YAML sincronizado

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-09 | Um desfazer para os dois lados, ou um por lado? | — | B-10 | 2026-12-06, no planejamento: **um só**, o do Monaco. Cada operação do canvas é aplicada como **uma** edição do modelo de texto, e Ctrl+Z desfaz o gesto inteiro, de qualquer lado. Dois históricos divergiriam no primeiro gesto misto | ✅ |
| D-10 | Renomear um passo atualiza as referências a ele? Remover um passo referenciado faz o quê? | — | B-11 | 2026-12-06, no planejamento: **renomear atualiza** todo `next`, `goto`, `onError`, `onExhausted` e caminho de template `steps.<nome>.…`, na mesma edição. **Remover pede confirmação listando as referências**, remove o passo e deixa as referências como erro de validação marcado — nunca religa sozinho, porque o lugar certo para ir é decisão de quem escreve | ✅ |

## F3 — Ferramentas do editor

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-11 | O que oferecer no conflito de gravação (`412 WORKFLOW_CHANGED` do `If-Match`, [32 · D-03](../32-workflow-engine/decisions.md)) | — | B-18 | 2026-12-06, no planejamento: o **diff** entre o texto local e a versão salva depois, com três saídas: **salvar o meu por cima** (vira a versão seguinte, depois de ver o diff), **descartar o meu e abrir a salva**, **copiar o meu para um workflow novo**. Nunca mescla sozinho | ✅ |
| D-12 | No dry-run, o que fazer numa condição que depende da saída de um passo que não rodou (a saída de uma sessão, o resultado de uma verificação) | a proposta (§16.2) diz "mostra o caminho que o fluxo faria", sem dizer de onde vem a saída que ninguém produziu | B-20, B-21 | — *(recomendação: usar o `example` do esquema de saída quando o workflow o declara; sem ele, o dry-run **para na condição** e pergunta, no painel, qual ramo seguir, com "seguir sempre o primeiro" para quem só quer ver os prompts)* | 🔲 |
| D-13 | O dry-run roda o texto ainda não salvo? | — | B-20 | 2026-12-06, no planejamento: **sim** — o pedido leva o texto (`yaml`) ou uma versão (`version`). "Testar" serve para antes de salvar, que é quando se testa | ✅ |

## F4 — Fluxo com o estado da execução

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-14 | Quem cruza o registro da execução com o grafo, e como o desenho se atualiza ao vivo | — | B-22, B-23, B-27 | 2026-12-06, no planejamento: **o backend** (`run-overlay`, função pura do domínio), servido em `GET /workflow-runs/:id/graph`. Os eventos `workflow.*` do plano 32 disparam um novo pedido, com debounce e descarte de resposta velha. Uma regra só para web e app, e nenhum estado de execução calculado no cliente | ✅ |
| D-15 | Como o estado de um nó se mostra | — | B-23, B-28 | 2026-12-06, no planejamento: **cor, ícone e texto**, sempre os três (a regra de estado vivo do [web/03](../../architecture/web/03-ui-system.md)); "em andamento" pulsa só sem `prefers-reduced-motion`. Os seis estados da proposta §16.4: concluído, em andamento, esperando humano, falhou, pulado, não executado | ✅ |

## F5 — Fluxo no app

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-16 | Como o app desenha: nativo, com as posições do backend, ou o React Flow num WebView (como o Mermaid da [ADR-024](../../architecture/shared/00-decisions.md#adr-024--o-app-desenha-mermaid-num-webview-fora-da-tela-sem-rede-e-sem-navegação))? | — | B-28 | 2026-12-06, no planejamento: **nativo** — `CustomPainter` para as arestas (com os pontos de dobra do layout) e widgets posicionados para os nós, dentro de um `InteractiveViewer`. Com as posições prontas (D-03), não há o que um WebView resolva, e nó nativo é tocável e tem `Semantics` sem ponte | ✅ |

## F6 — E2E

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| — | nenhuma decisão em aberto: os cenários de execução usam o SDK falso e os cenários de `e2e/scenarios/` que os planos 32 e 34 criarem | — | — | — | — |

---

## Ao decidir

1. A linha **não é apagada**: vira ✅, com a data, a escolha e o efeito em **Resultado**.
2. Decidir atualiza o documento normativo — a ADR da B-01 para D-02 e D-04, o
   [web/03](../../architecture/web/03-ui-system.md) para D-12 — na mesma entrega.
3. Decisão que muda o que outra fase faz vai também para o [progress.md](progress.md).

# Plano 43 — Decisões em aberto e gaps

Toda decisão que este plano ainda não tomou, e todo gap que impede tomá-la. Existe para
**facilitar a decisão** — e para que nenhuma seja tomada por omissão.

Plano: [README.md](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Estado:** 🔲 aberta · 🔄 em análise · ✅ decidida · ⛔ travada por terceiro

Decisão em aberto **não** impede planejar; impede **começar a fase** que depende dela.

O usuário pede que os planos sejam executados sem intervenção, com as melhores decisões (a regra de
execução autônoma). Todas foram tomadas no planejamento, em 2026-12-15, com o motivo escrito.

---

## F0 — Normas e tema

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-01 | As cores de categoria no app | o web tem os tokens `--flow-*` em CSS; o app usa o `ColorScheme` do Material 3 | B-02 | 2026-12-15: uma `ThemeExtension` **`FlowColors`** com as seis categorias (agente, pessoas, controle, avisos, fim e falha), derivadas do `ColorScheme` nos dois temas com a mesma regra do web (o matiz do primário e as cores de estado). Um teste de contraste confere cada cor sobre a superfície do nó, nos dois temas. A categoria de cada tipo de nó é a mesma do `categoryOf` do web, e o mapa vai para o `render-parity.json` | ✅ |
| D-02 | O mapa de paridade do desenho | a paridade de conversa tem o seu; a do desenho, não | B-01 | 2026-12-15: uma seção em [mobile/04](../../architecture/mobile/04-ui.md) com a tabela: cada elemento do desenho web (nó, faixa, tipo, descrição, erro, nota, legenda, minimapa, busca, camada, linha do tempo) e o equivalente no app, ou "fora, por quê". O minimapa fica fora: numa tela de celular, o enquadramento e a busca fazem o papel dele | ✅ |

## F1 — O desenho

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-03 | O esboço no app | o app só desenha versões salvas, e uma versão com erro de esquema não tinha desenho | B-04 | 2026-12-15: o backend já manda o esboço da versão salva com `sketch: true` (39 · F4). O app desenha o esboço com a faixa "Desenho aproximado: o texto tem erros", e os nós com erro levam a marca e a contagem na folha do nó. A correção é no web, e a faixa diz isso | ✅ |
| D-04 | A direção no app | o pintor desenha as dobras que o backend calcula | B-05 | 2026-12-15: o layout já vem pronto na direção do workflow, e o pintor usa as dobras do backend. O app só ajusta as alças (de onde a ligação sai e onde entra) pelo `direction` do grafo, e o enquadramento inicial pelo eixo maior | ✅ |
| D-05 | As notas no app | — | B-06 | 2026-12-15: as notas são desenhadas como cartões, na cor de nota, atrás dos nós, com o texto cortado em 6 linhas. Um toque abre a folha com o texto inteiro, e a busca de passo não as encontra (como no web) | ✅ |

## F2 — Navegação e camadas

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-06 | O zoom semântico no app | o `InteractiveViewer` tem escala própria | B-08 | 2026-12-15: os mesmos limiares do web (0,6 e 0,35), lidos da escala do `TransformationController`, e a mesma constante, duplicada por ponta com o teste que confere os valores do `render-parity.json` | ✅ |
| D-07 | A busca no app | — | B-09 | 2026-12-15: um botão de busca na barra da página do desenho abre a `SearchBar` do Material. Os resultados aparecem numa lista; tocar num resultado anima o enquadramento até o nó e abre a folha dele. As regras de busca são as do web (nome, rótulo, descrição, sem caixa nem acento) | ✅ |
| D-08 | Onde mais falha no app | — | B-10 | 2026-12-15: um botão na barra da página do workflow liga a camada, pelo mesmo `GET /workflows/:id/step-stats` do plano 42, com as mesmas três faixas e a legenda. A folha do nó mostra a taxa, a duração média, o custo médio e a última falha. **Ajustada pela D-11 (2026-12-17):** e a divisão por agente, quando houver mais de um | ✅ |
| D-09 | A linha do tempo no app | — | B-11 | 2026-12-15: uma aba **Linha do tempo** na página da execução, desenhada com `CustomPaint` numa lista preguiçosa, sem pacote novo. Uma linha por passo e item, a barra do início ao fim, a espera em hachura e a cor do estado. Rola na vertical, e o zoom horizontal é por pinça. Acima de 200 linhas, agrupa por passo. Cada linha tem `Semantics` com o passo, o estado e a duração | ✅ |
| D-11 | Ajuste ao trabalho feito **sem plano** em 2026-12-17: as estatísticas por agente e o que o app não ganha | — | B-10 | 2026-12-17, ajuste ao trabalho feito sem plano no mesmo dia ([ADR-034](../../architecture/shared/00-decisions.md#adr-034--agente-modelo-e-esforço-andam-juntos-e-o-padrão-é-o-configurado-do-agente)): o plano 42 passou a gravar o agente efetivo de cada passo e a dividir as estatísticas por agente ([42 · D-16](../42-workflow-data-test-run/decisions.md#f0--normas-e-contrato)). Pela paridade, a folha do nó no app mostra os números de todas e, quando o passo rodou com mais de um agente, a divisão por agente (o nome do agente, o modelo e o esforço), como o tooltip do web; a camada pinta pelos números de todas, como no web. O resto do trabalho daquele dia não muda este plano: o app é só de leitura e não escolhe agente num workflow (36 · D-01), o formulário pelo tipo do campo (ADR-035) e a regra da página que não rola (web/03) são do editor web, e os avisos de limite de uso são da conversa, não do desenho. Cenário novo: S-72 | ✅ |

## F3 — E2E

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-10 | Fase sem decisão em aberto | — | — | 2026-12-15: o e2e do app estende `workflow_flow_test.dart`, com os workflows semeados pelo runner | ✅ |

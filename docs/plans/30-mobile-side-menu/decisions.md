# Plano 30 — Decisões em aberto e gaps

Toda decisão que este plano ainda não tomou, e todo gap que impede tomá-la. Existe para
**facilitar a decisão** — e para que nenhuma seja tomada por omissão, que é como um plano acaba
construído sobre uma resposta que ninguém deu.

Plano: [README.md](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Estado:** 🔲 aberta · 🔄 em análise · ✅ decidida · ⛔ travada por terceiro

Decisão em aberto **não** impede planejar; impede **começar a fase** que depende dela.

---

## F0 — Menu

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-01 | Onde fica o botão que abre o menu, numa tela que também tem "voltar" | o `leading` era só do "voltar" ([10 · D-26](../10-mobile-chat-layout/decisions.md#f7f9--pastas-e-sessões-no-app)) | B-01 | **2026-11-30 — no começo da barra, depois do "voltar"**, tomada pelo agente. O pedido é um menu **à esquerda**, e um ☰ na direita abrindo um painel na esquerda é o contrário do que se lê. O "voltar" fica: a D-26 segue valendo (a borda é o voltar do Android, e o iOS não tem outro). Os dois juntos ocupam 104 dp, menos que os três ícones de antes | ✅ |
| D-02 | O painel de sessões da pasta e o `⋯` da sessão viram um menu ou dois | a tela tinha um `drawer` (sessões) e uma folha (`⋯`) | B-04 | **2026-11-30 — um menu só**, tomada pelo agente: as sessões da pasta em cima, como eram, e as ações do `⋯` embaixo, depois de um divisor. Um botão por tela é o que o pedido quer; o selo de "outra sessão esperando" passa ao ☰ | ✅ |
| D-03 | Os chips do título da sessão (MCP e estado) vão para o menu | o pedido fala dos "botões" do topo | B-04 | **2026-11-30 — ficam no título**, tomada pelo agente: dizem como a sessão está e precisam ficar à vista; não são ações. O que liberou espaço foram os três ícones | ✅ |
| D-04 | Que telas ganham o menu | o pedido trouxe três capturas: Pastas, pasta, sessão | B-02…B-05 | **2026-11-30 — Pastas, pasta, sessão e rascunho**, tomada pelo agente: o rascunho é a mesma tela da sessão antes do primeiro prompt, e tinha o mesmo `⋯`. As telas secundárias (servidor, diagnóstico, logs, regras, leitor) têm uma ou duas ações e ficam como estão | ✅ |
| D-05 | Como um item fecha o menu | o painel de sessões fechava com `Navigator.pop`, que no segundo toque tira a tela | B-01 | **2026-11-30 — pelo `Scaffold` (`closeDrawer`), uma vez por abertura**, tomada pelo agente: o `Scaffold` diz que o menu está aberto enquanto ele desliza para fora, então o próprio `SideMenu` lembra que um item já o fechou, e o toque que chega depois não faz nada (S-07, R-01). O teste do S-07 pegou a primeira versão, que só olhava o `isDrawerOpen` | ✅ |

## F1 — E2e

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-06 | O que falta da F1 depois de 2026-11-30, e se o trabalho feito **sem plano** em 2026-12-17 muda o plano | a F1 ficou 🔲 desde o fechamento da F0, mas os e2e do app rodaram verdes muitas vezes depois | B-06, B-07 | 2026-12-17, na conferência dos planos não executados depois do trabalho sem plano do dia: **a B-06 já está entregue** — o robô `mobile/integration_test/support/side_menu_robot.dart` (`fromTheSideMenu`) nasceu no commit da F0 (671e9efc, 2026-11-30) e é usado por oito e2e do app (pastas, diagnóstico, servidor, fatia vertical, caixa de decisões e os de workflow); o `folders_test.dart` cobre o S-19 (as sessões da pasta, a nova sessão e o ☰ aceso pela pergunta da outra) e o `diagnostics_test.dart` e o `connection_test.dart` o S-20; o e2e do app passou inteiro com eles (67/67 no fechamento do plano 41, 2026-12-17). O trabalho sem plano do dia (ADR-033, ADR-034, ADR-035, a regra 15 e a página que não rola, os avisos de limite de uso) é do backend e do web, e não toca o menu lateral do app. **Falta só a B-07**: um `pnpm verify:full` e um `pnpm test:e2e:mobile` verdes, com o marco "Plano 30 … concluído" no progresso geral | ✅ |

---

## Ao decidir

1. Marque a linha com ✅ e preencha **Resultado**: a data, a escolha e o que ela muda.
2. Atualize o documento normativo correspondente — ou abra uma
   [ADR](../../architecture/shared/00-decisions.md), quando a decisão muda uma escolha de
   arquitetura. Decisão registrada só aqui é decisão que o resto do repositório não conhece.
3. Rode `pnpm plan progress`: o contador desta tabela sai daqui, no
   [progresso do plano](progress.md) e no [progresso geral](../progress.md).
4. Decisão que **bloqueia** fase sai da tabela de bloqueios do
   [progresso geral](../progress.md) no mesmo momento.

## Convenções

- `D-nn` é sequencial **no plano inteiro** e nunca é reaproveitado — decisão descartada mantém
  o número, com o motivo em **Resultado**.
- Fase sem decisão em aberto **diz isso**, com uma linha própria. Silêncio não é ausência.
- Decisão descoberta durante a execução entra aqui; a mudança que ela causou no plano vai para o
  [progresso](progress.md). Uma é a escolha, a outra é o efeito.

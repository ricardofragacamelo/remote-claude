# Plano 41 — Decisões em aberto e gaps

Toda decisão que este plano ainda não tomou, e todo gap que impede tomá-la. Existe para
**facilitar a decisão** — e para que nenhuma seja tomada por omissão.

Plano: [README.md](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Estado:** 🔲 aberta · 🔄 em análise · ✅ decidida · ⛔ travada por terceiro

Decisão em aberto **não** impede planejar; impede **começar a fase** que depende dela.

O usuário pede que os planos sejam executados sem intervenção, com as melhores decisões (a regra de
execução autônoma). Todas foram tomadas no planejamento, em 2026-12-15, com o motivo escrito.

---

## F0 — Normas e contrato

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-01 | Como as situações novas entram na conversa do 38 | a conversa só existe presa a um workflow, e o turno é só `{ prompt, yaml }` | B-02, B-03 | 2026-12-15: a **conversa** ganha `purpose`: `build` (o de hoje), `create` (sem workflow, para criar descrevendo), `review` (a revisão de uma versão) ou `diagnose` (a falha de uma execução, com `runId`). O **turno** ganha `intent`: `build`, `explain`, `review` ou `describe`, e os campos opcionais `focus` (o nome de um passo) e `attachments` (caminhos). Um pedido pronto é um turno com `intent`, e a conversa aberta é reaproveitada (R-05). A ADR-032 é emendada | ✅ |
| D-02 | O que a resposta do modelo traz além de `reply` e `yaml` | a revisão precisa de achados estruturados | B-02, B-05 | 2026-12-15: o esquema da resposta (`BUILDER_OUTPUT_SCHEMA`) ganha `findings` (opcional): lista de `{ severity: high \| medium \| low, step: nome \| null, text }`, com até 20 itens e texto de até 500 caracteres. O turno do contrato ganha `findings`. Os achados vêm na língua da pessoa, porque o prompt diz o `locale`, como o 38 já faz com `reply` | ✅ |
| D-03 | Os anexos com `@` | o turno não tem anexos; o composer das pastas tem os provedores de menção | B-02, B-04 | 2026-12-15: até **5** anexos por turno, cada um um caminho **relativo à pasta da conversa**, resolvido pelo backend com a política de pastas das sessões. O teto é 64 KiB por arquivo e 192 KiB no total. Ficam fora: arquivo binário, arquivo da lista de sensíveis do explorer e link simbólico que sai da pasta. O conteúdo vai cercado no prompt e marcado como dado, nunca como instrução, e o log leva o caminho e o tamanho, nunca o conteúdo | ✅ |

## F1 — Backend

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-04 | O contexto de cada intenção | o `firstTurn` monta sempre o mesmo | B-03 | 2026-12-15: o contexto do 38 (guia, esquema, catálogo, modelos, perfis, texto com erros) vale para todas as intenções, e cada uma acrescenta a sua instrução. **`explain`**: responder sem proposta (`yaml: null`). **`describe`**: propor o texto com a `description` do topo trocada e nada mais (o backend recusa a proposta se mudar outra coisa e pede outra rodada). **`review`**: achados sem proposta, olhando laços sem teto, custo (modelos e paralelismo), permissões largas, falhas sem tratamento e sessões abertas e nunca fechadas. **`build`**: como hoje. Com **`focus`**, o prompt destaca o passo e o seu trecho do texto | ✅ |
| D-05 | A conversa a partir de uma execução | a falha tem `RunError` e `RunDiagnosis`, e nada passa isso ao assistente | B-06 | 2026-12-15: `purpose: diagnose` com `runId`. Ela só abre para o dono da execução e só para execução falha ou parada com erro. O contexto leva o texto da versão que a execução rodou, o caminho dos passos, o `RunError` (tipo, chave, parâmetros, detalhes) e o `RunDiagnosis` (causa provável, evidências, confiança, sugestão), **sem** o log inteiro. A conversa é do workflow da execução, e a proposta é sobre o texto da versão em edição, não o da execução (o editor avisa quando as duas versões diferem) | ✅ |
| D-06 | Criar descrevendo: onde a proposta vira um workflow | a conversa `create` não tem workflow | B-07, B-12 | 2026-12-15: a conversa `create` pede a pasta e o modelo como as outras e responde com a proposta. "Criar workflow" chama o `POST /workflows` de sempre com o texto (o mesmo caminho de "Colar um texto"), e o editor abre com o workflow novo e a conversa **transferida** para ele (`PATCH` da conversa com o `workflowId`). Nada é criado antes do clique | ✅ |

## F2 — No editor

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-07 | A proposta no desenho: como se compara | a proposta já traz o grafo dela (`proposal.graph`) | B-08 | 2026-12-15: no cliente, por **nome de passo**. O que só está na proposta é **adicionado** (verde), o que só está no texto atual é **removido** (riscado, no lugar onde estava) e o que está nos dois com corpo diferente é **mudado** (âmbar). A comparação do corpo é pelo YAML normalizado do passo. Uma ligação nova é tracejada. O canvas entra no modo "Prévia da proposta", com a legenda e os botões Aplicar e Descartar, e qualquer gesto de edição fica desligado enquanto a prévia está aberta. As cores são os tokens de estado do tema, com o teste de contraste | ✅ |
| D-08 | Os pedidos prontos | — | B-09 | 2026-12-15: quatro botões acima da caixa do assistente, quando a conversa está parada: **Explicar este workflow** (`explain`), **Adicionar verificação de testes** (`build`, com o pedido escrito), **Tratar as falhas** (`build`) e **Revisar o que pode dar errado** (`review`). O texto do pedido é traduzido e aparece na conversa como o pedido da pessoa | ✅ |
| D-09 | O `@` no assistente | o composer das pastas tem `useCompletions` e `mentionProviders` | B-11 | 2026-12-15: o `BuilderComposer` reaproveita o menu de `@` das pastas só com o provedor de **arquivos**, pela busca de arquivos da pasta da conversa. Cada menção vira um chip, que leva aos anexos do turno e respeita o teto de D-03, com o aviso quando passa | ✅ |

## F3 — Fora do editor

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-10 | A revisão antes de ativar | a revisão da ativação mostra validação, linhas sensíveis e o diff | B-13 | 2026-12-15: a revisão da ativação ganha **"Pedir revisão ao assistente"**, opcional e nunca obrigatória. O botão abre (ou reaproveita) a conversa do editor com `intent: review` sobre a versão que vai ser ativada, e os achados aparecem na própria revisão, ao vivo pelo watch do 39, ordenados por gravidade. Cada achado com passo leva ao passo no editor. Ativar continua possível com achados: a decisão é da pessoa | ✅ |
| D-11 | Explicar uma falha: por onde se entra | — | B-14 | 2026-12-15: no painel da execução falha, **"Corrigir com o assistente"**, que abre o editor do workflow com a coluna do assistente numa conversa `diagnose` já com o primeiro turno ("Explique por que falhou e proponha a correção"). No app, a mesma execução ganha **"Abrir no editor"**, que abre a URL do web no navegador | ✅ |
| D-12 | Explicar o workflow: onde a explicação fica | o formato tem `description` no topo, até 500 caracteres | B-15 | 2026-12-15: "Explicar este workflow" (o pedido pronto, e o mesmo item no menu ⋯ da barra) responde com a explicação na conversa e com uma proposta `describe`, que troca só a `description`, cortada em 500 caracteres. Aplicar passa pelo diff de sempre | ✅ |

## F4 — E2E

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-13 | As gravações do SDK falso | as do 38 e do 39 são de `build` | B-16 | 2026-12-15: gravações escritas à mão (`HAND_WRITTEN`) para `explain`, `review` com três achados, `describe`, `diagnose` e uma proposta com um passo adicionado, um mudado e um removido | ✅ |

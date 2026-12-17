# Plano 41 — Decisões em aberto e gaps

Toda decisão que este plano ainda não tomou, e todo gap que impede tomá-la. Existe para
**facilitar a decisão** — e para que nenhuma seja tomada por omissão.

Plano: [README.md](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Estado:** 🔲 aberta · 🔄 em análise · ✅ decidida · ⛔ travada por terceiro

Decisão em aberto **não** impede planejar; impede **começar a fase** que depende dela.

O usuário pede que os planos sejam executados sem intervenção, com as melhores decisões (a regra de
execução autônoma). As treze primeiras foram tomadas no planejamento, em 2026-12-15, com o motivo escrito. As D-14 a D-20
são respostas do usuário, em 2026-12-16, aos gaps achados confrontando o plano com o código; onde
elas mudam uma decisão anterior, a anterior aponta para elas.

---

## F0 — Normas e contrato

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-01 | Como as situações novas entram na conversa do 38 | a conversa só existe presa a um workflow, e o turno é só `{ prompt, yaml }` | B-02, B-03 | 2026-12-15: a **conversa** ganha `purpose`: `build` (o de hoje), `create` (sem workflow, para criar descrevendo), `review` (a revisão de uma versão) ou `diagnose` (a falha de uma execução, com `runId`). O **turno** ganha `intent`: `build`, `explain`, `review` ou `describe`, e os campos opcionais `focus` (o nome de um passo) e `attachments` (caminhos). Um pedido pronto é um turno com `intent`, e a conversa aberta é reaproveitada (R-05). A ADR-032 é emendada | ✅ |
| D-02 | O que a resposta do modelo traz além de `reply` e `yaml` | a revisão precisa de achados estruturados | B-02, B-05 | 2026-12-15: o esquema da resposta (`BUILDER_OUTPUT_SCHEMA`) ganha `findings` (opcional): lista de `{ severity: high \| medium \| low, step: nome \| null, text }`, com até 20 itens e texto de até 500 caracteres. O turno do contrato ganha `findings`. Os achados vêm na língua da pessoa, porque o prompt diz o `locale`, como o 38 já faz com `reply` | ✅ |
| D-03 | Os anexos com `@` | o turno não tem anexos; o composer das pastas tem os provedores de menção | B-02, B-04 | 2026-12-15: até **5** anexos por turno, cada um um caminho **relativo à pasta da conversa**, resolvido pelo backend com a política de pastas das sessões. O teto é 64 KiB por arquivo e 192 KiB no total. Ficam fora: arquivo binário e link simbólico que sai da pasta (segredos: D-14). O conteúdo vai cercado no prompt e marcado como dado, nunca como instrução, e o log leva o caminho e o tamanho, nunca o conteúdo | ✅ |
| D-14 | Anexar um arquivo com segredo | a "lista de sensíveis do explorer" só tem os arquivos de configuração do motor, não o `.env`; e nada impede a sessão, que é somente leitura, de abrir um `.env` sozinha | B-01, B-04 | 2026-12-16, pelo usuário: **não recusar por nome**. Valem só os limites de tamanho, de binário e de pasta. Um `.env` mencionado entra no prompt como qualquer texto, por escolha de quem o mencionou, e a ADR-032 diz isso. O log continua sem o conteúdo | ✅ |

## F1 — Backend

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-04 | O contexto de cada intenção | o `firstTurn` monta sempre o mesmo | B-03 | 2026-12-15: o contexto do 38 (guia, esquema, catálogo, modelos, perfis, texto com erros) vale para todas as intenções, e cada uma acrescenta a sua instrução. **`explain`**: responder sem proposta (`yaml: null`). **`describe`**: propor o texto com a `description` do topo trocada e nada mais (o backend recusa a proposta se mudar outra coisa e pede outra rodada). **`review`**: achados sem proposta, olhando laços sem teto, custo (modelos e paralelismo), permissões largas, falhas sem tratamento e sessões abertas e nunca fechadas. **`build`**: como hoje. Com **`focus`**, o prompt destaca o passo e o seu trecho do texto | ✅ |
| D-05 | A conversa a partir de uma execução | a falha tem `RunError` e `RunDiagnosis`, e nada passa isso ao assistente | B-06 | 2026-12-15: `purpose: diagnose` com `runId`. Ela só abre para o dono da execução e só para execução falha ou parada com erro. O contexto leva o texto da versão que a execução rodou, o caminho dos passos, o `RunError` (tipo, chave, parâmetros, detalhes) e o `RunDiagnosis` (causa provável, evidências, confiança, sugestão), **sem** o log inteiro. A pasta vem da execução (D-18), e a importada fica fora (D-19). A conversa é do workflow da execução, e a proposta é sobre o texto da versão em edição, não o da execução (o editor avisa quando as duas versões diferem) | ✅ |
| D-06 | Criar descrevendo: onde a proposta vira um workflow | a conversa `create` não tem workflow | B-07, B-12 | 2026-12-15: a conversa `create` pede a pasta e o modelo como as outras e responde com a proposta. "Criar workflow" chama o `POST /workflows` de sempre com o texto (o mesmo caminho de "Colar um texto"), e o editor abre com o workflow novo e a conversa **transferida** para ele (`PATCH` da conversa com o `workflowId`). Nada é criado antes do clique | ✅ |
| D-18 | A pasta da conversa `diagnose` | toda conversa exige uma pasta, e a execução pode ter usado várias | B-06, B-14 | 2026-12-16, pelo usuário: **a pasta do passo que falhou**; sem ela, a última que a execução usou. O modelo é o padrão, e a conversa começa sozinha. Sem pasta nenhuma, ou com uma que não é mais permitida, aparece a escolha de pasta e modelo de sempre | ✅ |
| D-19 | Diagnosticar uma execução importada | ela pode não ter workflow nesta instalação, e então não há editor nem texto para corrigir; "Editar e retomar" já não aparece nela | B-06, B-14 | 2026-12-16, pelo usuário: **não oferecer**. O botão não aparece em execução importada, e o backend recusa a conversa | ✅ |

## F2 — No editor

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-07 | A proposta no desenho: como se compara | a proposta já traz o grafo dela (`proposal.graph`) | B-08 | 2026-12-15: no cliente, por **nome de passo**. O que só está na proposta é **adicionado** (verde), o que só está no texto atual é **removido** (riscado, no lugar onde estava) e o que está nos dois com corpo diferente é **mudado** (âmbar). A comparação do corpo é pelo YAML normalizado do passo. Uma ligação nova é tracejada. O canvas entra no modo "Prévia da proposta", com a legenda e os botões Aplicar e Descartar, e qualquer gesto de edição fica desligado enquanto a prévia está aberta. As cores são os tokens de estado do tema, com o teste de contraste | ✅ |
| D-08 | Os pedidos prontos | — | B-09 | 2026-12-15: quatro botões acima da caixa do assistente, quando a conversa está parada: **Explicar este workflow** (`explain`), **Adicionar verificação de testes** (`build`, com o pedido escrito), **Tratar as falhas** (`build`) e **Revisar o que pode dar errado** (`review`). O texto do pedido é traduzido e aparece na conversa como o pedido da pessoa | ✅ |
| D-09 | O `@` no assistente | o composer das pastas tem `useCompletions` e `mentionProviders` | B-11 | 2026-12-15: o `BuilderComposer` reaproveita o menu de `@` das pastas só com o provedor de **arquivos**, pela busca de arquivos da pasta da conversa. Cada menção vira um chip, que leva aos anexos do turno e respeita o teto de D-03, com o aviso quando passa | ✅ |

## F3 — Fora do editor

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-10 | A revisão antes de ativar | a revisão da ativação mostra validação, linhas sensíveis e o diff | B-13 | 2026-12-15: a revisão da ativação ganha **"Pedir revisão ao assistente"**, opcional e nunca obrigatória. O botão abre (ou reaproveita) a conversa do editor com `intent: review` sobre a versão que vai ser ativada, e os achados aparecem na própria revisão, ao vivo pelo watch do 39, ordenados por gravidade. Cada achado com passo leva ao passo no editor. Ativar continua possível com achados: a decisão é da pessoa. Fora do editor: D-16 | ✅ |
| D-11 | Explicar uma falha: por onde se entra | — | B-14 | 2026-12-15: no painel da execução falha, **"Corrigir com o assistente"**, que abre o editor do workflow com a coluna do assistente numa conversa `diagnose` já com o primeiro turno ("Explique por que falhou e proponha a correção"). Depois da correção: D-17. No app, a mesma execução ganha um link para o web (D-20) | ✅ |
| D-12 | Explicar o workflow: onde a explicação fica | o formato tem `description` no topo, até 500 caracteres | B-15 | 2026-12-15: "Explicar este workflow" (o pedido pronto, e o mesmo item no menu ⋯ da barra) responde com a explicação na conversa. A proposta `describe`, que troca só a `description`, cortada em 500 caracteres, vem só quando a pessoa pede (D-15). Aplicar passa pelo diff de sempre | ✅ |
| D-15 | O que o clique em "Explicar" faz | a D-12 falava numa resposta com a proposta junto, e a B-15 em dois turnos seguidos | B-15 | 2026-12-16, pelo usuário: **só explica**. Abaixo da resposta aparece **"Usar como descrição"**, que manda o turno `describe`. Um turno por padrão, e nenhuma proposta para quem só queria entender | ✅ |
| D-16 | A revisão na ativação aberta pela lista | o mesmo diálogo abre pela lista de workflows, onde não há editor, conversa nem pasta | B-13 | 2026-12-16, pelo usuário: **no editor e na lista**. Na lista, o diálogo abre uma conversa `review` própria, pede a pasta (já preenchida com a última usada naquele workflow) e encerra a conversa ao fechar. "Ver no editor" navega ao editor com o passo escolhido | ✅ |
| D-17 | A execução depois da correção | "Editar e retomar" (plano 36) já leva ao editor e volta para retomar na versão nova; o plano não dizia como os dois se relacionam | B-14 | 2026-12-16, pelo usuário: **corrigir e poder retomar**. "Corrigir com o assistente" usa o caminho de "Editar e retomar": depois de aplicar e salvar, o editor oferece voltar e retomar, quando o erro oferece `editAndResume`. Nos outros erros, só corrige | ✅ |
| D-20 | Aonde o link do app leva | a D-11 só dizia "a URL do web" | B-14, B-17 | 2026-12-16, pelo usuário: **ao painel da mesma execução no web**, onde estão o erro, "Corrigir com o assistente" e "Editar e retomar". O rótulo é **"Abrir no web"**, e nenhuma sessão do agente abre só pelo toque | ✅ |

## F4 — E2E

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-13 | As gravações do SDK falso | as do 38 e do 39 são de `build` | B-16 | 2026-12-15: gravações escritas à mão (`HAND_WRITTEN`) para `explain`, `review` com três achados, `describe`, `diagnose` e uma proposta com um passo adicionado, um mudado e um removido | ✅ |

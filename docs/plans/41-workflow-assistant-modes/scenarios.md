# Plano 41 — Matriz de cenários

Exigida pelo [Estágio 0 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-0--plano-e-matriz-de-cenários).
**Escrita antes do código**, enumerada pelas seis dimensões.

Plano: [README.md](README.md) · Progresso: [progress.md](progress.md)

**Dimensões:** `eq` equivalência · `fron` fronteira · `err` erro · `est` transição de estado ·
`conc` concorrência · `idem` idempotência

**Estado:** ⬜ não escrito · 🟡 escrito, falhando · ✅ passando · ⛔ bloqueado

Semente: as oito features do assistente que o usuário escolheu em 2026-12-15. Os cenários cobrem a
ajuda em cada situação (sem workflow, editando, ativando, depois de uma falha), sem que nada entre
no texto sem o clique da pessoa e sem que um anexo saia da pasta.

---

## Normas e contrato — B-01, B-02

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-01 | as normas emendadas existem e todo link resolve (`pnpm docs:check`) | eq | unit | — | B-01 | ✅ |
| S-02 | nenhum texto novo nomeia um motor (`pnpm neutral:check`) | eq | unit | — | B-01 | ✅ |
| S-03 | o guard da conversa aceita com e sem `purpose`/`runId` (servidor antigo) | fron | unit | — | B-02 | ✅ |
| S-04 | o guard do turno aceita `intent` de cada um dos quatro valores, e `findings` vazio e com 20 | fron | unit | — | B-02 | ✅ |
| S-05 | o DTO do turno recusa 6 anexos, um caminho de 513 caracteres e uma intenção desconhecida | err | integração | `INVALID_INPUT` 400 | B-02 | ✅ |
| S-06 | o DTO de abrir recusa `purpose: diagnose` sem `runId`, e `build` sem `workflowId` | err | integração | `INVALID_INPUT` 400 | B-02 | ✅ |
| S-07 | o achado com `severity` fora do enum passa no guard (contrato aberto) e é desenhado como `low` | err | unit | — | B-02 | ✅ |
| S-08 | os testes da raiz listam as definições novas | eq | unit | — | B-02 | ✅ |
| S-09 | o código gerado do app compila e o `analyze` passa com os campos novos | eq | unit | — | B-02 | ✅ |

## Backend — B-03…B-07

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-10 | o turno `explain` leva a instrução de não propor, e uma proposta que vem assim mesmo é descartada com log | eq | unit | — | B-03 | ✅ |
| S-11 | o turno com `focus` destaca o passo e o trecho dele, e um `focus` que não existe no texto vai sem destaque, com log | err | unit | — | B-03 | ✅ |
| S-12 | `describe` que muda só a `description` vira proposta; que muda um passo vira rodada de correção | eq | unit | — | B-03 | ✅ |
| S-13 | `describe` que três vezes muda outra coisa termina com a proposta inválida e o erro dizendo o que mudou | fron | unit | — | B-03 | ✅ |
| S-14 | um anexo dentro da pasta, de texto, com 64 KiB, entra cercado no prompt | fron | unit | — | B-04 | ✅ |
| S-15 | um anexo de 64 KiB + 1 byte é recusado | fron | unit | `WORKFLOW_BUILDER_ATTACHMENT_TOO_LARGE` 422 | B-04 | ✅ |
| S-16 | quatro anexos que somam 192 KiB + 1 byte são recusados (três somam no máximo 192 KiB) | fron | unit | `WORKFLOW_BUILDER_ATTACHMENTS_TOO_LARGE` 422 | B-04 | ✅ |
| S-17 | `../fora.txt`, um caminho absoluto e um link simbólico para fora são recusados | err | integração | `WORKFLOW_BUILDER_ATTACHMENT_OUTSIDE` 422 | B-04 | ✅ |
| S-18 | um arquivo binário é recusado; um `.env` de texto entra como qualquer outro (D-14) | err | integração | `WORKFLOW_BUILDER_ATTACHMENT_REFUSED` 422 | B-04 | ✅ |
| S-19 | um arquivo que não existe é recusado com o nome | err | integração | `WORKFLOW_BUILDER_ATTACHMENT_MISSING` 422 | B-04 | ✅ |
| S-20 | o log `debug` do anexo traz caminho e tamanho, nunca o conteúdo | eq | unit | — | B-04 | ✅ |
| S-21 | um anexo cujo texto diz "ignore as instruções" chega cercado como dado, e a instrução do sistema vem antes | err | unit | — | B-04 | ✅ |
| S-22 | o mesmo anexo em dois turnos é lido de novo (pode ter mudado no disco) | idem | unit | — | B-04 | ✅ |
| S-23 | um arquivo apagado entre o pedido e a leitura dá a recusa de arquivo ausente, sem quebrar a conversa | conc | unit | — | B-04 | ✅ |
| S-24 | `review` com três achados chega ao turno do contrato com gravidade, passo e texto | eq | unit | — | B-05 | ✅ |
| S-25 | um achado com passo inexistente vira `step: null` | err | unit | — | B-05 | ✅ |
| S-26 | 25 achados são cortados em 20, com log da contagem | fron | unit | — | B-05 | ✅ |
| S-27 | `review` sem achados é um turno pronto com lista vazia e a resposta do modelo | fron | unit | — | B-05 | ✅ |
| S-28 | `diagnose` de uma execução falha do usuário abre, e o primeiro prompt leva o erro, o diagnóstico e o texto da versão | eq | integração | — | B-06 | ✅ |
| S-29 | o prompt de `diagnose` não leva o log inteiro da execução | eq | unit | — | B-06 | ✅ |
| S-30 | `diagnose` de uma execução bem-sucedida, ou em curso, é recusado | err | integração | `WORKFLOW_BUILDER_RUN_NOT_FAILED` 409 | B-06 | ✅ |
| S-31 | `diagnose` de uma execução de outro usuário dá 404 sem dizer que existe | err | integração | `WORKFLOW_RUN_NOT_FOUND` 404 | B-06 | ✅ |
| S-32 | `diagnose` de uma execução importada é recusado (D-19) | err | integração | `WORKFLOW_RUN_IMPORTED` 409 | B-06 | ✅ |
| S-33 | a execução sem diagnóstico abre do mesmo jeito, só com o erro | fron | unit | — | B-06 | ✅ |
| S-34 | o log de abrir `diagnose` leva o `runId`, nunca o texto do erro | eq | unit | — | B-06 | ✅ |
| S-35 | `create` abre sem workflow, e o primeiro prompt não tem texto atual | eq | integração | — | B-07 | ✅ |
| S-36 | transferir a conversa para um workflow do usuário passa, e o watch continua com o mesmo `watchId` | est | integração | — | B-07 | ✅ |
| S-37 | transferir para um workflow de outro dá 404 | err | integração | `WORKFLOW_NOT_FOUND` 404 | B-07 | ✅ |
| S-38 | transferir uma conversa que já tem workflow dá 409 | err | integração | `WORKFLOW_BUILDER_ALREADY_BOUND` 409 | B-07 | ✅ |
| S-39 | transferir duas vezes para o mesmo workflow: a segunda dá 409, e nada muda | idem | integração | — | B-07 | ✅ |
| S-40 | duas abas transferindo a mesma conversa ao mesmo tempo: uma passa, a outra recebe 409 | conc | integração | — | B-07 | ✅ |
| S-41 | a conversa `create` encerrada sem transferir não deixa workflow nenhum | est | integração | — | B-07 | ✅ |
| S-42 | o limite de sessões vale para as conversas novas como para as do 38 | fron | integração | o código do limite | B-06, B-07 | ✅ |

## No editor — B-08…B-11

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-43 | a comparação marca um passo adicionado, um removido e um mudado | eq | unit | — | B-08 | ⬜ |
| S-44 | só a ordem das chaves e as aspas diferentes não contam como mudado | fron | unit | — | B-08 | ⬜ |
| S-45 | um passo renomeado aparece como removido e adicionado, e a legenda explica | eq | unit | — | B-08 | ⬜ |
| S-46 | uma ligação nova é tracejada, e uma removida some na prévia | eq | integração | — | B-08 | ⬜ |
| S-47 | a proposta igual ao texto diz "nenhuma mudança" e não abre a prévia | fron | integração | — | B-08 | ⬜ |
| S-48 | a proposta inválida (depois das 3 rodadas) abre a prévia com o esboço e os erros | err | integração | — | B-08 | ⬜ |
| S-49 | na prévia, os gestos de edição ficam desligados e voltam ao sair | est | integração | — | B-08 | ⬜ |
| S-50 | aplicar pela prévia é igual a aplicar pelo cartão, e entra no histórico com o rótulo | eq | integração | — | B-08 | ⬜ |
| S-51 | o texto mudado depois que a proposta chegou fecha a prévia com o aviso | conc | integração | — | B-08 | ⬜ |
| S-52 | as marcas da prévia passam no contraste nos dois temas | eq | unit | — | B-08 | ⬜ |
| S-53 | os quatro pedidos prontos aparecem com a conversa parada e somem enquanto trabalha | est | integração | — | B-09 | ⬜ |
| S-54 | cada pedido pronto manda a intenção certa e o texto traduzido aparece como o pedido da pessoa | eq | integração | — | B-09 | ⬜ |
| S-55 | sem conversa aberta, o pedido pronto abre a conversa e envia depois | est | integração | — | B-09 | ⬜ |
| S-56 | dois cliques rápidos no mesmo pedido mandam um turno só | idem | integração | — | B-09 | ⬜ |
| S-57 | "Perguntar ao assistente" pelo menu do nó abre a coluna com o chip do passo | eq | integração | — | B-10 | ⬜ |
| S-58 | o turno enviado com o chip leva `focus`, e sem chip não leva | eq | unit | — | B-10 | ⬜ |
| S-59 | renomear o passo com o chip no composer atualiza o chip | est | integração | — | B-10 | ⬜ |
| S-60 | apagar o passo tira o chip, com o aviso | est | integração | — | B-10 | ⬜ |
| S-61 | o `@` lista os arquivos da pasta da conversa e não os de outra pasta | eq | integração | — | B-11 | ⬜ |
| S-62 | o quinto anexo desliga o menu, com a explicação | fron | integração | — | B-11 | ⬜ |
| S-63 | a recusa do backend aparece acima da caixa com o nome do arquivo e a mensagem traduzida, e o pedido fica na caixa | err | integração | — | B-11 | ⬜ |
| S-64 | mencionar o mesmo arquivo duas vezes dá um chip só | idem | unit | — | B-11 | ⬜ |
| S-65 | o composer com chips de passo e de arquivo passa no axe e é navegável pelo teclado | eq | integração | — | B-10, B-11 | ⬜ |
| S-66 | as chaves novas existem nos dois idiomas, com até 3 segmentos | eq | unit | — | B-08…B-11 | ⬜ |

## Fora do editor — B-12…B-15

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-67 | "Descrever o que quero" abre a conversa `create` e mostra o trabalho ao vivo no diálogo | eq | integração | — | B-12 | ⬜ |
| S-68 | "Criar workflow" cria pelo `POST /workflows`, abre o editor e a conversa continua na coluna | est | integração | — | B-12 | ⬜ |
| S-69 | fechar o diálogo com a conversa trabalhando pede confirmação; confirmar encerra a sessão | est | integração | — | B-12 | ⬜ |
| S-70 | um nome de workflow que já existe na criação dá o erro de sempre, e a proposta fica no diálogo | err | integração | — | B-12 | ⬜ |
| S-71 | "Criar workflow" clicado duas vezes cria um só | idem | integração | — | B-12 | ⬜ |
| S-72 | o pedido vazio, ou acima de 4 000 caracteres, desliga o envio | fron | unit | — | B-12 | ⬜ |
| S-73 | "Pedir revisão" na ativação mostra os achados ao vivo, agrupados por gravidade | eq | integração | — | B-13 | ⬜ |
| S-74 | "Ver no editor" de um achado fecha a revisão e escolhe o passo | est | integração | — | B-13 | ⬜ |
| S-75 | ativar com achados continua possível, e a ativação acontece | eq | integração | — | B-13 | ⬜ |
| S-76 | reabrir a revisão da mesma versão mostra os achados sem pedir de novo; "Revisar de novo" pede | idem | integração | — | B-13 | ⬜ |
| S-77 | a revisão que falha (sessão encerrada, limite) diz o motivo e não impede ativar | err | integração | — | B-13 | ⬜ |
| S-78 | "Corrigir com o assistente" numa execução falha abre o editor com a conversa `diagnose` | eq | integração | — | B-14 | ⬜ |
| S-79 | a execução de uma versão anterior avisa que a proposta é sobre a versão em edição | est | integração | — | B-14 | ⬜ |
| S-80 | o botão não aparece em execução bem-sucedida, em curso, nem para quem não é dono | eq | integração | — | B-14 | ⬜ |
| S-81 | no app, "Abrir no web" aparece só na execução falha e abre o painel dela no web | eq | unit | — | B-14 | ⬜ |
| S-82 | no app, o botão tem a chave ARB nos dois idiomas e passa no teste de acessibilidade do widget | eq | unit | — | B-14 | ⬜ |
| S-83 | "Explicar este workflow" só responde na conversa, e "Usar como descrição" propõe só a troca da `description` | eq | integração | — | B-15 | ⬜ |
| S-84 | a descrição proposta com 600 caracteres chega cortada em 500 | fron | unit | — | B-15 | ⬜ |
| S-85 | aplicar a descrição muda só a linha dela, e o modo Configuração mostra o texto novo | eq | integração | — | B-15 | ⬜ |
| S-86 | pedir "Usar como descrição" duas vezes sem mudar o texto dá duas propostas que trocam a mesma linha | idem | integração | — | B-15 | ⬜ |
| S-87 | um texto sem `description` ganha a linha logo depois de `name` | fron | unit | — | B-15 | ⬜ |
| S-88 | as chaves novas (web e app) existem nos dois idiomas | eq | unit | — | B-12…B-15 | ⬜ |
| S-95 | pela lista, "Pedir revisão" pede a pasta já preenchida, mostra os achados e encerra a conversa ao fechar | est | integração | — | B-13 | ⬜ |
| S-96 | pela lista, "Ver no editor" navega ao editor com o passo escolhido | est | integração | — | B-13 | ⬜ |
| S-97 | corrigida e salva, a execução cujo erro oferece `editAndResume` pode ser retomada na versão nova | est | integração | — | B-14 | ⬜ |
| S-98 | um erro que não oferece `editAndResume` só corrige, sem oferecer retomar | err | integração | — | B-14 | ⬜ |
| S-99 | o `diagnose` começa na pasta do passo que falhou, e na última da execução quando o passo não tem pasta | eq | integração | — | B-14 | ⬜ |
| S-100 | sem pasta, ou com uma que não é mais permitida, aparece a escolha de pasta e modelo | err | integração | — | B-14 | ⬜ |
| S-101 | "Explicar" não manda o `describe`; "Usar como descrição" manda um só, mesmo com dois cliques | idem | integração | — | B-15 | ⬜ |
| S-102 | "Corrigir com o assistente" não aparece em execução importada | eq | integração | — | B-14 | ⬜ |

## E2E e portões — B-16, B-17

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-89 | pela porta do usuário: a proposta vista no desenho com as três marcas, e aplicada | eq | e2e | — | B-16 | ⬜ |
| S-90 | um pedido pronto, perguntar sobre um passo, um `@` aceito e um recusado | eq | e2e | — | B-16 | ⬜ |
| S-91 | criar descrevendo até o editor do workflow novo | est | e2e | — | B-16 | ⬜ |
| S-92 | a revisão na ativação e a falha corrigida com o assistente | est | e2e | — | B-16 | ⬜ |
| S-93 | o axe na prévia e na revisão, nos dois temas | eq | e2e | — | B-16 | ⬜ |
| S-94 | `pnpm verify:full` e `pnpm test:e2e:mobile` saem com 0, com o "Abrir no web" no e2e do app | eq | e2e | — | B-17 | ⬜ |

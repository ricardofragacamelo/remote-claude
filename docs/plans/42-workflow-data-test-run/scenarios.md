# Plano 42 — Matriz de cenários

Exigida pelo [Estágio 0 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-0--plano-e-matriz-de-cenários).
**Escrita antes do código**, enumerada pelas seis dimensões.

Plano: [README.md](README.md) · Progresso: [progress.md](progress.md)

**Dimensões:** `eq` equivalência · `fron` fronteira · `err` erro · `est` transição de estado ·
`conc` concorrência · `idem` idempotência

**Estado:** ⬜ não escrito · 🟡 escrito, falhando · ✅ passando · ⛔ bloqueado

Semente: as 14 features de dados, teste e execução que o usuário escolheu em 2026-12-15. Os cenários
cobrem o ciclo de escrever, testar, executar e comparar sem sair do editor, sem que o teste execute
algo de verdade e sem que voltar uma versão ative algo sem revisão.

---

## Normas e contrato — B-01, B-02

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-01 | as normas emendadas existem e todo link resolve (`pnpm docs:check`) | eq | unit | — | B-01 | ✅ |
| S-02 | nenhum texto novo nomeia um motor (`pnpm neutral:check`) | eq | unit | — | B-01 | ✅ |
| S-03 | o dry-run sem `from` e sem `failures` dá o mesmo resultado de antes (regressão) | eq | unit | — | B-02 | ✅ |
| S-04 | o guard do resultado aceita com e sem `simulated` (servidor antigo) | fron | unit | — | B-02 | ✅ |
| S-05 | `failures` com 20 nomes passa; com 21, o DTO recusa | fron | integração | `INVALID_INPUT` 400 | B-02 | ✅ |
| S-06 | os guards do escopo, do caso, das estatísticas e da ativação recusam sem os campos obrigatórios | err | unit | — | B-02 | ✅ |
| S-07 | as chaves dos quatro avisos existem nos dois idiomas | eq | unit | — | B-02 | ✅ |
| S-08 | os testes da raiz listam as definições novas, e o código do app compila | eq | unit | — | B-02 | ✅ |
| S-140 | `testCases` é opcional no formato de exportação: um arquivo sem ele é importado sem casos, e com ele os casos voltam (D-17) | eq | unit | — | B-02, B-05 | ✅ |

## Backend — teste — B-03…B-06

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-09 | `from` no terceiro passo começa ali, e as saídas dos dois primeiros vêm dos exemplos | eq | unit | — | B-03 | ✅ |
| S-10 | `from` no primeiro passo é igual a não mandar `from` | fron | unit | — | B-03 | ✅ |
| S-11 | `from` dentro de um `foreach` começa no primeiro item, com o item do exemplo | fron | unit | — | B-03 | ✅ |
| S-12 | `from` num passo que lê uma saída sem exemplo para na pergunta de valor | est | unit | — | B-03 | ✅ |
| S-13 | o valor dado na pergunta entra em `choices` e o teste segue | est | unit | — | B-03 | ✅ |
| S-14 | `from` de um passo inexistente dá 422 com o nome | err | integração | `WORKFLOW_DRY_RUN_UNKNOWN_STEP` 422 | B-03 | ✅ |
| S-15 | `failures` num passo com `onError` segue o ramo de erro | eq | unit | — | B-03 | ✅ |
| S-16 | `failures` num passo com remediação tenta a remediação e, esgotada, segue `onExhausted` | eq | unit | — | B-03 | ✅ |
| S-17 | `failures` num passo sem tratamento termina o caminho em falha | eq | unit | — | B-03 | ✅ |
| S-18 | todo passo que falhou por simulação vem com `simulated: true`, e nenhum outro | eq | unit | — | B-03 | ✅ |
| S-19 | `failures` num passo dentro de um lote falha todos os itens | fron | unit | — | B-03 | ✅ |
| S-20 | `failures` com nome inexistente dá 422 | err | integração | `WORKFLOW_DRY_RUN_UNKNOWN_STEP` 422 | B-03 | ✅ |
| S-21 | uma falha simulada num `repeat` sem teto bate no limite de 2 000 passos e para com o motivo | fron | unit | — | B-03 | ✅ |
| S-22 | o dry-run com `from` e `failures` não cria execução nem sessão | eq | integração | — | B-03 | ✅ |
| S-23 | o escopo de um passo depois de uma sequência lista as saídas de todos os anteriores | eq | unit | — | B-04 | ✅ |
| S-24 | o escopo depois de uma decisão põe em "talvez" os passos de um ramo só | eq | unit | — | B-04 | ✅ |
| S-25 | o escopo dentro de um `foreach` tem o item e o índice; fora dele, não | eq | unit | — | B-04 | ✅ |
| S-26 | o escopo do primeiro passo tem só as entradas e os dados da execução | fron | unit | — | B-04 | ✅ |
| S-27 | o escopo de um texto com erro de esquema sai do esboço | err | unit | — | B-04 | ✅ |
| S-28 | o escopo de um passo inexistente dá 422 | err | integração | `WORKFLOW_SCOPE_UNKNOWN_STEP` 422 | B-04 | ✅ |
| S-29 | o escopo de um texto que nem é YAML dá 422 com o erro de leitura | err | integração | `WORKFLOW_YAML_INVALID` 422 | B-04 | ✅ |
| S-30 | o log do escopo traz o passo e a contagem, nunca o texto | eq | unit | — | B-04 | ✅ |
| S-31 | criar, ler, renomear e apagar um caso, só do dono | eq | integração | — | B-05 | ✅ |
| S-32 | o caso de outro usuário dá 404 sem dizer que existe | err | integração | `WORKFLOW_TEST_CASE_NOT_FOUND` 404 | B-05 | ✅ |
| S-33 | nome repetido no mesmo workflow dá 409; o mesmo nome em outro workflow passa | err | integração | `WORKFLOW_TEST_CASE_NAME_TAKEN` 409 | B-05 | ✅ |
| S-34 | o 50º caso passa e o 51º dá 409 | fron | integração | `WORKFLOW_TEST_CASES_LIMIT` 409 | B-05 | ✅ |
| S-35 | rodar todos devolve, por caso, passou ou o passo onde divergiu | eq | integração | — | B-05 | ✅ |
| S-36 | um caso sem caminho esperado conta como passou se terminar sem pendência | fron | unit | — | B-05 | ✅ |
| S-37 | um caso que pede valor (pendência) conta como "precisa de valor", não como falha | est | unit | — | B-05 | ✅ |
| S-38 | rodar todos duas vezes com o mesmo texto dá o mesmo resultado | idem | integração | — | B-05 | ✅ |
| S-39 | duas abas criando o mesmo nome ao mesmo tempo: uma passa e a outra recebe 409 | conc | integração | — | B-05 | ✅ |
| S-40 | exportar e importar o workflow leva os casos, e um nome que colide ganha sufixo | eq | integração | — | B-05 | ✅ |
| S-41 | sessão aberta e nunca fechada num caminho dá o aviso com a correção | eq | unit | — | B-06 | ✅ |
| S-42 | `repeat` sem `maxIterations` dá o aviso com a correção 10; com `maxIterations`, não ([D-21](decisions.md#f1--backend--teste)) | fron | unit | — | B-06 | ✅ |
| S-43 | um passo que ninguém alcança — o erro de sempre — ganha a correção de apagar; outro erro, não ([D-20](decisions.md#f1--backend--teste)) | fron | unit | — | B-06 | ✅ |
| S-44 | os avisos não mudam `valid`, e ativar com avisos passa | eq | integração | — | B-06 | ✅ |
| S-141 | um `email.send` ou `webhook.call` em `failures` para o teste com a pergunta da remediação; `retry` segue como sucesso e `ignoreAndContinue` marca `skipped` e segue pelo `next` (D-17) | est | unit | — | B-03 | ✅ |
| S-142 | o escopo de um workflow disparado por sessão lista o grupo Disparo (`trigger.session.id`, `trigger.lastMessage`…) com tipo, descrição e exemplo; um agendado não lista campos de sessão (D-17) | eq | unit | — | B-04 | ✅ |
| S-143 | entrega sem tratamento: avisa sem remediação de `deliveryFailed` nem `onError`, e não avisa com uma das duas (D-17) | eq | unit | — | B-06 | ✅ |
| S-144 | conteúdo saindo: `includeContent: true` num webhook avisa, `false` não (D-17) | eq | unit | — | B-06 | ✅ |
| S-145 | agenda frequente demais: um cron a cada 5 minutos não avisa, e a cada 4 avisa (D-17) | fron | unit | — | B-06 | ✅ |
| S-146 | agenda com sessão sem teto: avisa sem limite de custo e de tempo, e não avisa com um dos dois; sem agendamento, não avisa (D-17) | eq | unit | — | B-06 | ✅ |

## Backend — execução e versões — B-07, B-08

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-45 | as estatísticas de 3 execuções (uma falha no passo B) dão a taxa de B em 1/3 | eq | integração | — | B-07 | ✅ |
| S-46 | `runs=1` e `runs=50` passam; `runs=0` e `runs=51` dão 400 | fron | integração | `INVALID_INPUT` 400 | B-07 | ✅ |
| S-47 | execuções em curso e importadas não entram | eq | integração | — | B-07 | ✅ |
| S-48 | um workflow sem execução devolve a lista vazia com 200 | fron | integração | — | B-07 | ✅ |
| S-49 | as estatísticas de outro usuário dão 404 | err | integração | `WORKFLOW_NOT_FOUND` 404 | B-07 | ✅ |
| S-50 | 50 execuções de 30 passos respondem dentro do teto medido, com o índice usado | fron | integração | — | B-07 | ✅ |
| S-51 | um passo renomeado entre versões aparece com o nome de cada versão, sem somar | eq | integração | — | B-07 | ✅ |
| S-135 | o mesmo passo rodado com dois modelos dá os números de todas e duas linhas na divisão por agente; uma execução anterior à coluna entra como agente desconhecido; o agente gravado é o efetivo (escrito, herdado do topo no mesmo motor, ou o padrão configurado) ([D-16](decisions.md#f0--normas-e-contrato)) | eq | integração | — | B-07 | ✅ |
| S-52 | ativar a v3 escreve a linha; desativar fecha a linha | est | integração | — | B-08 | ✅ |
| S-53 | ativar a v4 com a v3 ativa fecha a da v3 e abre a da v4, na mesma transação | est | integração | — | B-08 | ✅ |
| S-54 | o histórico diz que a anterior da v4 é a v3 | eq | integração | — | B-08 | ✅ |
| S-55 | com uma ativação só, `previous` é `null` | fron | integração | — | B-08 | ✅ |
| S-56 | voltar é a ativação de sempre: o `contentHash` errado dá o mesmo 409 de hoje | err | integração | o código da ativação | B-08 | ✅ |
| S-57 | sem migration nova: o histórico de um workflow ativo antes do plano 42 é o que a `0041` já gravou (coberto pelo S-148, [D-23](decisions.md#f2--backend--execução-e-versões)) | eq | integração | — | B-08 | ✅ |
| S-58 | duas abas ativando versões diferentes ao mesmo tempo deixam uma linha aberta só | conc | integração | — | B-08 | ✅ |
| S-59 | ativar duas vezes a mesma versão não duplica a linha | idem | integração | — | B-08 | ✅ |
| S-60 | o log de ativação traz o workflow e as versões, nunca o texto | eq | unit | — | B-08 | ✅ |
| S-147 | as estatísticas com `version=active` contam só a versão ativa, e com `trigger=schedule` só as execuções agendadas; um valor desconhecido é 400 (D-17) | eq | integração | `400` validação | B-07 | ✅ |
| S-148 | `GET /activations` lê o histórico que a `0041` já grava, sem migration nova: ativar, desativar e reativar dão três linhas, na ordem certa (D-17) | est | integração | — | B-08 | ✅ |

## Web — dados e teste — B-09…B-14

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-61 | o painel de dados mostra os grupos do passo escolhido, com tipo e exemplo | eq | integração | — | B-09 | ✅ |
| S-62 | clicar num item com um campo em foco insere a expressão no cursor | eq | integração | — | B-09 | ✅ |
| S-63 | clicar sem campo em foco copia e avisa | eq | integração | — | B-09 | ✅ |
| S-64 | o painel mostra o erro do escopo sem quebrar o inspetor | err | integração | — | B-09 | ✅ |
| S-65 | editar rápido pede o escopo uma vez depois da pausa | conc | unit | — | B-09 | ✅ |
| S-66 | dentro de `{{` no texto, o completar oferece o escopo do passo do cursor | eq | integração | — | B-10 | ✅ |
| S-67 | fora de `{{`, o completar de sempre não muda | eq | integração | — | B-10 | ✅ |
| S-68 | fora de um passo, dentro de `{{`, só as entradas | fron | unit | — | B-10 | ✅ |
| S-69 | o completar nos campos do inspetor insere a expressão inteira, com as chaves | eq | integração | — | B-10 | ✅ |
| S-138 | o "Inserir um valor" do texto longo e as sugestões do `template` listam o escopo do backend (com tipo, descrição e o grupo "Talvez"), no lugar da lista montada no cliente, e não há um segundo inseridor no campo ([D-16](decisions.md#f0--normas-e-contrato)) | eq | integração | — | B-09, B-10 | ✅ |
| S-70 | "Testar a partir daqui" pelo menu do nó roda com `from` | eq | integração | — | B-11 | ✅ |
| S-71 | "Simular falha aqui" põe o passo na lista e o resultado segue o caminho de erro | eq | integração | — | B-11 | ✅ |
| S-72 | a falha simulada tem a marca própria, diferente de uma falha real | eq | integração | — | B-11 | ✅ |
| S-73 | a pergunta de valor aceita o valor e segue | est | integração | — | B-11 | ✅ |
| S-74 | apagar um passo que estava em "Falhar estes passos" tira ele da lista | est | integração | — | B-11 | ✅ |
| S-75 | guardar um caso com o caminho obtido como esperado e rodar todos dá "passou" | eq | integração | — | B-12 | ✅ |
| S-76 | mudar o texto e rodar todos mostra o caso divergindo no passo certo | est | integração | — | B-12 | ✅ |
| S-77 | o nome repetido mostra a mensagem no campo | err | integração | — | B-12 | ✅ |
| S-78 | o 51º caso mostra a mensagem do teto | fron | integração | — | B-12 | ✅ |
| S-79 | renomear e apagar um caso atualizam a lista sem recarregar | est | integração | — | B-12 | ✅ |
| S-80 | "Rodar todos" clicado duas vezes roda uma vez | idem | integração | — | B-12 | ✅ |
| S-81 | a lista de casos vazia ensina a guardar o primeiro | fron | integração | — | B-12 | ✅ |
| S-82 | editar e esperar 2 s grava o rascunho; sem mudança, não grava | fron | unit | — | B-13 | ✅ |
| S-83 | reabrir o editor com rascunho mostra a faixa com Recuperar e Descartar | est | integração | — | B-13 | ✅ |
| S-84 | Recuperar põe o texto do rascunho e entra no histórico; Descartar apaga | est | integração | — | B-13 | ✅ |
| S-85 | rascunho de uma base que não é mais a última avisa e mostra o diff contra a última | conc | integração | — | B-13 | ✅ |
| S-86 | rascunho de 7 dias e 1 minuto é apagado ao abrir | fron | unit | — | B-13 | ✅ |
| S-87 | o 21º rascunho tira o mais velho | fron | unit | — | B-13 | ✅ |
| S-88 | o `localStorage` cheio ou bloqueado loga, avisa uma vez e o editor segue | err | unit | — | B-13 | ✅ |
| S-89 | o rascunho de um usuário não aparece para outro no mesmo navegador | eq | unit | — | B-13 | ✅ |
| S-90 | os avisos aparecem abaixo dos erros, e a barra diz "Válido · 2 avisos" | eq | integração | — | B-14 | ✅ |
| S-91 | Corrigir do laço sem teto põe `maxVisits: 10` e o aviso some | eq | integração | — | B-14 | ✅ |
| S-92 | "Ignorar nesta sessão" esconde o aviso até recarregar | est | integração | — | B-14 | ✅ |

## Web — execução e versões — B-15…B-22

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-93 | Executar aparece com o workflow ativo e salvo; com mudança por salvar, diz por quê | eq | integração | — | B-15 | ✅ |
| S-94 | executar abre o formulário de entradas e, ao iniciar, o editor entra no modo Execução | est | integração | — | B-15 | ✅ |
| S-95 | os estados chegam ao vivo no desenho e no inspetor | eq | integração | — | B-15 | ✅ |
| S-96 | "Voltar a editar" sai do modo, e a execução continua na lista | est | integração | — | B-15 | ✅ |
| S-97 | o pedido de execução recusado (pausa global, limite) mostra o motivo no formulário | err | integração | o código da execução | B-15 | ✅ |
| S-98 | "Iniciar" clicado duas vezes inicia uma execução | idem | integração | — | B-15 | ✅ |
| S-99 | a camada "onde mais falha" pinta os nós nas três faixas, com legenda | eq | integração | — | B-16 | ✅ |
| S-100 | as faixas nas fronteiras: 0 %, 10 %, 10,1 %, 30 % e 30,1 % | fron | unit | — | B-16 | ✅ |
| S-101 | um passo sem histórico fica neutro, com "sem dados" | fron | integração | — | B-16 | ✅ |
| S-102 | a camada desliga no modo Execução e volta ao sair | est | integração | — | B-16 | ✅ |
| S-103 | a estimativa soma os passos do caminho, com mínimo e máximo | eq | unit | — | B-17 | ✅ |
| S-104 | a estimativa conta os passos sem dados e diz quantos | fron | unit | — | B-17 | ✅ |
| S-105 | sem nenhuma execução terminada, a estimativa não aparece e o formulário diz por quê | fron | integração | — | B-17 | ✅ |
| S-106 | um caminho que repete um passo três vezes soma o custo três vezes | eq | unit | — | B-17 | ✅ |
| S-136 | trocar o modelo de um passo (ou o do topo, no mesmo motor) faz a estimativa usar só o histórico do agente novo; sem ele, o passo conta como "sem dados para este agente" ([D-16](decisions.md#f0--normas-e-contrato)) | est | unit | — | B-17 | ✅ |
| S-107 | o painel Permissões mostra a autonomia, as sessões, as pastas e os avisos do texto | eq | integração | — | B-18 | ✅ |
| S-108 | mudar a autonomia no texto atualiza o painel | est | integração | — | B-18 | ✅ |
| S-109 | uma linha do painel leva ao trecho do texto | eq | integração | — | B-18 | ✅ |
| S-110 | sem nada sensível, o painel diz isso | fron | integração | — | B-18 | ✅ |
| S-137 | o painel Permissões diz, por sessão e por responder, o agente, o modelo e o esforço efetivos; vazio mostra o padrão do agente, e uma sessão de outro motor não mostra o modelo do topo ([D-16](decisions.md#f0--normas-e-contrato)) | eq | integração | — | B-18 | ✅ |
| S-111 | comparar a v2 e a v5 mostra o diff do texto e o desenho com as marcas | eq | integração | — | B-19 | ✅ |
| S-112 | comparar uma versão com ela mesma diz "iguais" | fron | integração | — | B-19 | ✅ |
| S-113 | a versão que falha ao carregar mostra o erro na comparação | err | integração | — | B-19 | ✅ |
| S-114 | a revisão da ativação abre no diff contra a ativa e tem a aba Desenho | eq | integração | — | B-20 | ✅ |
| S-115 | a primeira ativação mostra o texto inteiro | fron | integração | — | B-20 | ✅ |
| S-116 | "Voltar à v7" aparece só com anterior | fron | integração | — | B-21 | ✅ |
| S-117 | voltar abre a revisão da v7, e só a confirmação ativa | est | integração | — | B-21 | ✅ |
| S-118 | a versão ativada por outra aba enquanto a revisão estava aberta dá o 409 com a mensagem | conc | integração | — | B-21 | ✅ |
| S-119 | Versões marca os períodos em que cada versão esteve ativa | eq | integração | — | B-21 | ✅ |
| S-120 | a linha do tempo mostra uma barra por passo, do início ao fim, na cor do estado | eq | integração | — | B-22 | ✅ |
| S-121 | a espera de uma decisão tem a textura própria | eq | integração | — | B-22 | ✅ |
| S-122 | 200 linhas mostram tudo; 201 agrupam os itens de lote por passo | fron | unit | — | B-22 | ✅ |
| S-123 | "expandir" um grupo mostra os itens dele | est | integração | — | B-22 | ✅ |
| S-124 | numa execução em curso, a barra do passo rodando cresce ao vivo | est | integração | — | B-22 | ✅ |
| S-125 | um passo sem fim (parado) mostra a barra até a parada | fron | unit | — | B-22 | ✅ |
| S-126 | a tabela equivalente existe para leitores de tela, e o axe passa | eq | integração | — | B-22 | ✅ |
| S-127 | o zoom horizontal tem limites e volta ao enquadrar | fron | unit | — | B-22 | ✅ |
| S-128 | as chaves novas existem nos dois idiomas, com até 3 segmentos | eq | unit | — | B-09…B-22 | ✅ |
| S-149 | Permissões e a revisão da ativação mostram o email (destino, conteúdo), o webhook (rótulo, origem, conteúdo, resposta lida) e o agendamento (cron, fuso, próximas execuções) (D-17) | eq | integração | — | B-18, B-20 | ✅ |
| S-150 | Executar num workflow agendado ou disparado por sessão abre o formulário manual e inicia uma execução manual (D-17) | eq | integração | — | B-15 | ✅ |
| S-151 | os filtros de versão e de gatilho de "onde mais falha" mudam os números e a estimativa (D-17) | est | integração | — | B-16, B-17 | ✅ |

## E2E e portões — B-23, B-24

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-129 | pela porta do usuário: dados e completar, testar a partir de um passo, simular falha | eq | e2e | — | B-23 | ✅ |
| S-130 | dois casos guardados, rodados juntos, um divergindo | est | e2e | — | B-23 | ✅ |
| S-131 | fechar a aba com texto não salvo e recuperar o rascunho | est | e2e | — | B-23 | ✅ |
| S-132 | executar do editor, onde mais falha, estimativa e permissões | eq | e2e | — | B-23 | ✅ |
| S-133 | comparar versões, ativar com diff, voltar à anterior e a linha do tempo, com o axe | est | e2e | — | B-23 | ✅ |
| S-139 | o editor com o modo Execução, a comparação de versões e a linha do tempo abertos não faz a página rolar, no desktop e no celular (`page-never-scrolls`, regra 15) | eq | e2e | — | B-23 | ✅ |
| S-134 | `pnpm verify:full` e `pnpm test:e2e:mobile` saem com 0 | eq | e2e | — | B-24 | ✅ |

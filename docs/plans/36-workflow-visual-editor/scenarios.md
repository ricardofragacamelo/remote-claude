# Plano 36 — Matriz de cenários

Exigida pelo [Estágio 0 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-0--plano-e-matriz-de-cenários).
**Escrita antes do código**, enumerada pelas seis dimensões.

Plano: [README.md](README.md) · Progresso: [progress.md](progress.md)

**Dimensões:** `eq` equivalência · `fron` fronteira · `err` erro · `est` transição de estado ·
`conc` concorrência · `idem` idempotência

**Estado:** ⬜ não escrito · 🟡 escrito, falhando · ✅ passando · ⛔ bloqueado

Semente: o §20 da [proposta](../../discovery/02-workflow-de-sessoes.md) na parte que toca o editor e
o desenho (passo inalcançável, ciclo sem `maxVisits`, edição concorrente, `editAndResume`, a mesma
remediação em duas telas), completado com o que a escolha "o texto é a fonte da verdade" (D-01) e
"o backend projeta e posiciona" (D-03) pedem.

As seis dimensões estão cobertas. A de **idempotência** aqui é estreita de propósito: o editor não
cria nada sozinho — salvar sem mudança, reorganizar duas vezes, aplicar a mesma remediação de duas
telas e pedir o mesmo grafo duas vezes são os casos que existem.

---

## Normas, ADR e contrato — B-01…B-04

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-01 | a ADR do editor visual e as normas emendadas (web/03, mobile/04, backend/03, 05, 04) existem, e todo link novo resolve (`pnpm docs:check`) | eq | unit | — | B-01, B-02 | ✅ |
| S-02 | nenhum texto novo das normas, do catálogo ou das chaves de i18n nomeia um motor ou uma ferramenta de motor; o nó de sessão fala de `{agent}` (`pnpm neutral:check`) | eq | unit | — | B-02 | ✅ |
| S-03 | o guard gerado aceita um `graph` com nós, arestas, grupos e posições dentro dos limites, e recusa nó sem `id`, aresta para nó inexistente no mesmo grafo e posição não numérica | err | unit | `INVALID_INPUT` | B-03 | ✅ |
| S-04 | `graph`, o catálogo de ações, o erro com `line`/`column` e o dry-run saem iguais em TypeScript e Dart (`pnpm contracts:check`); os códigos novos estão no catálogo de erros das três pontas; o teste de contrato da raiz conhece as respostas novas | eq | unit | — | B-03 | ✅ |
| S-05 | uma resposta do `validate` do plano 32 **sem** `graph` (cliente antigo, campo ausente) continua válida pelo guard; o campo é acréscimo, não troca | est | unit | — | B-03 | ✅ |
| S-06 | o primeiro chunk do web não contém `@xyflow/react` nem `yaml`; o `editor-bundle` reprova um build que os puser lá | eq | integration | — | B-04 | ✅ |
| S-07 | abrir o editor de workflow carrega o chunk do canvas uma vez; abrir de novo na mesma página não baixa outra vez; uma falha de rede no chunk mostra "tentar de novo", e tentar de novo tenta | err | integration | `NETWORK_UNREACHABLE` | B-04 | ✅ |

## Projeção do grafo — B-05

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-08 | o exemplo do §6.1 da proposta vira: `$trigger` → `review` → (`notify-ok` \| `send-back`) → `$end`, com a aresta de `review` para `notify-ok` rotulada pela condição e a outra como "senão" | eq | unit | — | B-05 | ✅ |
| S-09 | `next` omitido liga ao passo seguinte da lista; `next: end` liga a `$end`; `next: { fail: "motivo" }` liga a `$fail` com o motivo no rótulo | eq | unit | — | B-05 | ✅ |
| S-10 | um `goto` para trás com `maxVisits: 3` vira uma aresta do tipo `loopBack` com "×3" nos parâmetros do rótulo | eq | unit | — | B-05 | ✅ |
| S-11 | `onError: { goto: x }` e `onExhausted: { goto: y }` viram arestas dos tipos `error` e `exhausted`, distintas de `next` | eq | unit | — | B-05 | ✅ |
| S-12 | uma ação marcada como contêiner no catálogo (`steps` dentro) vira um grupo com os filhos dentro; um grupo dentro de outro vira grupo aninhado | eq | unit | — | B-05 | ✅ |
| S-13 | um passo `decision.request` vira um nó do tipo `human`; um `session.start` vira `session`, com a capacidade do motor (perguntas, planos) nos parâmetros do nó, e não o nome dele | eq | unit | — | B-05 | ✅ |
| S-14 | um workflow com um passo só (o mínimo) vira `$trigger` → passo → `$end` | fron | unit | — | B-05 | ✅ |
| S-15 | um workflow com o máximo de passos do teto (D-07) é projetado; um acima é projetado com os grupos marcados como recolhidos | fron | unit | — | B-05 | ✅ |
| S-16 | um `goto` para um passo que não existe vira uma aresta para um nó-fantasma marcado com o erro, em vez de sumir; um passo inalcançável é desenhado e marcado | err | unit | — | B-05 | ✅ |
| S-17 | um texto que não passa na validação semântica ainda é projetado no que se lê; um texto que não parseia não é projetado (o cliente mantém o último grafo — S-63) | err | unit | — | B-05 | ✅ |
| S-18 | a projeção é pura: o mesmo workflow dá o mesmo grafo, nó por nó e aresta por aresta, em duas chamadas | idem | unit | — | B-05 | ✅ |
| S-19 | o nome de passo `$trigger`, `$end` ou `$fail` é recusado pela validação (os ids reservados da D-08) | err | unit | `WORKFLOW_INVALID` | B-05 | ✅ |

## Layout — B-06

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-20 | sem bloco `layout`, todo nó recebe posição calculada, e as arestas recebem os pontos de dobra; nenhum nó se sobrepõe a outro | eq | integration | — | B-06 | ✅ |
| S-21 | com bloco `layout` para dois nós, esses dois ficam exatamente onde o bloco diz (`source: layout`), e só os outros são calculados (`source: auto`) | eq | integration | — | B-06 | ✅ |
| S-22 | o bloco `layout` com um nome de passo que não existe mais é ignorado, sem erro, e o resto do grafo se posiciona | err | integration | — | B-06 | ✅ |
| S-23 | o layout é determinístico: o mesmo grafo dá as mesmas posições em duas chamadas e em dois processos | idem | integration | — | B-06 | ✅ |
| S-24 | o layout que passa do prazo (D-07) devolve o grafo com posições de reserva (em grade, pela ordem) e o aviso `layoutDegraded`, e loga em `warn`; nunca um `500` | err | integration | — | B-06 | ✅ |
| S-25 | `GET /workflows/:id` e `POST /workflows/validate` trazem o `graph`; uma versão antiga (`GET …/versions/:n`) traz o grafo daquela versão | eq | integration | — | B-06 | ✅ |
| S-26 | dez pedidos de validação simultâneos do mesmo usuário são atendidos sem misturar grafos entre eles | conc | integration | — | B-06 | ✅ |

## Catálogo de ações — B-07

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-27 | `GET /workflow-actions` lista cada ação do esquema `workflow@1`, com os campos, tipos, obrigatórios, valores de enum, se é contêiner, e as chaves de rótulo e ajuda | eq | integration | — | B-07 | ✅ |
| S-28 | uma ação acrescentada ao esquema aparece no catálogo sem mudança no web (teste com um esquema de prova) | est | unit | — | B-07 | ✅ |
| S-29 | toda chave de rótulo e de ajuda do catálogo existe em `en` e `pt-BR` no web (D-17; `pnpm i18n:check`) | eq | unit | — | B-07 | ✅ |
| S-30 | sem sessão autenticada, `GET /workflow-actions` responde `401` | err | integration | `UNAUTHENTICATED` | B-07 | ✅ |

## Tela do editor — B-08

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-31 | "Editar" na lista de workflows abre o editor com o canvas, o texto e o formulário, na disposição do §16.1, com o nome, o estado de ativação e a versão no topo | eq | integration | — | B-08 | ✅ |
| S-32 | os tamanhos dos painéis arrastados sobrevivem a fechar e abrir o editor | est | integration | — | B-08 | ✅ |
| S-33 | sair do editor com mudança não salva pergunta antes (salvar · descartar · ficar); sem mudança, sai sem perguntar | est | integration | — | B-08 (F3) | ✅ |
| S-34 | abrir um workflow que não existe, ou de outro usuário, mostra a tela de erro com o código, e não um editor vazio | err | integration | `WORKFLOW_NOT_FOUND` | B-08 | ✅ |

## Canvas — B-09

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-35 | cada tipo de nó (gatilho, sessão, humano, aviso, espera, grupo, fim, falha) se desenha com a forma, o ícone e o rótulo traduzido dele, nos temas claro e escuro | eq | integration | — | B-09 | ✅ |
| S-36 | aresta de condição mostra o resumo da condição; "senão" se distingue; laço de volta e aresta de erro têm traço próprio, e a legenda explica cada um | eq | integration | — | B-09 | ✅ |
| S-37 | zoom, enquadrar tudo e o minimapa funcionam; enquadrar com um grafo de um nó só não dá zoom infinito | fron | integration | — | B-09 | ✅ |
| S-38 | Tab entra no canvas, setas andam entre nós vizinhos, Enter abre o formulário do nó, Esc volta | eq | integration | — | B-09 | ✅ |
| S-39 | a lista de passos (a alternativa acessível) tem um item por nó, na ordem do texto, com o tipo e o estado de erro, e selecionar na lista seleciona no canvas | eq | integration | — | B-09 | ✅ |
| S-40 | o editor não tem violação do axe (rótulos, contraste, papéis) | eq | integration | — | B-09 | ✅ |
| S-41 | um grupo recolhido mostra o número de passos dentro, e expandir mostra os filhos nas posições dadas | est | integration | — | B-09 | ✅ |

## O texto como fonte — B-10

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-42 | abrir o editor carrega o texto da versão mais recente no Monaco (linguagem YAML); o canvas é desenhado a partir do grafo da mesma versão | eq | integration | — | B-10 | ✅ |
| S-43 | uma operação do canvas vira **uma** edição do modelo de texto; o texto fica sujo; Ctrl+Z no canvas ou no texto desfaz o gesto inteiro | eq | unit | — | B-10 | ✅ |
| S-44 | desfazer até o estado salvo deixa o editor limpo de novo (a versão alternativa do modelo do plano 07) | est | unit | — | B-10 | ✅ |
| S-45 | três gestos mistos (canvas, texto, canvas) se desfazem na ordem inversa e se refazem na ordem certa | est | unit | — | B-10 | ✅ |
| S-46 | abaixo do `md`, o editor de texto é o modo simplificado (o adaptador `plain` do plano 07), e as operações do canvas continuam editando o texto | eq | integration | — | B-10 | ✅ |

## Operações do canvas — B-11

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-47 | acrescentar um passo depois de outro insere o bloco no lugar certo da lista, e o texto antes e depois do trecho sai byte a byte igual | eq | unit | — | B-11 | ✅ |
| S-48 | um comentário acima de um passo, um comentário na mesma linha de um campo e um comentário no fim do arquivo sobrevivem a acrescentar, mover, ligar e remover passos | eq | unit | — | B-11 | ✅ |
| S-49 | strings com aspas simples, duplas, bloco `|` e `>` fora do trecho editado continuam no estilo em que estavam | eq | unit | — | B-11 | ✅ |
| S-50 | ligar A a B escreve `next: B` em A; ligar A a C quando A já tem `next: B` transforma em lista de ramos, com o novo ramo antes do "senão" | eq | unit | — | B-11 | ✅ |
| S-51 | renomear `check` para `verify-batch` atualiza todo `next`, `goto`, `onError`, `onExhausted` e `{{ steps.check.output… }}`, numa edição só (D-10) | eq | unit | — | B-11 | ✅ |
| S-52 | renomear para um nome que já existe, vazio ou reservado é recusado na hora, sem tocar o texto | err | unit | — | B-11 | ✅ |
| S-53 | remover um passo referenciado por dois outros pede confirmação listando os dois; confirmado, remove e as duas referências aparecem como erro (D-10) | est | unit | — | B-11 | ✅ |
| S-54 | mover um passo para dentro de um grupo move o bloco para o `steps` do grupo, com a indentação certa | eq | unit | — | B-11 | ✅ |
| S-55 | mover um nó grava a posição no bloco `layout`, criado no fim do arquivo se não existir, e atualizado no lugar se existir | eq | unit | — | B-11 | ✅ |
| S-56 | um texto com 0 passos aceita o primeiro passo pela paleta e vira um workflow válido de um passo | fron | unit | — | B-11 | ✅ |
| S-57 | aplicar a mesma operação de posição duas vezes com o mesmo valor não muda o texto na segunda (nenhuma edição vazia no histórico) | idem | unit | — | B-11 | ✅ |

## Seleção e erros — B-12

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-58 | clicar num nó revela e destaca as linhas do passo no Monaco; mover o cursor para dentro de outro passo seleciona o nó dele | eq | integration | — | B-12 | ✅ |
| S-59 | um erro de validação com `line`/`column` sublinha a linha no Monaco, marca o nó com ícone e texto, e entra na lista de erros; clicar na lista leva aos dois | eq | integration | — | B-12 | ✅ |
| S-60 | um erro que não tem passo (campo de topo, como `limits`) aparece no texto e na lista, e não marca nó nenhum | fron | integration | — | B-12 | ✅ |
| S-61 | corrigir o erro no texto tira o sublinhado, a marca do nó e a linha da lista na próxima validação | est | integration | — | B-12 | ✅ |

## Texto → canvas — B-13

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-62 | escrever um passo novo no texto faz o nó aparecer no canvas depois do debounce, sem tirar o foco do Monaco | eq | integration | — | B-13 | ✅ |
| S-63 | um texto que não parseia (indentação quebrada) mantém o último grafo válido acinzentado, com o aviso "o texto não se lê", e desliga a edição pelo canvas até o texto voltar a se ler | err | integration | — | B-13 | ✅ |
| S-64 | digitar rápido gera no máximo um pedido em voo; o pedido anterior é cancelado | conc | integration | — | B-13 | ✅ |
| S-65 | uma resposta velha que chega depois de uma nova é descartada pelo número do pedido, e o canvas não volta atrás | conc | integration | — | B-13 | ✅ |
| S-66 | o backend fora do ar durante a edição mostra o aviso de conexão e mantém o texto e o último grafo; voltando, a próxima tecla revalida | err | integration | `NETWORK_UNREACHABLE` | B-13 | ✅ |
| S-67 | um texto acima do teto de tamanho do formato é recusado pela validação com o motivo, e o editor diz isso em vez de travar | fron | integration | `PAYLOAD_TOO_LARGE` | B-13 | ✅ |

## Monaco para o formato — B-14

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-68 | dentro de um passo, `action: ` completa com as ações do catálogo; depois de escolher, os campos obrigatórios dela são sugeridos | eq | integration | — | B-14 | ✅ |
| S-69 | passar o mouse num campo mostra a ajuda traduzida do catálogo | eq | integration | — | B-14 | ✅ |

## Formulário do nó — B-15

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-70 | o formulário de um `session.start` mostra cada campo do catálogo com o controle do tipo (texto, duração, enum, lista, caminho, template), e o botão (?) de cada um abre a ajuda | eq | integration | — | B-15 | ✅ |
| S-71 | mudar um campo no formulário reescreve só aquele valor no texto, preservando o resto do bloco | eq | integration | — | B-15 | ✅ |
| S-72 | um campo de template completa `{{ steps.` só com os passos que rodam **antes** deste, e `{{ inputs.` com os `inputs` declarados | eq | integration | — | B-15 | ✅ |
| S-73 | um campo de caminho abre o seletor de pasta do plano 07 restrito às raízes permitidas | eq | integration | — | B-15 | ✅ |
| S-74 | uma duração inválida (`10x`), um número fora do teto da instalação e um obrigatório vazio são marcados no campo, com a mensagem traduzida, antes de ir para o texto | err | integration | — | B-15 | ✅ |
| S-75 | um campo que depende de capacidade do motor (saída estruturada) mostra o aviso quando o motor escolhido não a tem, com o nome do motor vindo do diretório de motores | est | integration | — | B-15 | ✅ |

## Paleta e arestas — B-16

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-76 | arrastar uma ação da paleta para o canvas cria o passo com um nome único sugerido (`notify-2`) e os campos obrigatórios vazios marcados | eq | integration | — | B-16 | ✅ |
| S-77 | a paleta funciona por teclado: abrir, escolher a ação, escolher depois de qual passo | eq | integration | — | B-16 | ✅ |
| S-78 | editar a condição de uma aresta com o construtor (caminho, operador, valor, `all`/`any`/`not`) reescreve o `when` no texto | eq | integration | — | B-16 | ✅ |
| S-79 | tentar pôr um ramo depois do "senão" é recusado com a explicação; ligar um nó a ele mesmo sem `maxVisits` pede o teto antes | err | integration | — | B-16 | ✅ |
| S-80 | desligar a única aresta de saída de um passo volta ao `next` omitido (o passo seguinte da lista), e o desenho mostra isso | est | integration | — | B-16 | ✅ |

## Layout manual — B-17

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-81 | arrastar um nó grava a posição no `layout`; "Reorganizar" pede confirmação, remove o bloco `layout` e volta ao automático | eq | integration | — | B-17 | ✅ |
| S-82 | reorganizar duas vezes seguidas não muda o texto na segunda | idem | integration | — | B-17 | ✅ |
| S-83 | recolher e expandir um grupo não muda o texto (é estado da vista, não do workflow) | est | integration | — | B-17 | ✅ |

## Salvar e conflito — B-18

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-84 | salvar envia o texto com `If-Match` da versão lida, recebe a versão nova (inativa) e o editor fica limpo, com o número novo no topo | eq | integration | — | B-18 | ✅ |
| S-85 | salvar sem mudança não cria versão; o editor diz "nada mudou" | idem | integration | — | B-18 | ✅ |
| S-86 | salvar um texto inválido salva e marca (proposta D-16); o "Salvar e ativar" fica desligado com o motivo | est | integration | — | B-18 | ✅ |
| S-87 | "Salvar e ativar" salva e abre a revisão de ativação do plano 32, com o diff contra a versão ativa | eq | integration | — | B-18 | ✅ |
| S-88 | duas abas editando o mesmo workflow: a segunda a salvar recebe `412` e vê o diff, com as três saídas da D-11; cada uma faz o que diz | conc | e2e | `WORKFLOW_CHANGED` | B-18 | ✅ |
| S-89 | com o editor aberto, uma versão salva noutra tela (evento `workflow.definitionChanged`) mostra o aviso na hora, antes de a pessoa tentar salvar | conc | integration | — | B-18 | ✅ |
| S-90 | o workflow apagado noutra tela enquanto o editor está aberto: salvar responde `404`, e o editor oferece copiar o texto para um workflow novo | err | integration | `WORKFLOW_NOT_FOUND` | B-18 | ✅ |

## Histórico de versões — B-19

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-91 | o histórico lista as versões da mais nova para a mais velha, com número, quando, quem, origem (editor, importação, modelo, restauração), a ativa marcada e quantas execuções usaram cada uma | eq | integration | — | B-19 | ✅ |
| S-92 | escolher duas versões quaisquer mostra o diff entre elas no `DiffPane` do plano 07 | eq | integration | — | B-19 | ✅ |
| S-93 | restaurar a versão 3 cria a versão seguinte com o texto da 3, inativa; a 3 continua como estava | est | integration | — | B-19 | ✅ |
| S-94 | ativar uma versão anterior abre a revisão com o diff contra a ativa | est | integration | — | B-19 | ✅ |
| S-95 | um workflow com uma versão só mostra o histórico sem a escolha de diff | fron | integration | — | B-19 | ✅ |

## Dry-run — B-20, B-21

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-96 | testar o exemplo do §9.8 com três lotes nos inputs mostra o caminho por lote e os prompts com `{{ batch }}` e `{{ inputs.spec }}` já interpolados | eq | integration | — | B-20 | ✅ |
| S-97 | testar não abre sessão, não notifica, não cria execução, não grava trilha de execução e não conta no limite de execuções por hora | eq | integration | — | B-20 | ✅ |
| S-98 | testar o texto não salvo (D-13) dá o caminho do texto atual, não o da última versão | eq | integration | — | B-20 | ✅ |
| S-99 | uma condição sobre a saída de um passo com `example` no esquema segue o ramo que o exemplo decide | eq | unit | — | B-20 | ✅ |
| S-100 | uma condição sobre saída sem exemplo para e pergunta qual ramo (D-12); escolher continua dali; "seguir sempre o primeiro" vai até o fim | est | integration | — | B-20, B-21 | ✅ |
| S-101 | um template com caminho inexistente aparece como erro do passo no teste, com o caminho, e o resto do caminho continua | err | unit | — | B-20 | ✅ |
| S-102 | um laço de correção com `maxVisits: 3` percorre no máximo três vezes no teste e segue pelo `onExhausted` | fron | unit | — | B-20 | ✅ |
| S-103 | um laço sem saída (que a validação deixou passar como texto salvo inválido) para no teto de passos simulados com o aviso, em vez de girar | err | unit | `WORKFLOW_DRY_RUN_STEP_LIMIT` | B-20 | ✅ |
| S-104 | inputs que não batem com o `inputs` declarado (tipo errado, obrigatório faltando) são recusados com `details[]` | err | integration | `INVALID_INPUT` | B-20 | ✅ |
| S-105 | o painel de teste destaca o caminho no canvas, lista os passos na ordem com o prompt de cada um, e o formulário dos inputs vem pré-preenchido com os `example` | eq | integration | — | B-21 | ✅ |
| S-106 | testar duas vezes com os mesmos inputs e as mesmas escolhas dá o mesmo resultado | idem | integration | — | B-20 | ✅ |

## Estado da execução no grafo — B-22

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-107 | uma execução terminada com sucesso dá todo nó percorrido como concluído, com a contagem de visitas, e as arestas percorridas com a contagem | eq | unit | — | B-22 | ✅ |
| S-108 | uma execução em andamento dá o nó corrente como "em andamento" e o marca como `current`; esperando decisão, o nó humano fica "esperando humano" | eq | unit | — | B-22 | ✅ |
| S-109 | um passo que falhou e foi remediado mostra as duas visitas, a que falhou e a que passou, e o nó fica com o estado da última | est | unit | — | B-22 | ✅ |
| S-110 | com um grupo de lotes, o estado por nó vem **por lote**; sem lote escolhido, vem o do lote corrente (ou o último) | eq | unit | — | B-22 | ✅ |
| S-111 | um nó que não rodou fica "não executado"; um lote pulado deixa os nós dele "pulados" | eq | unit | — | B-22 | ✅ |
| S-112 | uma execução que seguiu numa versão nova (`editAndResume`) desenha a versão nova a partir do ponto da troca, e o painel diz qual versão está desenhada | est | unit | — | B-22 | ✅ |
| S-113 | `GET /workflow-runs/:id/graph` de execução de outro usuário responde `404`; de execução que não existe, `404` | err | integration | `WORKFLOW_RUN_NOT_FOUND` | B-22 | ✅ |
| S-114 | uma execução com centenas de passos executados responde dentro do orçamento de tempo do endpoint | fron | integration | — | B-22 | ✅ |

## Aba Fluxo — B-23

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-115 | a aba Fluxo desenha a versão que rodou, com cada nó no estado dele (cor, ícone e texto — D-15) e a legenda | eq | integration | — | B-23 | ✅ |
| S-116 | um evento `workflow.stepUpdated` muda a cor do nó sem recarregar a tela | est | integration | — | B-23 | ✅ |
| S-117 | uma rajada de eventos gera no máximo um pedido do grafo por janela de debounce, e a resposta velha é descartada | conc | integration | — | B-23 | ✅ |
| S-118 | o seletor de lote no grupo troca o caminho desenhado para o do lote escolhido | eq | integration | — | B-23 | ✅ |
| S-119 | com `prefers-reduced-motion`, o nó em andamento não pulsa e o estado continua legível | eq | integration | — | B-23 | ✅ |
| S-120 | reconectar o WebSocket relê o grafo pelo REST e o desenho volta a bater com o registro | est | integration | — | B-23 | ✅ |

## O nó clicado e as remediações — B-24

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-121 | clicar num nó abre as execuções dele como estão no registro: horário, duração, custo, prompt, nota de passagem, verificação e erro com diagnóstico | eq | integration | — | B-24 | ✅ |
| S-122 | um nó que falhou mostra como botões só as remediações que o servidor lista para aquele erro, e aplicar uma chama o endpoint de remediação do plano 32 | eq | integration | — | B-24 | ✅ |
| S-123 | "Retomar daqui" num nó aparece só quando `resumeFrom` é oferecido, e leva o nó e o lote escolhidos | eq | integration | — | B-24 | ✅ |
| S-124 | a mesma remediação aplicada em duas telas: a segunda recebe `409` e mostra quem aplicou, de onde | conc | e2e | `WORKFLOW_REMEDIATION_STALE` | B-24 | ✅ |
| S-125 | clicar duas vezes no botão da remediação envia um pedido só (o botão desliga enquanto o primeiro voa) | idem | integration | — | B-24 | ✅ |
| S-126 | abrir o painel pelo endereço com `?node=check&item=3` abre a aba Fluxo com esse nó selecionado e esse lote escolhido | eq | integration | — | B-24 | ✅ |

## Editar e retomar — B-25

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-127 | "Editar e retomar" num erro abre o editor na versão que rodou; salvar e ativar volta ao painel pedindo o passo de onde retomar | eq | integration | — | B-25 | ✅ |
| S-128 | desistir no editor (sair sem salvar) volta ao painel com o erro e as remediações intactos | est | integration | — | B-25 | ✅ |
| S-129 | a versão nova não ativa (inválida) não oferece retomar, e diz por quê | err | integration | — | B-25 | ✅ |

## Importada e "ver no fluxo" — B-26

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-130 | uma execução importada desenha o fluxo pela versão avulsa do pacote, com os estados congelados e sem nenhum botão de remediação | eq | integration | — | B-26 | ✅ |
| S-131 | "Ver no fluxo" numa decisão da caixa (plano 31) abre o painel da execução na aba Fluxo, com o nó da decisão em destaque | eq | integration | — | B-26 | ✅ |
| S-132 | "Ver no fluxo" numa decisão cuja execução já foi apagada pela retenção mostra que a execução não existe mais, em vez de um desenho vazio | err | integration | `WORKFLOW_RUN_NOT_FOUND` | B-26 | ✅ |

## App — dados — B-27

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-133 | o repositório lê `GET /workflow-runs/:id/graph` e o controlador expõe nós, arestas, posições e estados | eq | unit | — | B-27 | ✅ |
| S-134 | eventos `workflow.*` da execução aberta disparam no máximo um pedido por janela, e a resposta velha é descartada | conc | unit | — | B-27 | ✅ |
| S-135 | sem rede, o controlador mantém o último grafo e expõe o estado de conexão; voltando, relê | err | unit | — | B-27 | ✅ |
| S-136 | trocar de execução cancela a assinatura da anterior | est | unit | — | B-27 | ✅ |

## App — desenho — B-28

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-137 | o fluxo se desenha nas posições do backend, com as arestas pelos pontos de dobra, a forma e o ícone de cada tipo de nó | eq | integration | — | B-28 | ✅ |
| S-138 | pinça e arraste dão zoom e deslocamento, com limites; "enquadrar" volta ao todo | fron | integration | — | B-28 | ✅ |
| S-139 | cada nó tem `Semantics` com o nome do passo e o estado traduzido; a legenda abre por um botão | eq | integration | — | B-28 | ✅ |
| S-140 | o estado é cor, ícone e texto (D-15), nos temas claro e escuro | eq | integration | — | B-28 | ✅ |
| S-141 | o seletor de lote troca o caminho desenhado | eq | integration | — | B-28 | ✅ |

## App — o nó tocado — B-29

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-142 | tocar num nó abre a folha com as execuções dele, como no web | eq | integration | — | B-29 | ✅ |
| S-143 | uma remediação destrutiva (parar, pular lote) pede confirmação antes de enviar | est | integration | — | B-29 | ✅ |
| S-144 | "Editar e retomar" aparece no app como "abrir no web" (proposta §11.4) | eq | integration | — | B-29 | ✅ |
| S-145 | a remediação já aplicada noutro cliente responde `409`, e a folha mostra quem aplicou, de onde | conc | integration | `WORKFLOW_REMEDIATION_STALE` | B-29 | ✅ |

## App — fluxo sem estado — B-30

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-146 | "Ver o fluxo" na lista de workflows do app desenha a versão ativa (ou a mais recente) sem estado, somente leitura | eq | integration | — | B-30 | ✅ |

## E2E — B-31…B-33

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-147 | web: criar um workflow vazio, acrescentar três passos pela paleta, ligá-los e salvar; o texto salvo tem os três passos e o comentário escrito à mão no topo | eq | e2e | — | B-31 | ✅ |
| S-148 | web: escrever um passo no texto faz o nó aparecer; quebrar a indentação mostra o aviso e preserva o desenho; consertar volta ao normal | est | e2e | — | B-31 | ✅ |
| S-149 | web: renomear um passo pelo formulário atualiza os `goto` e os templates no texto | eq | e2e | — | B-31 | ✅ |
| S-150 | web: duas abas salvando o mesmo workflow — o conflito com o diff, e "copiar o meu para um workflow novo" | conc | e2e | `WORKFLOW_CHANGED` | B-31 | ✅ |
| S-151 | web: o editor e a aba Fluxo passam no axe | eq | e2e | — | B-31 | ✅ |
| S-152 | web: histórico — diff entre a versão 1 e a 2, restaurar a 1 cria a 3 | est | e2e | — | B-31 | ✅ |
| S-153 | web: testar com lotes, parar numa condição sem exemplo, escolher o ramo, ver os prompts | eq | e2e | — | B-31 | ✅ |
| S-154 | web: disparar uma execução com o SDK falso e ver o nó corrente mudar de cor ao vivo até o fim | est | e2e | — | B-32 | ✅ |
| S-155 | web: uma execução com verificação que falha — clicar no nó falho, ver o erro e o diagnóstico, aplicar uma remediação pelo botão e ver o nó voltar a andar | est | e2e | — | B-32 | ✅ |
| S-156 | web: "Ver no fluxo" a partir da caixa de decisões abre o nó da decisão | eq | e2e | — | B-32 | ✅ |
| S-157 | app: a mesma execução do S-154 desenhada no app tem os mesmos nós e os mesmos estados que o web | eq | e2e | — | B-32 | ✅ |
| S-158 | app: tocar no nó falho e aplicar a remediação, e o web ver o nó voltar a andar | conc | e2e | — | B-32 | ✅ |
| S-159 | web: uma execução importada (pacote do plano 33) desenha o fluxo sem controles | eq | e2e | — | B-32 | ✅ |
| S-160 | `pnpm verify:full` e `pnpm test:e2e:mobile` saem com código 0 | eq | e2e | — | B-33 | ✅ |
| S-161 | web: "Novo workflow" numa lista vazia pede um nome, cria o workflow com um passo e abre o editor nele; nome vazio é recusado, a recusa do backend mantém o nome digitado, "Colar um texto" leva à importação (D-50) | eq | e2e | — | B-31 | ✅ |
| S-162 | web, servidor de desenvolvimento com cache frio: nada do que o worker do `monaco-yaml` importa é descoberto tarde (refaria os pacotes sob a página aberta, com dois Reacts) nem chega ao navegador em CommonJS (D-51) | err | integração | — | B-14 | ✅ |
| S-163 | a ativação mostra cada liberação uma vez, agrupada pelo que faz, por mais passos que a repitam (D-52) | eq | integration | — | B-18 | ✅ |
| S-164 | toda linha sensível aparece no seu passo, com o número; o comando que o workflow executa, o item de `allow` em qualquer forma e o que o resumo não sabe ler também (D-52) | err | unit | — | B-18 | ✅ |
| S-165 | um passo da ativação começa fechado e abre com as linhas dele (D-52) | est | integration | — | B-18 | ✅ |
| S-166 | web: a ativação resume as liberações, abre um passo nas linhas dele e mantém os botões visíveis numa tela de 600 px de altura (D-52) | fron | e2e | — | B-31 | ✅ |

# Plano 40 — Matriz de cenários

Exigida pelo [Estágio 0 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-0--plano-e-matriz-de-cenários).
**Escrita antes do código**, enumerada pelas seis dimensões.

Plano: [README.md](README.md) · Progresso: [progress.md](progress.md)

**Dimensões:** `eq` equivalência · `fron` fronteira · `err` erro · `est` transição de estado ·
`conc` concorrência · `idem` idempotência

**Estado:** ⬜ não escrito · 🟡 escrito, falhando · ✅ passando · ⛔ bloqueado

Semente: as 16 features de edição no desenho que o usuário escolheu em 2026-12-15. Os cenários
cobrem montar sem sair do desenho, não perder o texto (o texto é a fonte) e desfazer cada gesto
num passo.

---

## Normas, formato e contrato — B-01…B-03

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-01 | as normas emendadas existem e todo link novo resolve (`pnpm docs:check`) | eq | unit | — | B-01 | ✅ |
| S-02 | nenhum texto novo nomeia um motor ou uma ferramenta de motor (`pnpm neutral:check`) | eq | unit | — | B-01 | ✅ |
| S-03 | um texto com `layout.$direction: right` e com `down` passa no esquema; com `diagonal`, não | fron | unit | erro de esquema no caminho `layout.$direction` | B-02 | ✅ |
| S-04 | `layout.$notes` com 0, 1 e 50 notas passa; com 51, não; nota com texto de 2 000 caracteres passa e com 2 001 não | fron | unit | erro de esquema | B-02 | ✅ |
| S-05 | um texto antigo, sem `$direction` nem `$notes`, continua válido e igual | eq | unit | — | B-02 | ✅ |
| S-06 | o guard gerado do grafo aceita com e sem `direction` e `notes` nas três pontas (servidor antigo) | fron | unit | — | B-02 | ✅ |
| S-07 | o guard do padrão recusa sem `yaml` ou sem `titleKey` | err | unit | — | B-02 | ✅ |
| S-08 | o contexto `workflowEditor` existe, e um atalho repetido no mesmo contexto reprova o teste do registro | err | unit | — | B-03 | ✅ |
| S-09 | `Del` com o foco no explorer não chega ao canvas, e com o foco no canvas não chega ao explorer | eq | integração | — | B-03 | ✅ |
| S-10 | os testes da raiz listam os frames e as definições novas (`contracts-guards.spec.mjs`) | eq | unit | — | B-02 | ✅ |

## Backend — B-04…B-06

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-11 | `$direction: right` dá um layout em que cada passo seguinte está à direita do anterior | eq | unit | — | B-04 | ✅ |
| S-12 | `$direction` e `$notes` não são lidos como posição de um passo | err | unit | — | B-04 | ✅ |
| S-13 | as posições fixas da pessoa valem nas duas direções | eq | unit | — | B-04 | ✅ |
| S-14 | o grafo leva as notas com `id`, posição e texto, e elas não aparecem em `nodes` | eq | unit | — | B-04 | ✅ |
| S-15 | o esboço (texto com erro de esquema num passo) também leva a direção e as notas | eq | unit | — | B-04 | ✅ |
| S-16 | o `dry-run` e o estado de uma execução ignoram as notas | eq | integração | — | B-04 | ✅ |
| S-17 | o log `debug` do grafo traz a direção e a contagem de notas, nunca o texto | eq | unit | — | B-04 | ✅ |
| S-18 | `GET /workflow-patterns` devolve os quatro padrões, autenticado | eq | integração | — | B-05 | ✅ |
| S-19 | sem token, `GET /workflow-patterns` dá 401 | err | integração | `UNAUTHENTICATED` | B-05 | ✅ |
| S-20 | cada padrão, inserido num workflow mínimo e renomeado como o web faz, passa no validador inteiro | eq | unit | — | B-05 | ✅ |
| S-21 | cada fragmento só referencia nomes dele mesmo | err | unit | — | B-05 | ✅ |
| S-22 | duas notas com o mesmo `id` dão aviso com o caminho, sem correção automática ([D-18](decisions.md#f1--backend)), e o texto continua válido | err | unit | — | B-06 | ✅ |
| S-23 | uma nota com posição `.nan` é erro de esquema no lugar dela, o esboço ainda desenha o texto, e o desenho põe na origem uma nota sem posição ([D-18](decisions.md#f1--backend)) | fron | unit | `workflow.error.invalidType` | B-06 | ✅ |
| S-24 | pedir o grafo duas vezes do mesmo texto dá o mesmo layout e as mesmas notas | idem | unit | — | B-04 | ✅ |

## Gestos no desenho — B-07…B-13

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-25 | inserir entre A e B numa ligação `next`: A aponta para X, e X aponta para B | eq | unit | — | B-07 | ✅ |
| S-26 | inserir num ramo de decisão: o ramo passa a X, e os outros ramos não mudam | eq | unit | — | B-07 | ✅ |
| S-27 | inserir num ramo de condição: a condição fica em A, e o alvo passa a X | eq | unit | — | B-07 | ✅ |
| S-28 | inserir numa ligação implícita (o `next` omitido, que aponta para o passo de baixo) escreve o `next` só onde precisa | fron | unit | — | B-07 | ✅ |
| S-29 | o texto fora do passo novo e da ligação alterada volta byte a byte (comentários, aspas, ordem) | eq | unit | — | B-07 | ✅ |
| S-30 | o ⊕ não aparece numa execução nem num desenho só de leitura | eq | integração | — | B-07 | ✅ |
| S-31 | o ⊕ tem rótulo acessível e abre pelo teclado | eq | integração | — | B-07 | ✅ |
| S-32 | inserir e desfazer volta o texto exato de antes, num só desfazer | idem | unit | — | B-07 | ✅ |
| S-33 | duplicar cria a cópia logo depois, com o nome automático e o mesmo corpo | eq | unit | — | B-08 | ✅ |
| S-34 | renomear segue todas as referências (`next`, ramos, `steps.x.output` nos templates) | eq | unit | — | B-08 | ✅ |
| S-35 | renomear para um nome que existe, ou fora do padrão, recusa no próprio campo e não muda nada | err | integração | mensagem traduzida | B-08 | ✅ |
| S-36 | apagar um passo do meio de uma sequência simples religa o anterior ao seguinte | eq | unit | — | B-08 | ✅ |
| S-37 | apagar um passo que outros referenciam marca as referências no painel de problemas, sem apagar mais nada | err | unit | — | B-08 | ✅ |
| S-38 | o menu abre pelo ⋯, pelo clique direito e pela tecla de menu, com o foco no primeiro item | eq | integração | — | B-08 | ✅ |
| S-39 | Del, Ctrl+D e F2 só agem com o foco no canvas | eq | integração | — | B-08 | ✅ |
| S-40 | um item de outro recurso, registrado no ponto de extensão, aparece no menu | eq | unit | — | B-08 | ✅ |
| S-41 | Shift+clique soma e tira da seleção; Ctrl+A seleciona todos; Esc limpa | est | integração | — | B-09 | ✅ |
| S-42 | o laço com Shift seleciona os nós dentro dele, e arrastar sem Shift move o canvas | eq | integração | — | B-09 | ✅ |
| S-43 | mover três passos juntos é uma operação, e um desfazer volta os três | idem | unit | — | B-09 | ✅ |
| S-44 | envolver três passos contíguos em "repetir até" cria o grupo com o corpo, e o que apontava para o primeiro aponta para o grupo | eq | unit | — | B-09 | ✅ |
| S-45 | envolver uma seleção não contígua deixa o botão desligado, com o motivo no tooltip | err | integração | — | B-09 | ✅ |
| S-46 | apagar a seleção inteira e desfazer volta o texto exato | idem | unit | — | B-09 | ✅ |
| S-47 | copiar dois passos ligados e colar no mesmo workflow renomeia os dois e mantém a ligação entre eles | eq | unit | — | B-10 | ✅ |
| S-48 | o `next` para fora do que foi copiado é cortado na colagem | fron | unit | — | B-10 | ✅ |
| S-49 | colar um texto que não é fragmento recusa com a mensagem e não muda o texto | err | integração | mensagem traduzida | B-10 | ✅ |
| S-50 | colar um fragmento com uma ação desconhecida recusa e diz quantos passos | err | unit | — | B-10 | ✅ |
| S-51 | recortar (Ctrl+X) e colar em outro workflow tira de um e põe no outro, cada um com o seu desfazer | est | integração | — | B-10 | ✅ |
| S-52 | colar duas vezes o mesmo fragmento dá dois conjuntos com sufixos diferentes | idem | unit | — | B-10 | ✅ |
| S-53 | o navegador sem permissão de área de transferência mostra o aviso traduzido, e nada quebra | err | integração | — | B-10 | ✅ |
| S-54 | buscar "TESTE" acha `rodar-testes` e o passo cuja descrição diz "testes", sem acento e sem caixa | eq | unit | — | B-11 | ✅ |
| S-55 | Enter vai ao próximo, Shift+Enter ao anterior, dá a volta no fim e mostra "2 de 5" | fron | integração | — | B-11 | ✅ |
| S-56 | uma busca sem resultado diz "nenhum passo", sem enquadrar nada | fron | integração | — | B-11 | ✅ |
| S-57 | Esc fecha a busca e devolve o foco ao canvas | est | integração | — | B-11 | ✅ |
| S-58 | criar uma nota por duplo clique escreve em `layout.$notes` e só ali | eq | unit | — | B-12 | ✅ |
| S-59 | editar a nota até 2 000 caracteres passa, e o campo não aceita mais | fron | integração | — | B-12 | ✅ |
| S-60 | mover e apagar uma nota são operações com desfazer | idem | unit | — | B-12 | ✅ |
| S-61 | a nota não aparece na busca nem no minimapa, e aparece na vista Lista | eq | integração | — | B-12 | ✅ |
| S-62 | um texto com 50 notas recusa a 51ª, com a mensagem do teto | fron | integração | — | B-12 | ✅ |
| S-63 | a aba Padrões lista os quatro, com título e descrição traduzidos | eq | integração | — | B-13 | ✅ |
| S-64 | inserir um padrão entra com nomes renomeados, ligado ao passo escolhido, num desfazer | eq | integração | — | B-13 | ✅ |
| S-65 | o catálogo de padrões que falha ao carregar mostra o erro na aba, e a aba Passos continua | err | integração | — | B-13 | ✅ |
| S-66 | um gesto feito enquanto o modelo do texto ainda não está pronto fica desligado (como o Corrigir do 39) | conc | integração | — | B-07…B-13 | ✅ |

## Modos e vistas — B-14…B-21

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-67 | o modo Configuração mostra as seções com os valores do texto | eq | integração | — | B-14 | ✅ |
| S-68 | mudar o nome no formulário muda só a linha do nome | eq | unit | — | B-14 | ✅ |
| S-69 | um campo que é estrutura (as entradas, os limites) se edita pelo YAML dele, escreve no texto e desfaz em um passo; um YAML que não se lê é dito e não muda nada ([D-20](decisions.md#f3--modos-e-vistas)) | idem | integração | — | B-14 | ✅ |
| S-70 | um campo com erro (limite negativo) mostra o problema ao lado, com o Corrigir quando há | err | integração | — | B-14 | ✅ |
| S-71 | editar no texto atualiza o formulário sem perder o foco de quem está no formulário | conc | integração | — | B-14 | ✅ |
| S-72 | "Ver no texto" abre o modo Texto com o cursor na seção | est | integração | — | B-14 | ✅ |
| S-73 | a descrição do inspetor escreve `notes`, e o nó mostra as duas primeiras linhas | eq | integração | — | B-15 | ✅ |
| S-74 | uma descrição de 2 000 caracteres aparece inteira no tooltip, e o nó corta com reticências | fron | integração | — | B-15 | ✅ |
| S-75 | trocar a direção escreve `$direction`, e o desenho gira | est | integração | — | B-16 | ✅ |
| S-76 | trocar a direção com posições fixas oferece Reorganizar, e recusar mantém as posições | est | integração | — | B-16 | ✅ |
| S-77 | trocar a direção duas vezes volta ao texto de antes | idem | unit | — | B-16 | ✅ |
| S-78 | cada gesto entra no histórico com o rótulo traduzido e o nome do passo | eq | unit | — | B-17 | ✅ |
| S-79 | digitar no texto por 10 s, com duas pausas, dá três linhas "Editou no texto" | fron | unit | — | B-17 | ✅ |
| S-80 | clicar três linhas acima desfaz três vezes; clicar na última refaz tudo | est | integração | — | B-17 | ✅ |
| S-81 | editar depois de voltar corta o futuro, na lista e no refazer | est | unit | — | B-17 | ✅ |
| S-82 | aplicar uma proposta do assistente e "Corrigir tudo" entram com rótulo próprio | eq | unit | — | B-17 | ✅ |
| S-83 | recarregar a página começa um histórico vazio | est | integração | — | B-17 | ✅ |
| S-84 | um histórico com 500 edições continua rolando sem travar a digitação | fron | unit | — | B-17 | ✅ |
| S-85 | o histórico e o Ctrl+Z do texto nunca divergem: depois de qualquer sequência, a posição marcada é a profundidade da pilha | conc | unit | — | B-17 | ✅ |
| S-86 | com o editor aberto, a paleta do app lista os comandos com os atalhos; fechado, nenhum | est | integração | — | B-18 | ✅ |
| S-87 | "Corrigir tudo" pela paleta faz o mesmo que o botão | eq | integração | — | B-18 | ✅ |
| S-88 | um comando cujo pré-requisito falta (Salvar sem mudança) aparece desligado | fron | unit | — | B-18 | ✅ |
| S-89 | exportar o SVG baixa um arquivo com o nome e a versão do workflow, sem os controles | eq | integração | — | B-19 | ✅ |
| S-90 | exportar o PNG gera uma imagem com o dobro da escala | eq | unit | — | B-19 | ✅ |
| S-91 | a biblioteca de imagem não está no carregamento inicial, e o orçamento do `editor-bundle` passa | fron | unit | — | B-19 | ✅ |
| S-92 | a falha do navegador ao gerar a imagem é logada e avisa a pessoa, e o texto não muda | err | integração | — | B-19 | ✅ |
| S-93 | exportar duas vezes seguidas dá duas imagens iguais | idem | unit | — | B-19 | ✅ |
| S-94 | o passo novo de "verificar", em pt-BR, nasce `verificar`; em en, `verify` ([D-22](decisions.md#f3--modos-e-vistas)) | eq | unit | — | B-20 | ✅ |
| S-95 | palavras com acento e símbolos viram ASCII com hífen (`Decisão: plano?` → `decisao-plano`) | fron | unit | — | B-20 | ✅ |
| S-96 | o nome passa de 32 caracteres e é cortado no limite de palavra | fron | unit | — | B-20 | ✅ |
| S-97 | o nome que colide ganha `-2`, depois `-3` | idem | unit | — | B-20 | ✅ |
| S-98 | todo nome gerado passa no padrão `^[a-z][a-z0-9-]*$` (teste por propriedade com títulos aleatórios) | err | unit | — | B-20 | ✅ |
| S-99 | o "+", a paleta e o envolver dão o mesmo nome para a mesma ação; duplicar e colar guardam o nome da origem com sufixo | eq | unit | — | B-20 | ✅ |
| S-100 | o modo foco esconde as colunas, mostra a contagem de problemas na barra, e Esc volta à disposição de antes | est | integração | — | B-21 | ✅ |
| S-101 | o modo foco é guardado com a disposição e volta ao recarregar | est | integração | — | B-21 | ✅ |
| S-102 | no zoom 0,6 o nó tem a forma completa, e em 0,59 só ícone e nome | fron | unit | — | B-21 | ✅ |
| S-103 | no zoom 0,35 o nó tem ícone e nome, e em 0,34 a faixa com o nome | fron | unit | — | B-21 | ✅ |
| S-104 | o grupo resumido mostra a contagem de passos dele | eq | unit | — | B-21 | ✅ |
| S-105 | o nó resumido continua com o nome acessível e os erros no tooltip | eq | integração | — | B-21 | ✅ |
| S-106 | todas as chaves novas existem em `en` e `pt-BR`, com no máximo 3 segmentos (`pnpm i18n:check`) | eq | unit | — | B-14…B-21 | ✅ |

## E2E e portões — B-22, B-23

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-107 | pela porta do usuário: inserir pelo "+", duplicar, renomear e apagar pelo menu, e salvar | eq | e2e | — | B-22 | ✅ |
| S-108 | laço, envolver em "repetir até", copiar para outro workflow e colar | eq | e2e | — | B-22 | ✅ |
| S-109 | buscar, criar uma nota, inserir um padrão, trocar a direção, e tudo continuar depois de salvar e recarregar | est | e2e | — | B-22 | ✅ |
| S-110 | o modo Configuração, o histórico, um comando da paleta, exportar PNG, o modo foco e o zoom resumido | eq | e2e | — | B-22 | ✅ |
| S-111 | o axe nos três modos, nos dois temas, sem violação | eq | e2e | — | B-22 | ✅ |
| S-112 | `pnpm verify:full` e `pnpm test:e2e:mobile` saem com 0 | eq | e2e | — | B-23 | ✅ |
| S-113 | o desenho aceita o que se solta nele desde o instante em que aparece, e não depois de pintado (ciclo 21) | conc | integração | — | B-23 | ✅ |

### Dimensões sem cenário próprio numa seção

- **Concorrência no backend:** o layout e o catálogo são funções puras do texto, sem estado. A
  concorrência entre abas continua pelo `412` do plano 32, que este plano não muda.

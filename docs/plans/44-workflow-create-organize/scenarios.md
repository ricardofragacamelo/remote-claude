# Plano 44 — Matriz de cenários

Exigida pelo [Estágio 0 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-0--plano-e-matriz-de-cenários).
**Escrita antes do código**, enumerada pelas seis dimensões.

Plano: [README.md](README.md) · Progresso: [progress.md](progress.md)

**Dimensões:** `eq` equivalência · `fron` fronteira · `err` erro · `est` transição de estado ·
`conc` concorrência · `idem` idempotência

**Estado:** ⬜ não escrito · 🟡 escrito, falhando · ✅ passando · ⛔ bloqueado

Semente: a galeria de modelos e a lista organizada que o usuário escolheu em 2026-12-15. Os cenários
cobrem criar a partir do que já existe e achar um workflow numa lista grande, com a mesma regra de
filtro no web e no app.

---

## Normas e contrato — B-01, B-02

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-01 | as normas emendadas existem e todo link resolve (`pnpm docs:check`) | eq | unit | — | B-01 | ⬜ |
| S-02 | nenhum texto novo nomeia um motor (`pnpm neutral:check`) | eq | unit | — | B-01 | ⬜ |
| S-03 | o guard do modelo aceita com e sem `graph` (servidor antigo) | fron | unit | — | B-02 | ⬜ |
| S-04 | o guard do item da lista aceita com e sem `tags` e `favorite` | fron | unit | — | B-02 | ⬜ |
| S-05 | o guard da etiqueta com contagem recusa sem `tag` | err | unit | — | B-02 | ⬜ |
| S-06 | a origem `duplicate` é aceita, e o histórico de versões a desenha | eq | unit | — | B-02 | ⬜ |
| S-07 | os testes da raiz listam as definições novas | eq | unit | — | B-02 | ⬜ |
| S-08 | o código gerado do app compila e o `analyze` passa | eq | unit | — | B-02 | ⬜ |

## Backend — B-03…B-06

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-09 | `GET /workflow-templates` traz o grafo de cada um dos modelos | eq | integração | — | B-03 | ⬜ |
| S-10 | o grafo do modelo é calculado uma vez por processo | idem | unit | — | B-03 | ⬜ |
| S-11 | um modelo cujo desenho falha vai sem `graph`, com log de aviso | err | unit | — | B-03 | ⬜ |
| S-88 | executar e personalizar um modelo com `engine`, `model` e `effort` escrevem os três no topo do texto; sem eles, nada é escrito e a sessão usa o padrão do agente; um modelo que o motor não lista dá `MODEL_NOT_AVAILABLE`, e um esforço que o modelo não aceita é recusado ([D-09](decisions.md#f0--normas-e-contrato)) | err | integração | `MODEL_NOT_AVAILABLE` 422 | B-03 | ⬜ |
| S-12 | trocar as etiquetas por `["release", "revisão"]` guarda as duas normalizadas | eq | integração | — | B-04 | ⬜ |
| S-13 | `PUT` com a mesma lista duas vezes dá o mesmo resultado | idem | integração | — | B-04 | ⬜ |
| S-14 | `PUT` com lista vazia tira todas | fron | integração | — | B-04 | ⬜ |
| S-15 | 10 etiquetas passam e 11 dão 422 | fron | integração | `WORKFLOW_TAGS_LIMIT` 422 | B-04 | ⬜ |
| S-16 | uma etiqueta de 32 caracteres passa e de 33 dá 422; vazia dá 422 | fron | integração | `WORKFLOW_TAG_INVALID` 422 | B-04 | ⬜ |
| S-17 | `" Release "` e `"release"` viram a mesma etiqueta | eq | unit | — | B-04 | ⬜ |
| S-18 | duas etiquetas que normalizam iguais na mesma lista viram uma | idem | unit | — | B-04 | ⬜ |
| S-19 | as etiquetas de outro usuário dão 404 | err | integração | `WORKFLOW_NOT_FOUND` 404 | B-04 | ⬜ |
| S-20 | `GET /workflow-tags` conta por etiqueta, só os workflows do usuário | eq | integração | — | B-04 | ⬜ |
| S-21 | favoritar e desfavoritar mudam a coluna; repetir não muda nada | idem | integração | — | B-04 | ⬜ |
| S-22 | apagar o workflow apaga as etiquetas, e a contagem cai | est | integração | — | B-04 | ⬜ |
| S-23 | duplicar copia o texto da última versão como v1 inativa, com origem `duplicate` | eq | integração | — | B-05 | ⬜ |
| S-24 | duplicar leva as etiquetas e os casos de teste, mas não o favorito nem as execuções | eq | integração | — | B-05 | ⬜ |
| S-25 | o nome padrão "Cópia de X" ganha número quando colide | fron | integração | — | B-05 | ⬜ |
| S-26 | um nome pedido que já existe dá 409 | err | integração | `WORKFLOW_NAME_TAKEN` 409 | B-05 | ⬜ |
| S-27 | duplicar um workflow de outro usuário dá 404 | err | integração | `WORKFLOW_NOT_FOUND` 404 | B-05 | ⬜ |
| S-28 | duas duplicações ao mesmo tempo dão dois workflows com nomes diferentes | conc | integração | — | B-05 | ⬜ |
| S-29 | `q=relese` não acha "release"; `q=RELEASE` e `q=reléase` acham | eq | integração | — | B-06 | ⬜ |
| S-30 | `q` acha pelo nome e pela descrição | eq | integração | — | B-06 | ⬜ |
| S-31 | `q` com 100 caracteres passa e com 101 dá 400 | fron | integração | `INVALID_INPUT` 400 | B-06 | ⬜ |
| S-32 | `state=failing` traz só os workflows cuja última execução terminada falhou | eq | integração | — | B-06 | ⬜ |
| S-33 | duas `tag` trazem só os workflows com as duas | eq | integração | — | B-06 | ⬜ |
| S-34 | `favorite=true` e a ordem com os favoritos primeiro | eq | integração | — | B-06 | ⬜ |
| S-35 | um `state` fora do enum dá 400 | err | integração | `INVALID_INPUT` 400 | B-06 | ⬜ |
| S-36 | sem filtro, a lista é a de hoje, com a ordem nova | eq | integração | — | B-06 | ⬜ |
| S-37 | os filtros de outro usuário nunca trazem workflows dele | err | integração | — | B-06 | ⬜ |
| S-38 | a lista com 500 workflows e os quatro filtros responde dentro do teto medido | fron | integração | — | B-06 | ⬜ |
| S-39 | o log da lista leva os filtros e a contagem | eq | unit | — | B-06 | ⬜ |
| S-40 | um `q` com `%` e `_` é buscado como texto, não como coringa | err | integração | — | B-06 | ⬜ |

## Web — B-07…B-10

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-41 | a galeria mostra Em branco, Descrever o que quero, Importar e um cartão por modelo, com a miniatura ([D-09](decisions.md#f0--normas-e-contrato)) | eq | integração | — | B-07 | ⬜ |
| S-42 | escolher um modelo pede o nome, cria e abre o editor | est | integração | — | B-07 | ⬜ |
| S-43 | a miniatura não tem controles nem responde a gestos | eq | integração | — | B-07 | ⬜ |
| S-44 | um modelo sem `graph` mostra o cartão sem miniatura | fron | integração | — | B-07 | ⬜ |
| S-45 | o nome que já existe mostra o erro no campo, e a galeria continua aberta | err | integração | — | B-07 | ⬜ |
| S-46 | as setas andam entre os cartões e o Enter escolhe | eq | integração | — | B-07 | ⬜ |
| S-47 | "Criar" clicado duas vezes cria um só | idem | integração | — | B-07 | ⬜ |
| S-89 | o formulário do modelo mostra o agente, o modelo e o esforço com o padrão configurado à vista; trocar o motor limpa o modelo e o esforço; "Descrever o que quero" abre o diálogo que já existe ([D-09](decisions.md#f0--normas-e-contrato)) | est | integração | — | B-07 | ⬜ |
| S-48 | digitar na busca pede a lista uma vez depois da pausa, com `q` | conc | unit | — | B-08 | ⬜ |
| S-49 | o filtro vai para a URL, e abrir a URL aplica o filtro | est | integração | — | B-08 | ⬜ |
| S-50 | voltar no navegador volta ao filtro anterior | est | integração | — | B-08 | ⬜ |
| S-51 | o seletor de etiquetas mostra a contagem de cada uma | eq | integração | — | B-08 | ⬜ |
| S-52 | sem resultado, a lista diz isso e "Limpar filtros" volta à lista inteira | fron | integração | — | B-08 | ⬜ |
| S-53 | o erro da lista mostra a mensagem traduzida com "Tentar de novo" | err | integração | — | B-08 | ⬜ |
| S-54 | a estrela favorita muda na hora e a lista se reordena | est | integração | — | B-09 | ⬜ |
| S-55 | a estrela que falha no servidor volta atrás e avisa | err | integração | — | B-09 | ⬜ |
| S-56 | o campo de etiquetas completa pelas existentes e cria uma nova | eq | integração | — | B-09 | ⬜ |
| S-57 | a 11ª etiqueta fica desligada, com o motivo | fron | integração | — | B-09 | ⬜ |
| S-58 | uma etiqueta de 33 caracteres não entra, com o motivo | fron | integração | — | B-09 | ⬜ |
| S-59 | as etiquetas no modo Configuração do editor são as mesmas da lista | eq | integração | — | B-09 | ⬜ |
| S-60 | duas abas mudando as etiquetas: a última vence, e a outra relê ao focar | conc | integração | — | B-09 | ⬜ |
| S-90 | no modo Configuração, as etiquetas ficam no bloco "Organização", fora do formulário do texto; mudá-las não muda o texto nem marca o workflow como alterado ([D-09](decisions.md#f0--normas-e-contrato)) | est | integração | — | B-09 | ⬜ |
| S-61 | Duplicar sugere "Cópia de X", aceita outro nome, e o novo abre no editor | eq | integração | — | B-10 | ⬜ |
| S-62 | o nome duplicado que colide mostra o erro no campo | err | integração | — | B-10 | ⬜ |
| S-63 | "Duplicar workflow" aparece na paleta do app com o editor aberto | eq | integração | — | B-10 | ⬜ |
| S-64 | a lista se atualiza com o duplicado sem recarregar | est | integração | — | B-10 | ⬜ |
| S-65 | a galeria e a lista passam no axe nos dois temas | eq | integração | — | B-07…B-10 | ⬜ |
| S-66 | as chaves novas existem nos dois idiomas, com até 3 segmentos | eq | unit | — | B-07…B-10 | ⬜ |

## App — B-11, B-12

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-67 | a busca no app monta `q` e mostra o resultado | eq | widget | — | B-11 | ⬜ |
| S-68 | os chips de estado e de etiqueta montam a consulta, com E entre as etiquetas | eq | unit | — | B-11 | ⬜ |
| S-69 | a estrela com um toque favorita, e a lista se reordena | est | widget | — | B-11 | ⬜ |
| S-70 | a estrela que falha volta atrás e mostra a mensagem | err | widget | — | B-11 | ⬜ |
| S-71 | as etiquetas aparecem como chips e não se editam no app | eq | widget | — | B-11 | ⬜ |
| S-72 | sem resultado, a lista oferece "Limpar" | fron | widget | — | B-11 | ⬜ |
| S-73 | o filtro fica ao ir e voltar de uma execução, enquanto o app está aberto | est | widget | — | B-11 | ⬜ |
| S-74 | digitar rápido pede a lista uma vez depois da pausa | conc | unit | — | B-11 | ⬜ |
| S-75 | o log `debug` do datasource leva os filtros e a contagem | eq | unit | — | B-11 | ⬜ |
| S-76 | o erro da lista mostra a mensagem traduzida e "Tentar de novo" | err | widget | — | B-11 | ⬜ |
| S-77 | a estrela e os chips têm rótulo acessível e o tamanho de toque mínimo | eq | widget | — | B-11 | ⬜ |
| S-78 | a tela de modelos mostra a miniatura de cada um | eq | widget | — | B-12 | ⬜ |
| S-79 | um modelo sem `graph` mostra o cartão sem miniatura | fron | widget | — | B-12 | ⬜ |
| S-80 | a miniatura não responde a gestos e a rolagem da tela segue | eq | widget | — | B-12 | ⬜ |
| S-81 | favoritar duas vezes o mesmo workflow manda o mesmo estado (idempotente) | idem | unit | — | B-11 | ⬜ |
| S-82 | as chaves ARB novas existem nos dois idiomas | eq | unit | — | B-11, B-12 | ⬜ |
| S-91 | no app, o formulário do modelo mostra o agente, o modelo e o esforço com o padrão à vista, e executar manda o escolhido ([D-09](decisions.md#f0--normas-e-contrato)) | eq | widget | — | B-12 | ⬜ |

## E2E e portões — B-13, B-14

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-83 | no web: criar pela galeria a partir de um modelo, e o editor abrir com o texto dele | est | e2e | — | B-13 | ⬜ |
| S-84 | no web: buscar, filtrar por estado e por duas etiquetas, favoritar, e o filtro sobreviver ao recarregar | est | e2e | — | B-13 | ⬜ |
| S-85 | no web: etiquetar com o completar e duplicar, com o axe na galeria e na lista | eq | e2e | — | B-13 | ⬜ |
| S-86 | no app: buscar, filtrar, favoritar e a miniatura na tela de modelos | eq | e2e | — | B-13 | ⬜ |
| S-92 | no web: a tela de modelos (`/workflows/run`) entra no `page-never-scrolls`, e a página não rola no desktop nem no celular (regra 15) | eq | e2e | — | B-13 | ⬜ |
| S-87 | `pnpm verify:full` e `pnpm test:e2e:mobile` saem com 0 | eq | e2e | — | B-14 | ⬜ |

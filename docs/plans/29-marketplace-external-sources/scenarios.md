# Plano 29 — Matriz de cenários

Exigida pelo [Estágio 0 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-0--plano-e-matriz-de-cenários).
**Escrita antes do código**, enumerada pelas seis dimensões.

Plano: [README.md](README.md) · Progresso: [progress.md](progress.md)

**Dimensões:** `eq` equivalência · `fron` fronteira · `err` erro · `est` transição de estado ·
`conc` concorrência · `idem` idempotência

**Estado:** ⬜ não escrito · 🟡 escrito, falhando · ✅ passando · ⛔ bloqueado

---

## O contrato — B-01, B-02

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-01 | O schema do catálogo aceita os três `sourceType`, com `repository`/`path`/`pin`/`unsupportedKind` anuláveis, e recusa um `sourceType` fora da lista | eq | unit | — | B-01 | ✅ |
| S-02 | `supported` continua no fio e é `false` exatamente quando `sourceType` é `unsupported` | eq | unit | — | B-01 | ✅ |

## A leitura das formas — B-03

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-03 | String relativa (`./plugins/x`, `plugins/x`) → `marketplace { path }` | eq | unit | — | B-03 | ✅ |
| S-04 | `{ source: 'url', url, sha }` → `git { repository: url, path: null, sha }` | eq | unit | — | B-03 | ✅ |
| S-05 | `{ source: 'git-subdir', url, path, ref, sha }` → `git` com a pasta e as duas fixações | eq | unit | — | B-03 | ✅ |
| S-06 | `{ source: 'github', repo: 'owner/name' }` → `git { repository: 'https://github.com/owner/name.git' }` | eq | unit | — | B-03 | ✅ |
| S-07 | `npm`, `pip`, `command` → `unsupported { kind }` com o nome do tipo | eq | unit | — | B-03 | ✅ |
| S-08 | Objeto sem `source`, `source` desconhecido, `url` ausente ou não-string, `repo` sem barra → `unsupported`, nunca exceção | err | unit | — | B-03 | ✅ |
| S-09 | `sha` com 39 ou 41 caracteres, ou não hexadecimal → ignorado (fica o `ref`); `sha` de exatamente 40 hex → aceito | fron | unit | — | B-03 | ✅ |
| S-10 | `path` vazio → a raiz do repositório; `path` absoluto ou com `..` → a entrada é recusada na instalação, não na listagem | fron | unit | `PLUGIN_PATH_INVALID` | B-03, B-04 | ✅ |
| S-11 | O catálogo real oficial (fixture com uma entrada de cada forma) lista com a origem certa de cada uma | eq | integração | — | B-03 | ✅ |
| S-12 | `GET …/marketplaces/:name` devolve `sourceType`, `repository`, `path`, `pin` e `unsupportedKind` de cada entrada | eq | integração | — | B-03 | ✅ |

## A instalação externa — B-04

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-13 | Entrada `url` com `sha`: instala o plugin da raiz do repositório externo, no `sha` | eq | integração | — | B-04 | ✅ |
| S-14 | Entrada `git-subdir`: instala só a pasta `path` do repositório externo | eq | integração | — | B-04 | ✅ |
| S-15 | Entrada só com `ref` (sem `sha`): instala o commit que o `ref` resolve agora | eq | integração | — | B-04 | ✅ |
| S-16 | Entrada sem `sha` nem `ref`: instala o `HEAD` do repositório externo | fron | integração | — | B-04 | ✅ |
| S-17 | O repositório externo andou depois do `sha` do catálogo: o que se instala é o do `sha`, não o novo | est | integração | — | B-04 | ✅ |
| S-18 | `path` que sai do clone por symlink | err | integração | `PLUGIN_PATH_INVALID` | B-04 | ✅ |
| S-19 | Repositório externo inalcançável | err | integração | `PLUGIN_SOURCE_UNAVAILABLE` | B-04 | ✅ |
| S-20 | `sha` que o repositório não tem (força-push, apagado) | err | integração | `PLUGIN_SOURCE_UNAVAILABLE` | B-04 | ✅ |
| S-21 | Pasta sem `.claude-plugin/plugin.json` válido | err | integração | `PLUGIN_SOURCE_UNAVAILABLE` | B-04 | ✅ |
| S-22 | Busca que estoura o teto de tempo: nada fica no `baseDir` | err | unit | `unavailable` | B-04 | ✅ |
| S-23 | Em todo caminho — sucesso, falha, recusa —, nenhum clone temporário fica no `baseDir` | idem | unit | — | B-04 | ✅ |
| S-24 | A trilha `engine.pluginAdded` de uma entrada externa diz o repositório e o commit de origem | eq | integração | — | B-04 | ✅ |

## A política da URL — B-05, B-06

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-25 | `https://…` com o padrão `https`: buscada | eq | unit | — | B-05 | ✅ |
| S-26 | `file:///…`, `ssh://…`, `git://…`, `http://…` com o padrão: recusadas, e o catálogo diz `unsupportedKind: 'blockedUrl'` | err | unit | `PLUGIN_PATH_INVALID` | B-05 | ✅ |
| S-27 | `file://` com `RC_PLUGIN_SOURCE_SCHEMES=https,file`: buscada | eq | integração | — | B-05 | ✅ |
| S-28 | URL com credencial (`https://u:p@host/r.git`): recusada | err | unit | `PLUGIN_PATH_INVALID` | B-05 | ✅ |
| S-29 | URL que começa por `-` (`--upload-pack=…`): recusada antes do `git`, e o `git` a recebe depois de `--` de qualquer jeito | err | unit | `PLUGIN_PATH_INVALID` | B-05 | ✅ |
| S-30 | `ext::sh -c …` e caminho local cru (`/tmp/x`, `../x`): recusados | err | unit | `PLUGIN_PATH_INVALID` | B-05 | ✅ |
| S-31 | O `git` da busca externa roda com `GIT_ALLOW_PROTOCOL` igual à lista configurada e `GIT_TERMINAL_PROMPT=0` | eq | unit | — | B-05 | ✅ |
| S-32 | `RC_PLUGIN_SOURCE_SCHEMES` vazio, com esquema inventado ou com espaço: o boot recusa | err | unit | `ConfigurationError` | B-05 | ✅ |
| S-33 | Nenhuma linha de log da busca externa contém a URL | eq | unit | — | B-06 | ✅ |

## A atualização pelo nome do catálogo — B-07

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-34 | Plugin externo cujo `plugin.json` tem outro `name`: a checagem acha a entrada pelo nome do catálogo | eq | unit | — | B-07 | ✅ |
| S-35 | O catálogo moveu o `sha` da entrada: a checagem diz que há atualização, com a diferença | est | integração | — | B-07 | ✅ |
| S-36 | Aplicar a atualização de um externo troca o conteúdo e grava o novo commit do marketplace | est | integração | — | B-07 | ✅ |
| S-37 | O marketplace andou sem mexer na entrada: a checagem diz que há commit novo, e aplicar instala o mesmo conteúdo (digest igual) | idem | integração | — | B-07 | ✅ |
| S-38 | Duas aplicações da mesma atualização ao mesmo tempo: uma troca, a outra encontra o já trocado; nenhum diretório meio-escrito | conc | integração | — | B-07 | ✅ |

## A tela — B-08, B-09

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-39 | Entrada `marketplace` mostra "neste marketplace" | eq | integração (web) | — | B-08 | ✅ |
| S-40 | Entrada `git` mostra host e caminho do repositório, sem esquema nem `.git` | eq | integração (web) | — | B-08 | ✅ |
| S-41 | Cada `unsupportedKind` tem o seu texto (`npm`, `pip`, `command`, `blockedUrl`, outro), em `en` e `pt-BR`, e o botão fica desabilitado | eq | integração (web) | — | B-08 | ✅ |
| S-42 | O diálogo de uma entrada externa mostra repositório, pasta, o `sha` curto e o aviso de código de fora | eq | integração (web) | — | B-09 | ✅ |
| S-43 | O diálogo de uma entrada só com `ref` mostra o `ref`; sem nenhum dos dois, diz "a versão atual" | fron | integração (web) | — | B-09 | ✅ |
| S-44 | Falha na instalação externa (`PLUGIN_SOURCE_UNAVAILABLE`, `PLUGIN_PATH_INVALID`) aparece traduzida, com o rastreio, e o diálogo não fecha sozinho | err | integração (web) | `PLUGIN_SOURCE_UNAVAILABLE` | B-09 | ✅ |
| S-45 | A tela do marketplace passa no axe, com a origem lida pelo leitor de tela | eq | integração (web) | — | B-08, B-09 | ✅ |

## De ponta a ponta — B-10, B-11

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-46 | Navegar o marketplace mostra a entrada local, a externa e a não suportada com as origens certas | eq | e2e | — | B-11 | ✅ |
| S-47 | Instalar a externa: o diálogo mostra repositório e commit, e o plugin aparece na lista | eq | e2e | — | B-11 | ✅ |
| S-48 | Instalar a mesma de novo não duplica (o botão diz instalado, ou a lista segue com um) | idem | e2e | — | B-11 | ✅ |
| S-49 | A não suportada tem o botão desabilitado e diz por quê | err | e2e | — | B-11 | ✅ |

---

## Dimensões sem cenário — justificativa

O protocolo exige justificar dimensão vazia, não omiti-la.

| Requisito | Dimensão ausente | Por quê |
|---|---|---|
| O contrato (B-01, B-02) | fron, err, est, conc, idem | é um schema: o que se prova é a forma (S-01, S-02); erro, estado e concorrência são do backend que o preenche |
| A leitura das formas (B-03) | est, conc, idem | função pura sem estado: a mesma entrada dá sempre a mesma origem |
| A política da URL (B-05) | est, conc, idem | decisão pura sobre um texto e uma lista; a concorrência da busca é a da instalação (S-38) |
| A tela (B-08, B-09) | conc, idem | a concorrência e a repetição da instalação são do backend (S-38) e do e2e (S-48) |
| De ponta a ponta (B-10, B-11) | fron, est, conc | as fronteiras e transições estão provadas na integração; o e2e prova o caminho pelo navegador |

---

## Regras

- Cenário descoberto durante a implementação **entra aqui**, não vira teste órfão.
- Cenário coberto muda de estado **na mesma entrega** que o cobriu.
- Todo `err` cita o `code` do [catálogo](../../architecture/shared/04-errors-and-http.md).

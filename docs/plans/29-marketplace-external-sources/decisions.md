# Plano 29 — Decisões em aberto e gaps

Toda decisão que este plano ainda não tomou, e todo gap que impede tomá-la. Existe para
**facilitar a decisão** — e para que nenhuma seja tomada por omissão, que é como um plano acaba
construído sobre uma resposta que ninguém deu.

Plano: [README.md](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Estado:** 🔲 aberta · 🔄 em análise · ✅ decidida · ⛔ travada por terceiro

Decisão em aberto **não** impede planejar; impede **começar a fase** que depende dela.

O usuário pediu o plano em 2026-11-29 ("plano próprio") depois de ver a maior parte do catálogo
oficial marcada como não instalável, e a execução é autônoma: as decisões abaixo foram tomadas na
criação do plano, com o motivo, como o protocolo pede.

---

## F0 — Contrato

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-01 | Quais formas de `source` entram | o que os catálogos reais usam, e o que cada forma pede para instalar | B-01, B-03 | 2026-11-29 · **`url`, `git-subdir` e `github`**, além da string relativa de hoje. Contagem nos dois catálogos da Anthropic: `url` 2 039, `git-subdir` 495, relativa 62, `command` 1. As três entram porque são **git** — a mesma mecânica de clonar e nunca executar do B-47. `npm`, `pip` e `command` ficam fora: pedem rodar um gerenciador de pacotes ou um comando que o catálogo escreveu | ✅ |
| D-02 | A forma da origem no contrato, e como se fixa o commit | se o gerador cobre `oneOf`; o que o catálogo publica além da URL | B-01, B-04 | 2026-11-29 · **campos planos** em cada item: `sourceType` (`marketplace`·`git`·`unsupported`), `repository`, `path`, `pin`, `unsupportedKind` — o gerador só cobre o subconjunto plano. `pin` é o `sha` quando o catálogo publica um (40 hex), senão o `ref`, senão `null`. Busca: `git init` + `fetch --depth 1 <sha|ref|HEAD>` + `checkout FETCH_HEAD`; com `sha`, o `HEAD` tem de ser ele. O GitHub serve `fetch` por `sha` (`uploadpack.allowReachableSHA1InWant`), e um repositório local também | ✅ |

## F1 — Backend

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-03 | Que commit se grava, e quando há atualização | se vale uma migration para o commit do repositório externo | B-04, B-07 | 2026-11-29 · **o do marketplace, como hoje; sem migration.** A atualização segue a regra do B-47: o `HEAD` do marketplace andou → prepara de novo e mostra a diferença. Quem publica um `sha` no catálogo move o catálogo ao mover o plugin. O repositório externo andar sem o catálogo andar não aparece — é o [R-02](README.md#riscos-e-decisões-em-aberto), aceito: seguir o `ref` de terceiro sem o catálogo pedir é exatamente o que fixar no `sha` evita. O repositório e o commit de origem vão na descrição da trilha `engine.pluginAdded`/`engine.pluginUpdated` | ✅ |
| D-04 | A política da URL de uma entrada | quem escreve a URL; que transportes o `git` abre sozinho | B-05 | 2026-11-29 · **esquemas por configuração** — `RC_PLUGIN_SOURCE_SCHEMES`, lista separada por vírgula, padrão `https` —, aplicados duas vezes: na URL (esquema, sem credencial, sem `-` no início) e no `git` (`GIT_ALLOW_PROTOCOL` com a mesma lista, que também segura submódulo e `ext::`). A URL vai depois de `--`. A do marketplace não passa por isso: é do operador, no arquivo da allowlist. Testes e e2e acrescentam `file` para usar repositórios locais, sem rede | ✅ |
| D-05 | Quem confia no repositório de terceiro | se a allowlist deve listar repositórios externos um a um | B-09 | 2026-11-29 · **declarar o marketplace é confiar nos repositórios que o catálogo dele nomeia** — o catálogo oficial é curado, e listar 2 500 repositórios à mão não é uma política que alguém mantém. O que compensa: o diálogo de instalação mostra repositório, pasta e commit antes do clique (B-09), e a trilha os registra. Desligar fontes externas por marketplace fica fora ([README](README.md#não-entra)) | ✅ |
| D-06 | Clone completo, raso ou esparso | o tamanho dos repositórios reais que um `git-subdir` aponta | B-04 | 2026-11-29 · **raso (`--depth 1`), sem esparso.** O esparso pede `git` ≥ 2.25 e um protocolo de filtro que nem todo servidor serve; o raso de um repositório de plugins é pequeno. Se doer, é a próxima otimização, atrás da mesma função | ✅ |
| D-07 | Teto de tempo da busca externa | o tempo de um raso dos repositórios grandes do catálogo | B-04 | 2026-11-29 · **60 s** (o do marketplace é 30 s): o repositório é de terceiro e pode ser maior que um catálogo. Estourado, é `unavailable` — "a fonte não respondeu" — e nada fica no disco ([R-01](README.md#riscos-e-decisões-em-aberto)) | ✅ |
| D-08 | Por qual nome a atualização acha a entrada | se o `name` do `plugin.json` sempre bate com o do catálogo | B-07 | 2026-11-29 · **pelo nome do catálogo**, o último segmento do destino (`marketplacePluginDestination` o monta com ele). Hoje a atualização usa o `name` do manifesto, que num repositório de terceiro pode ser outro — e então a atualização nunca seria achada | ✅ |

### Decididas na execução da F1

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-09 | Um `ref` que não é um nome simples | o que fazer com `main:evil`, `a..b`, `-upload` | B-03 | 2026-11-29 · **a entrada vira `unsupported`**, não cai para o `HEAD`: trocar o `ref` torto pelo `HEAD` instalaria algo que o catálogo não nomeou. O `sha` torto é diferente — é ignorado e fica o `ref` (S-09), porque o `ref` ainda diz o que o catálogo pediu | ✅ |
| D-10 | O `.git` da busca, numa entrada da raiz do repositório | se o diretório de checkout inteiro pode ir para o lugar do plugin | B-04 | 2026-11-29 · **removido antes de preparar**: não é do plugin, entraria no digest e na pasta instalada. Achado pelo agente dos testes; teste no S-13 | ✅ |
| D-11 | Caminho absoluto no `source` de uma pasta do próprio marketplace | o plano 13 juntava qualquer string à raiz do clone | B-04 | 2026-11-29 · **recusado (`PLUGIN_PATH_INVALID`)**, para a pasta do marketplace e para o `path` do `git-subdir` igualmente (S-10): um `source` absoluto não é uma pasta do repositório | ✅ |
| D-12 | O `swap` que falha no segundo `rename` | a pasta preparada ficava para trás | B-07 | 2026-11-29 · **removida no caminho de erro**, depois de devolver o conteúdo antigo — achado lendo o S-38 (duas aplicações ao mesmo tempo); teste com o `rename` falhando | ✅ |

### Decidida no fechamento

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-13 | Um `pnpm verify` por fase, ou o `verify:full` cobrindo as quatro | as fases correram em paralelo (o backend por um agente, o web e o e2e na sessão principal) | fechamento | 2026-11-29 · **um `pnpm verify:full` para o plano**, que roda os sete portões do `pnpm verify` antes dos outros quatro: um `verify` por fase sobre uma árvore que outra frente estava mudando provaria um estado que não existiu, e o portão 7 relê a árvore inteira ([16 · D-31](../16-usage-and-cost/decisions.md), o mesmo caso) | ✅ |

## F2 — Web

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| — | nenhuma decisão em aberto: a forma de mostrar segue o `MarketplaceBrowser` e o diálogo que já existem | — | — | — | — |

## F3 — E2e

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| — | nenhuma decisão em aberto: os repositórios são locais, como na integração do B-47 | — | — | — | — |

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

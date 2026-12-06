# Plano 14 — Decisões em aberto e gaps

Toda decisão que este plano ainda não tomou, e todo gap que impede tomá-la. Existe para
**facilitar a decisão** — e para que nenhuma seja tomada por omissão, que é como um plano acaba
construído sobre uma resposta que ninguém deu.

Plano: [README.md](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Estado:** 🔲 aberta · 🔄 em análise · ✅ decidida · ⛔ travada por terceiro

Decisão em aberto **não** impede planejar; impede **começar a fase** que depende dela.

Todas as decisões abaixo mexem numa tabela cujo desenho o [plano 03](../03-rules-and-audit/README.md)
já fechou com cuidado. A régua para cada recomendação é a mesma: **nenhuma garantia de lá afrouxa** —
append-only por trigger, piso de 2160 horas, purga por janela que se registra na mesma instrução,
leitura escopada por quem pergunta, e "nada é juntado na leitura" quando a resposta é sobre quem
autorizou ([03 · D-15](../03-rules-and-audit/decisions.md#d-15--a-correlação-nasce-com-a-entrada)).

---

## F0 — Contrato

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-01 | Onde gravar o **desfecho** da invocação, e o que dele se grava | quais hooks disparam em cada desfecho e com que campos — o spike da B-01 mede; se o código de saída do `Bash` existe fora do texto do erro | B-02, B-07, B-08 | 2026-12-05 · (a) a mesma tabela: `audit_entries.decision` ganha `concluded`, com `outcome` (`succeeded` · `failed` · `interrupted` · `refused`), `duration_ms` e `exit_code` anuláveis, e input `'{}'` só nessa linha, por `CHECK`; grava-se status, duração e código de saída, nunca a saída. O `refused` pelo `PermissionDenied` e a origem do código de saída seguem o que a B-01 medir | ✅ |
| D-02 | A invocação como unidade é montada no backend ou agrupada no cliente | nenhum técnico — é escolha de onde a paginação fica correta | B-03, B-10 | 2026-12-05 · no backend: a leitura pagina **invocações**, keyset descendente sobre o `seq` da âncora; `GET /audit-entries` continua igual (S-70) | ✅ |
| D-03 | Uma linha do tempo única com `audit_events`, ou dois endpoints | se um cursor composto sobre duas sequências fica simples o bastante para testar | B-03, B-11 | 2026-12-05 · (a) endpoint único `GET /audit/timeline`, itens `invocation` \| `event`, cursor composto; `types=invocations` é a lista só de invocações | ✅ |
| D-04 | De onde vêm a pasta, a conversa, o turno e o título de cada invocação | quanto custa ler títulos do SDK por página de facetas; quantas entradas antigas têm `session_origins` | B-02, B-07, B-09, B-12 | 2026-12-05 · (c) híbrido: entradas novas gravam `workspace_path`, `engine` + `conversation_id` e `prompt_id`; as antigas juntam `session_origins` por melhor esforço, com "pasta não registrada" quando falta; o título é lido do SDK na hora e nunca gravado | ✅ |
| D-05 | Como distinguir "anterior a esta versão", "em execução" e "não concluiu" numa invocação sem desfecho | nenhum técnico — é desenho | B-07, B-10 | 2026-12-05 · `tracks_outcome` na linha `recorded` (`NULL` = anterior), e "em execução" × "não concluiu" derivado na leitura pela porta de sessão viva | ✅ |
| D-06 | O que a trilha diz sobre **quem** e **de onde** | se a resolução pelo celular sabe o aparelho no momento de gravar; se o IP vale o dado pessoal que é | B-09, B-21 | 2026-12-05 · **contra a recomendação**: grava o `device_id` **e o `ip`** na linha de decisão. O IP aparece no detalhe da invocação, para não ser um campo que ninguém lê, e sai com a mesma retenção e purga da linha (ver a seção) | ✅ |
| D-07 | O que responde o endereço de uma invocação que a retenção removeu | se o ULID cunhado pelo domínio é confiável como momento da entrada | B-04, B-13 | 2026-12-05 · `410 AUDIT_ENTRY_PURGED` quando o ULID é anterior ao maior `cutoff` purgado da trilha, `404 AUDIT_ENTRY_NOT_FOUND` quando não é; nunca a contagem da purga | ✅ |
| D-15 | O plano nasce sobre o núcleo neutro do [plano 28](../28-agent-neutral-core/README.md)? | nenhum — as diretivas do 28 (isolamento, regras pelo dialeto, contrato canônico) valem para todo plano não executado | B-01…B-03, B-06…B-10, B-12, B-16, B-18…B-21, B-25…B-29, B-31 | 2026-10-10 · ajuste às diretivas do [plano 28](../28-agent-neutral-core/README.md) (isolamento, regras pelo dialeto, contrato canônico), pedido do usuário: o spike B-01 e o hook de desfecho B-08 são do adapter `adapter/outbound/engines/claude/`, que entrega o desfecho canônico; B-02/B-07 gravam `engine` + `conversation_id` (e mantêm `prompt_id`, que é nosso) no lugar de `claude_session_id`; B-09 passa a `conversation`; B-10/B-31 decidem o `disclosedInput` pelo `kind` `file.read` e pelo `subject`; B-03/B-12/B-19/B-20 filtram e agrupam por `kind`; B-06/B-26 têm o registro de tipos neutro, com os kinds de extensão explicados por `web/src/engines/claude/`; B-16 deixa de ser um catálogo de ferramentas do Claude e explica por `kind`/`label`/`subject`; B-18/B-21/B-25 usam `{agent}`; B-27 usa `/transcripts/:engine/:id/messages`; B-28 tira o diff do backend (`GET /audit/invocations/:id/diff`); B-29 explica a regra pela descrição do `RuleDialect`. D-04, D-08, D-09 e D-13 reescritas no mesmo sentido. 2026-10-10 (revisão dos gaps do 28): três respostas do usuário no 28 foram contra a recomendação que o ajuste acima supôs. **Gramática canônica já** ([28 · D-11, D-18](../28-agent-neutral-core/decisions.md#f5--permissão-pelo-dialeto)): a B-29 mostra o padrão na gramática canônica (`shell(pnpm test:*)`) e a parte que casou vem do domínio de `permission` — parser, casamento e descrição —, não do `RuleDialect`, que só traduz; a regra desligada pela migração mostra o padrão antigo e o motivo (S-152); a frase de `permission.ruleGranted` na B-26 vem da mesma descrição. **Nenhum kind com nome de motor** ([28 · D-10](../28-agent-neutral-core/decisions.md#f6--extensões-isoladas)): a B-06 troca os `claude.*` de extensão por `engine.*` com o motor no payload (`engine.pluginAdded`, `engine.skillSourceToggled`, `engine.diagnosticsProbed`…), explicados pelo registro do núcleo com `{agent}` e, no que for de um motor só, por `web/src/engines/claude/`; as tabelas da extensão mantêm o prefixo `claude_`. **Todo o REST no pacote** ([28 · D-09](../28-agent-neutral-core/decisions.md#f1--porta-de-motor-e-conversa)): as rotas novas da B-03, `GET /audit/invocations/:id/diff` inclusive, nascem em `packages/contracts/schema/http/`, e o web as lê pelos tipos gerados | ✅ |

### D-01 — onde mora o desfecho

Hoje a trilha registra a **intenção** (a linha `recorded`, no `PreToolUse`) e a **decisão** (`allowed`
ou `denied`, quando houve pergunta). O que aconteceu depois — executou, falhou, foi interrompida,
quanto demorou — não é gravado em lugar nenhum: o `PostToolUse` alimenta só o `session_file_states`
do desfazer, e o `PostToolUseFailure` não está registrado (`session-runner.ts`, de propósito: falha
não muda arquivo). O SDK oferece os dois hooks
com `duration_ms` e, no de falha, `error` e `is_interrupt`; oferece também o `PermissionDenied`, que
dispara quando o próprio CLI recusa.

Opções:

- **(a) a mesma tabela, com uma decisão nova.** `audit_entries.decision` ganha `concluded`, e colunas
  anuláveis `outcome` (`succeeded` · `failed` · `interrupted` · `refused`), `duration_ms` e
  `exit_code`. O índice único `(session_id, tool_use_id, decision)` que a `0006` criou já garante
  **um** desfecho por invocação (S-12); a trigger, o piso, a purga e o registro em `audit_purges` valem
  sem uma linha nova de SQL — `audit_purges.trail` só aceita `entries` e `events`, e uma tabela nova
  exigiria mexer nele. Custo: `input` é `NOT NULL`, e repetir o input do `Write` numa terceira linha
  é peso morto — a linha de desfecho grava `'{}'` e uma `CHECK` diz que só ela pode;
- **(b) tabela própria** (`audit_outcomes`), com trigger e piso iguais. Limpa na forma, e cara: uma
  terceira tabela para a purga varrer, a `CHECK` de `audit_purges.trail` alterada, e a garantia de
  append-only escrita pela terceira vez;
- **(c) um `kind` em `audit_events`.** Não serve: evento de conta exige sujeito e rótulo, e o desfecho
  é de uma invocação — o mesmo erro que a própria `audit_events` evitou ao não alargar a outra.

O que se grava do desfecho é a outra metade da pergunta, e a resposta é curta: **status, duração e
código de saída — nunca a saída**. `tool_response` carrega o conteúdo de um arquivo lido, e o `error`
de um `Bash` que falhou carrega o `stderr` dele; nenhum dos dois entra no banco nem no log (S-10). O
código de saída é o gap: o `BashOutput` do SDK `0.3.277` tem `interrupted` e `returnCodeInterpretation`,
**não** tem campo de código, e a hipótese é que ele só exista no começo do texto do `error`
(`Exit code 1`). A B-01 mede; se for só ali, a regra é extrair o número de um prefixo exato e descartar
o texto, e cenário prova que nada além do número sobrevive.

**Recomendação:** (a) — a mesma tabela, `decision = 'concluded'` com `outcome`, `duration_ms` e
`exit_code`, input `'{}'` por `CHECK`; o `PermissionDenied` vira `outcome = 'refused'` se a B-01
mostrar que ele dispara no `deny` de projeto. Nenhuma garantia do plano 03 precisa ser reescrita, e a
pergunta "o que aconteceu com esta invocação" continua respondida por uma tabela só.

### D-02 — a invocação como unidade

A tela quer ver **uma invocação por linha** — registrada, decidida e concluída juntas. Agrupar no
cliente parece barato e quebra a paginação: a página de 50 **linhas** de `GET /audit-entries` corta
uma invocação ao meio, o grupo muda de tamanho conforme o que chegou, e filtro por desfecho ("só as
que falharam") não tem como ser feito sem trazer tudo.

**Recomendação:** no backend. A leitura pagina **invocações** (`GET /audit/timeline?types=invocations`, pela D-03), com o cursor sobre o
`seq` da âncora (a linha `recorded`, ou a mais antiga que restou quando a retenção levou parte dela —
S-30), keyset descendente como a [D-06 do plano 03](../03-rules-and-audit/decisions.md#d-06--paginar-sobre-o-tempo)
manda. `GET /audit-entries` continua existindo, igual, para quem já o chama (S-70).

### D-03 — uma linha do tempo, ou duas listas

Os fatos de conta (`device.*`, `permission.rule*`, `session.resumed/forked`, `session.filesRewound`)
nunca aparecem na tela hoje. Mostrá-los **junto** das invocações é o que faz a trilha contar uma
história: "concedeu a regra às 10:02 → às 10:15 o `pnpm test` rodou sem perguntar".

Opções:

- **(a) endpoint único** `GET /audit/timeline`, itens com `type: 'invocation' | 'event'`, e cursor
  composto `(seqDeInvocação, seqDeEvento)`: cada página toma das duas cabeças por momento, e o cursor
  guarda o menor `seq` consumido de cada lado. Nada se repete nem some, porque cada metade continua
  sendo keyset descendente da sua tabela (S-43); o que pode acontecer com relógio ajustado para trás é
  a **ordem de apresentação** entre as duas fontes inverter — declarado na ajuda (S-45);
- **(b) dois endpoints**, e o cliente intercala. Duas paginações, dois "carregar mais", e a mesma
  intercalação escrita em TypeScript, sem teste de banco.

**Recomendação:** (a). A lista só de invocações é o mesmo endpoint com `types=invocations`,
e filtro que só invocações têm (tool, decisão, desfecho, busca) tira os eventos sozinho (S-44).

### D-04 — pasta, conversa, turno e título

A entrada da trilha tem o `sessionId` **nosso** (a sessão viva), não a pasta, não a conversa do Claude,
não o turno. Juntar na leitura parece resolver com `session_origins`, e não resolve: aquela tabela
guarda **quem abriu** a conversa, e uma retomada **in-place** não escreve linha nova
([backend/05](../../architecture/backend/05-persistence.md#o-que-vai-no-banco-e-o-que-não-vai)) — a sessão
viva da retomada não aparece nela. O evento `session.resumed` também não carrega o `sessionId` vivo.

Opções:

- **(a) gravar com a entrada**, em colunas novas e anuláveis — `workspace_path`, `engine` e
  `conversation_id` (a `ConversationRef` do [plano 28](../28-agent-neutral-core/README.md), pela
  [D-15](#d-15--o-núcleo-neutro-do-plano-28)), `prompt_id` —, preenchidas pelo runner, que sabe as três no momento do hook. É o mesmo princípio da
  D-15 do plano 03: a entrada diz o que foi, sem depender de outra tabela;
- **(b) juntar sempre na leitura**, com `session_origins` e o registro de sessões vivas. Perde as
  retomadas in-place e toda sessão encerrada antes da `0011`;
- **(c) híbrido:** (a) para as entradas novas, e (b) só como melhor esforço para as antigas, com
  "pasta não registrada" quando não houver linha (S-23).

O **título** é outra conversa: é o `summary`/`customTitle` do SDK, e o `summary` é o primeiro prompt.
Copiá-lo para o Postgres é exatamente o que o `transcript-is-never-persisted` do `lint:arch` proíbe
(plano 04, S-28). O título se **lê** do SDK, pela porta do módulo `transcript`, com o cache por
`lastModified` que ele já tem, e falta de título degrada — pasta e data continuam (S-52).

**Recomendação:** (c), com o título lido na hora e nunca gravado. A leitura de `audit` passa a ter duas
portas de saída novas — para `transcript` (título) e para `session` (sessão viva e procedência) —, e a
B-02 desenha as setas em `backend/03`.

### D-05 — o que uma invocação sem desfecho quer dizer

Uma invocação sem linha de desfecho pode ser três coisas diferentes, e a tela precisa dizer qual:

- **anterior a esta versão** — gravada antes de existir o hook de desfecho;
- **em execução** — a sessão está viva e a tool ainda roda;
- **não concluiu** — a sessão morreu (crash, reinício do backend) antes do `PostToolUse`.

Opções para a primeira: uma coluna anulável `tracks_outcome` gravada `true` nas `recorded` novas
(`NULL` = anterior — sem reescrever linha); comparar com o `seq` do primeiro registro pós-migration
guardado numa tabela de metadados; ou uma data de corte por configuração. Para as outras duas: gravar
um desfecho `abandoned` ao encerrar a sessão (não cobre o crash), ou **derivar na leitura** perguntando
ao módulo `session` se a sessão está viva.

**Recomendação:** `tracks_outcome` na linha `recorded` (a linha diz de si mesma que o desfecho era
esperado), e "em execução" × "não concluiu" derivado na leitura pela porta de sessão viva — é o único
caminho que também acerta depois de um crash, quando ninguém pôde gravar nada (S-31, S-32).

### D-06 — quem e de onde

O briefing imagina "aprovado por Fulano no celular". O código diz outra coisa:

- **não há tabela de usuários.** `resolvedBy` é o `sub` do OIDC, que não é nome; e como cada um só lê a
  própria trilha, e ninguém responde a pergunta de outra pessoa (`PERMISSION_NOT_OWNED`), quem aprovou
  é sempre **você** ou ninguém;
- **`origin` existe e está sempre vazio.** `audit_entries` tem `device_id` e `ip` desde a `0003`, e os
  dois gravadores escrevem `null`. `resolvedFrom` diz só `web` ou `mobile`, sem qual aparelho.

Opções: preencher `device_id` na linha de decisão quando a resposta veio de um celular aprovado (o
contexto do aparelho já está autenticado ali), e ligar ao histórico do aparelho do
[plano 17](../17-devices/README.md); preencher também o `ip`; ou deixar como está e dizer "pelo celular".

**Recomendação:** gravar o `device_id` da resposta vinda do celular, com o nome do aparelho lido na hora
(o aparelho pode ser renomeado; a identidade não muda). O **IP não** — é dado pessoal sem uso na tela, e
um campo que ninguém lê é um campo que vaza sem motivo. A história diz "aprovado **por você**, no
celular «Pixel 8»" — sem inventar um nome que o sistema não tem.

**Decidido (2026-12-05), contra a recomendação:** `device_id` **e** `ip`. O IP é o do cliente que
respondeu à pergunta, gravado na linha de decisão (`allowed`/`denied`) pela web e pelo celular; as
linhas `recorded` e `concluded` nascem no hook do agente, sem cliente, e o mantêm `null`. Para que o
campo não seja gravado sem ser lido, o detalhe da invocação o mostra ao lado do aparelho (B-13, B-21).
Ele vive o mesmo tempo que a linha: mesma retenção de 90 dias, mesma purga, e a leitura continua
escopada por quem pergunta — ninguém vê o IP de outra pessoa. O IP vem do endereço da conexão que o
backend já valida; um `X-Forwarded-For` só vale atrás de proxy declarado na configuração, nunca por
confiança no cabeçalho. A ajuda (B-25) passa a dizer que o IP de quem respondeu é gravado.

### D-07 — a invocação que passou dos 90 dias

Um endereço permanente vive mais que a linha: depois de 90 dias a purga a leva. Responder `404` diz
"isto nunca existiu", o que é falso. O [doc 04](../../architecture/shared/04-errors-and-http.md#tabela-de-status-http)
tem o status exato — `410`: "existiu, não existe mais, e não volta". O id é um ULID cunhado pelo
`IdGenerator` do domínio com o momento da entrada, e `audit_purges` guarda o `cutoff` de cada lote.

**Recomendação:** `410 AUDIT_ENTRY_PURGED` quando o momento do ULID é anterior ao maior `cutoff` já
purgado daquela trilha, e `404 AUDIT_ENTRY_NOT_FOUND` quando não é (S-58, S-59). A resposta nunca diz
**quantas** linhas a purga levou — `audit_purges` é da máquina inteira, de todos os usuários (S-55).

### D-15 — o núcleo neutro do plano 28

Em 2026-10-10 o usuário decidiu a ordem — o [plano 28](../28-agent-neutral-core/README.md) inteiro antes
deste — e pediu que os planos não executados seguissem as diretivas dele
([discovery 10 §9](../../discovery/10-nucleo-canonico-e-agentes-isolados.md#9-planos-afetados)). Para a
trilha, isso quer dizer:

- **o que é do Claude mora no anel dele.** Os hooks (`PostToolUse`, `PostToolUseFailure`,
  `PermissionDenied`), o prefixo `Exit code N` e o spike que os mede são do adapter
  `adapter/outbound/engines/claude/`; o núcleo recebe o desfecho canônico (B-01, B-08);
- **a conversa é `{ engine, id }`.** As colunas novas são `engine` + `conversation_id`, nunca
  `claude_session_id`; o `prompt_id` fica, porque é o turno e é nosso (B-02, B-07, B-09); o transcript
  é `/transcripts/:engine/:id/…` (B-27);
- **a ferramenta é o `kind`.** O cliente desenha pelo `kind`, pelo `label` montado pelo backend e pelo
  `subject`; nunca lê o nome nativo nem um campo do input cru (B-16, B-19, B-20, B-21). O que a trilha
  esconde de uma leitura é decidido pelo `kind` `file.read`, não pelo nome `Read` (B-10, B-14, B-31);
- **o diff e o alcance da regra vêm do backend** — o diff pelo `FileChange` do classificador (B-28), a
  parte que casou pela descrição do `RuleDialect` (B-29);
- **o texto do núcleo não nomeia o motor**: `{agent}` onde o nome aparece (B-18, B-21, B-25, B-26).

Nada do que o plano **entrega** muda; muda onde e em que forma ele constrói.

**Revisão de 2026-10-10 (os gaps do 28).** O usuário respondeu as decisões abertas do 28, e três foram
contra a recomendação que os itens acima supuseram. Onde contradizem, vale esta revisão:

- **a regra fala a gramática canônica** ([28 · D-11, D-18](../28-agent-neutral-core/decisions.md#f5--permissão-pelo-dialeto)):
  o padrão é escrito por `kind` (`shell(pnpm test:*)`, `file.edit(src/**)`, `mcp(srv:tool)`), e o parser,
  o casamento e a descrição são do domínio de `permission`. A parte que casou (B-29) e a frase de
  `permission.ruleGranted` (B-26) vêm de lá; o `RuleDialect` só traduz para o motor e não descreve nada.
  A regra que a migração do 28 desligou mostra o padrão antigo e o motivo, sem a parte que casou (S-152);
- **nenhum kind de auditoria tem nome de motor** ([28 · D-10](../28-agent-neutral-core/decisions.md#f6--extensões-isoladas)):
  os do núcleo seguem o módulo (`agentSettings.defaultsChanged`, `mcp.*`), e os de extensão são `engine.*`,
  com o motor no payload (`engine.pluginAdded`, `engine.pluginUpdated`, `engine.pluginToggled`,
  `engine.pluginRemoved`, `engine.skillSourceToggled`, `engine.diagnosticsProbed`). O registro de tipos
  (B-06, B-26) os explica com `{agent}`; o que só um motor tem continua podendo ser registrado por
  `web/src/engines/claude/`. As tabelas da extensão mantêm o prefixo `claude_`;
- **todo o REST no pacote** ([28 · D-09](../28-agent-neutral-core/decisions.md#f1--porta-de-motor-e-conversa)):
  cada rota nova da B-03 — `GET /audit/invocations/:id/diff` inclusive — nasce com schema em
  `packages/contracts/schema/http/` e tipo gerado para o web e o app.

---

## F1 — Backend da trilha

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-08 | Como buscar texto em **todo** o input | o tamanho de um índice de trigramas sobre inputs de `Write` com arquivos inteiros, e o tempo da busca com 100 mil linhas — não medidos | B-07, B-14 | 2026-12-05 · (a) `pg_trgm` com GIN sobre `input::text`, termo mínimo de 3 caracteres, medido antes na B-14; se o índice passar do tamanho da tabela, (b) `ILIKE` com teto e aviso | ✅ |

### D-08 — a busca no input

"Onde foi que ele rodou `rm`?" é a pergunta que a busca responde, e ela precisa alcançar qualquer campo:
comando, caminho, padrão, URL — e o conteúdo de um `Write`, que está no input.

Opções:

- **(a) índice de trigramas** (`pg_trgm`, GIN sobre `input::text`, índice de expressão — `CREATE INDEX`
  não reescreve linha nem toca a trigger), com termo mínimo de três caracteres;
- **(b) `ILIKE` sem índice**, restrito ao usuário e ao período, com teto de linhas examinadas e
  `truncated` na resposta;
- **(c) `tsvector`** — busca por palavra, que erra justamente o que se procura aqui (`--force`,
  `/etc/hosts`, `rm -rf`).

O texto buscado é o **mesmo** que a leitura mostraria: de um `file.read` só o `subject` e a janela da
lista de permissão, decidida pelo `kind` ([D-15](#d-15--o-núcleo-neutro-do-plano-28), S-65) — a busca não pode virar uma forma de descobrir o que a tela esconde.

**Recomendação:** (a), medido antes na B-14 com a fixture de 100 mil linhas e inputs de `Write`
realistas; se o índice passar do tamanho da própria tabela, (b) com teto e aviso na tela. A extensão
entra por migration, com o plano de reversão no topo, como o [backend/05](../../architecture/backend/05-persistence.md#migrations) exige.

---

## F2 — Tela da trilha

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-09 | Onde mora o nome amigável de cada tool, e como aparece uma tool MCP | o que os planos 08 e 15 vão precisar do mesmo mapa | B-16 | 2026-12-05 · só pelo `kind`: nenhum catálogo de ferramentas no web; a tabela por `kind` (ícone e campo à vista) e o `label` traduzido; MCP pelo `subject.server`/`subject.tool` | ✅ |
| D-10 | Visões salvas: por visitante (navegador) ou do usuário no servidor | o que o [plano 06](../06-workbench/README.md) decide sobre preferências no servidor (D-10 e D-13 de lá) | B-23 | 2026-12-05 · no servidor, por usuário, fora da trilha: no store de preferências do plano 06 se existir, senão `audit_saved_views` com teto por usuário e `AUDIT_VIEW_*` | ✅ |
| D-11 | A lista ordena por outra coisa além do momento? | nenhum técnico — é o que a D-06 do plano 03 permite | B-19, B-20 | 2026-12-05 · **contra a recomendação**: a lista ordena também por duração, `kind`, pasta e momento ascendente, com cursor keyset `(chave, seq)` sob um **teto de `seq`** fixado na primeira página — a D-06 do plano 03 continua valendo (ver a seção) | ✅ |
| D-12 | Como a tela aberta fica sabendo de entradas novas | se um stream WebSocket fora de sessão (com `seq` próprio) vale para esta tela | B-24 | 2026-12-05 · **contra a recomendação**: stream WebSocket de trilha, fora das sessões, com `seq` próprio — mudança de contrato nas três pontas (ver a seção) | ✅ |

### D-09 — o nome amigável das tools

Hoje o web traduz sete nomes (`permission.tool.Bash`, `Write`, `Edit`, `MultiEdit`, `NotebookEdit`,
`Read`, `WebFetch`) e o resto vira "Use X". Faltam `Glob`, `Grep`, `LS`, `WebSearch`, `Task`, `TodoWrite`,
`BashOutput`, `KillShell`, `ExitPlanMode`, `NotebookRead` — e toda tool MCP, que chega como
`mcp__<servidor>__<tool>`.

Opções: mapa no backend (devolvido pela faceta); mapa no web, em i18n; mapa no web **com** o campo
principal de cada tool (o que se mostra "à vista": `command` do `Bash`, `file_path` do `Edit`, `pattern`
do `Grep`, `url` do `WebFetch`…) e o ícone.

**Recomendação** (reescrita em 2026-10-10 pela [D-15](#d-15--o-núcleo-neutro-do-plano-28)): **nenhum**
catálogo de ferramentas do Claude no web. O backend já entrega, desde o
[plano 28](../28-agent-neutral-core/README.md), o `kind` canônico, o `label` (`messageKey` + `params`)
e o `subject` de cada invocação; o web tem só a tabela por `kind` (ícone e qual campo do `subject` fica
à vista), e traduz o `label` ([02-i18n](../../architecture/shared/02-i18n.md)). MCP vira "tool, do
servidor MCP X" pelo `subject.server` e `subject.tool`; `other` e o desconhecido caem na linha genérica,
com o nome nativo só como texto. Explicação a mais que só o Claude tenha é registrada por
`web/src/engines/claude/`. Os cards do [plano 08](../08-claude-panel/README.md) e o assistente do
[plano 15](../15-rules-management/README.md) desenham pelo mesmo `kind`.

### D-10 — visões salvas

"Comandos que rodaram sem perguntar nesta pasta, últimos 7 dias" é uma visão que alguém reabre toda
semana. Guardá-la no navegador é simples e fica no aparelho; guardá-la no servidor segue o usuário para
o celular — e a [regra de armazenamento do web](../../architecture/web/04-state-and-data.md#onde-cada-estado-mora)
reserva o `localStorage` para conveniência.

**Recomendação:** no servidor, por usuário, **fora** da trilha (visão é preferência mutável, não fato:
não pode morar numa tabela append-only). Se o plano 06 criar um store de preferências do usuário, as
visões moram nele; se não, uma tabela `audit_saved_views` do lado da leitura de `audit`, com teto por
usuário (S-104) e os códigos `AUDIT_VIEW_*`.

### D-11 — ordenar por outra coisa

A lista ordena do mais novo para o mais antigo, por keyset sobre `seq`. Ordenar por duração, tool ou
pasta exigiria offset ou cursor por outra chave — e a D-06 do plano 03 mostrou por que as duas
alternativas pulam e repetem linha numa tabela que cresce durante a leitura. O ascendente tem o mesmo
defeito.

**Recomendação:** só por momento, descendente. O que o usuário quer quando pede "mais antigo primeiro" é
**chegar** a um ponto do passado: um controle "ir para data" (que ajusta o `to`) resolve sem furar a
paginação. Agrupar (por sessão, turno, pasta, tool) é a outra metade do pedido, e mantém a ordem dentro
de cada grupo (B-19). A ajuda diz por que não há "ordenar por".

**Decidido (2026-12-05), contra a recomendação:** a lista ordena por **momento** (descendente, o
padrão, e ascendente), **duração**, **`kind`** e **pasta**, sem reabrir a D-06 do plano 03:

- o cursor é keyset sobre `(chave, seq)` — `seq` desempata, e as chaves são imutáveis depois de
  gravadas (a duração é da linha `concluded`, a pasta e o `kind` da âncora);
- a primeira página fixa um **teto de `seq`** (o maior visível naquele momento), que o cursor carrega;
  as páginas seguintes só leem `seq ≤ teto`. A leitura é um retrato: escrita nova não entra no meio da
  janela lida, porque não entra na lista — chega como "N novas" pelo stream da [D-12](#d-12--entradas-novas-com-a-tela-aberta),
  e trazê-las recomeça a lista com um teto novo. Fica a mesma ressalva que a D-06 do 03 já aceita
  para a transação em voo, que commita depois com `seq` menor;
- invocação sem a chave (sem desfecho, logo sem duração; entrada antiga sem pasta) vai para o fim,
  nos dois sentidos;
- ordenar por chave que só invocações têm (duração, `kind`, pasta) tira os eventos da linha do tempo,
  como os filtros da S-44; momento ascendente mantém os eventos, com o cursor composto da D-03 sob o
  mesmo teto;
- ordenar por outra chave que não o momento desliga o agrupamento, exceto agrupar pela mesma chave
  (pasta ou `kind`) — grupo e ordem dizem a mesma coisa, e o grupo continua o mesmo ao carregar mais;
- cursor de uma ordenação usado com outra é `400 INVALID_INPUT`, como o cursor adulterado;
- cada ordenação ganha índice próprio, verificado pelo plano de execução com a fixture de 100 mil
  linhas, como a B-10 já exige para os filtros.

O "ir para data" fica, porque continua sendo o caminho mais curto para um ponto do passado.

### D-12 — entradas novas com a tela aberta

A trilha cresce enquanto alguém a lê. Opções: consulta periódica leve (`GET /audit/timeline` com
`after=<seq do topo>`, só contagem), apenas com a aba visível; ou um stream WebSocket de trilha — que o
[protocolo](../../architecture/shared/05-websocket-protocol.md) só admite com `seq` próprio, fora das
sessões, e que seria mudança de contrato nas três pontas.

**Recomendação:** consulta periódica a cada 15 s, só com a aba visível e só quando o período não está
fechado no passado (S-107, S-108), mostrando "N novas" sem mexer na rolagem. O ganho de um stream não
paga a mudança de contrato para uma tela de consulta.

**Decidido (2026-12-05), contra a recomendação:** stream WebSocket de trilha. É mudança de contrato:
[05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) e
`packages/contracts/schema/` mudam na mesma entrega, com backend, web **e** mobile — o app não tem a
tela, mas o decodificador dele aceita os quadros novos sem quebrar. O desenho:

- assinatura **fora das sessões**, escopada pelo usuário do token: só chegam as entradas e os eventos
  dele;
- `seq` próprio do stream, e a reassinatura informa o último recebido — o backend reenvia o que
  faltou, sem perder nem duplicar; lacuna maior que o que ele guarda responde "recarregue";
- o quadro traz só o aviso (o `seq` da trilha e o tipo), nunca o input — a tela busca pela rota
  da lista, que aplica a lista de permissão e o escopo;
- a tela assina só com a aba visível e quando o período não está fechado no passado (S-107, S-108);
  o aviso "N novas" não mexe na rolagem (S-106).

---

## F3 — Eventos e exportação

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-13 | Para onde leva "ir ao ponto exato da conversa" | se o [plano 08](../08-claude-panel/README.md) terá uma rota de conversa endereçável por `toolUseId` quando este plano chegar à F3 | B-27 | 2026-12-05 · os dois, nessa ordem: o painel do plano 08 quando existir, a tela de histórico até lá; `aroundToolUseId` no transcript, `INVALID_INPUT` quando o bloco não está lá | ✅ |
| D-14 | Exportar a trilha: formato, teto, se a exportação é auditada, e se há exportação agendada | a [ADR](../../architecture/shared/00-decisions.md) que o plano 03 exigiu antes de qualquer task de exportação | B-30, B-31, B-32 | 2026-12-05 · JSON Lines e CSV do recorte filtrado; teto de 10 000 invocações (`AUDIT_EXPORT_TOO_LARGE`); CSV neutralizado contra fórmula; input pela lista de permissão da tela; `audit.exported` gravado antes do primeiro byte; **sem** exportação agendada. A ADR é a próxima livre em `00-decisions` — a 019 que o plano citava já foi usada (hoje seria a 026) | ✅ |

### D-13 — o ponto exato da conversa

Da invocação, o usuário quer ver **o que o Claude estava fazendo** quando pediu a tool: a mensagem
anterior, o raciocínio, o que veio depois. O `toolUseId` é o id do bloco `tool_use` dentro da mensagem do
transcript, então o ponto é localizável.

Opções: a tela de histórico que já existe (`/history/$conversationId`), com um parâmetro que rola até a
mensagem; o painel de conversa do plano 08 no workbench, com a aba da pasta; ou os dois, conforme o que
existir. Do lado do servidor, `GET /transcripts/:engine/:id/messages` (a conversa como `{ engine, id }`, pela
[D-15](#d-15--o-núcleo-neutro-do-plano-28)) ganha `aroundToolUseId` — página de
mensagens em volta daquela, pelo mesmo cache do plano 04.

**Recomendação:** os dois, nessa ordem de preferência — o painel do plano 08 quando ele existir, a tela
de histórico até lá —, e `aroundToolUseId` como parâmetro do transcript, com `INVALID_INPUT` quando o
bloco não está lá (S-121), como o cursor que sumiu já responde
([backend/03](../../architecture/backend/03-modules.md#transcript)).

### D-14 — exportar

O [plano 03](../03-rules-and-audit/README.md) deixou a exportação fora com uma condição explícita:
"superfície nova de vazamento… se aparecer, vira ADR antes de virar task". Apareceu — é pedido do
usuário. O arquivo exportado carrega o input exato, e o input de um `Write` é um arquivo inteiro.

As perguntas: formato (CSV para planilha, JSON Lines para ferramenta); teto (a exportação é síncrona e
sai por streaming); se exportar é fato da trilha; se existe exportação agendada.

**Recomendação:** JSON Lines e CSV, o recorte filtrado, **teto de 10 000 invocações** por arquivo com
`AUDIT_EXPORT_TOO_LARGE` acima (a tela diz a contagem antes e sugere estreitar — S-135); CSV com as
células neutralizadas contra injeção de fórmula (S-130); o `Read` com a mesma lista de permissão da
tela (S-131). **Exportar é fato da trilha**: `audit.exported`, com o filtro e a contagem, gravado
**antes** do primeiro byte — trilha indisponível não exporta (S-129). **Sem exportação agendada**: é um
arquivo com a história inteira da máquina saindo sozinho, sem ninguém olhando, que é o contrário do que
a trilha existe para garantir. A ADR nasce na B-30.

---

## F4 — E2E

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| — | *(nenhuma decisão em aberto — a fase depende só do que as anteriores decidirem)* | — | — | — | — |

---

## Decididas na execução

Decisões que a execução precisou tomar, sem pergunta ao usuário (execução autônoma pedida em
2026-12-05). Cada uma diz o que mudou e onde.

| ID | Decisão | Resultado | Estado |
|---|---|---|---|
| D-16 | De onde sai cada desfecho, depois do spike da B-01 | 2026-12-05 · medido ([discovery 01 §15](../../discovery/01-descoberta-claude-agent-sdk.md#15--o-desfecho-de-cada-invocação-2026-12-05)): `PostToolUse` → `succeeded`; `PostToolUseFailure` → `failed`, com o código de saída do prefixo exato `Exit code N`; **nenhum** hook de desfecho para as três recusas nem para a interrupção, e `PermissionDenied` não disparou em caso nenhum. Por isso `refused` sai da mensagem `system/permission_denied` do stream (o `deny` de projeto), e `interrupted` sai do próprio runner, que sabe que interrompeu: cada invocação já autorizada e sem desfecho ganha `interrupted`, com a duração desde o `PreToolUse`. Recusa pelo `canUseTool` não grava desfecho: a decisão `denied` já diz que não rodou, e a leitura mostra "não executou" (`notRun`). O hook `PermissionDenied` fica registrado e escreve o mesmo `refused` se um dia disparar. O SDK falso deixou de disparar `PostToolUse` para o que foi negado (pelo `canUseTool` ou pelo hook), como o CLI medido | ✅ |
| D-17 | Qual coluna diz o aparelho que respondeu (a B-09 pedia decidir) | 2026-12-05 · `resolved_by_device_id`, que o [plano 17](../17-devices/README.md) já grava; `device_id` da `0003` continua nulo, para não haver duas colunas dizendo a mesma coisa. O IP (D-06) vai em `ip`, só na linha de decisão | ✅ |
| D-18 | Onde mora o teste do registro de tipos de evento (S-05) | 2026-12-05 · com o registro, na B-26 (F3): o teste compara `AUDIT_EVENT_KINDS` do domínio com o registro do web, e o registro só existe quando a tela os explica. A B-06 entrega a regra escrita em `backend/03 · audit`; a S-05 passa a ser cenário da B-26 | ✅ |
| D-19 | Chaves de tradução em lote | 2026-12-05 · `pnpm i18n:set <patch.json>` (`scripts/i18n-set.mjs`), pela regra 10 do `AGENTS.md`: o plano acrescenta centenas de chaves, e cada fase as põe num passo revisado, já formatadas | ✅ |
| D-20 | O IP atrás de proxy (S-153) | 2026-12-05 · nova variável `RC_TRUSTED_PROXIES` (IPs separados por vírgula, vazia por padrão). Vazia, o IP é o par TCP e o `X-Forwarded-For` nunca é lido; com um proxy declarado, vale o último salto que ele acrescentou. O cálculo é do gateway no handshake (`clientAddress`), então o endereço do terminal (plano 12) passa a seguir a mesma regra | ✅ |
| D-21 | O texto em que a busca procura (D-08, S-65) | 2026-12-05 · `input::text` da linha âncora, com o índice de trigramas. Medido com 100 mil linhas realistas: tabela 53 MB, índice 16 MB (menor que a tabela, então fica o índice); termo raro em 2,5 ms pelo índice, termo comum em 0,6 ms andando o índice do dono até 51 linhas. Um `file.read` só tem no input o caminho e a janela — o que a tela mostra; o conteúdo lido nunca é gravado. Um motor cuja leitura levasse mais no input precisaria que o adapter o normalizasse | ✅ |
| D-22 | O período e o filtro de pasta na ordenação por duração | 2026-12-05 · a ordem por duração é guiada pela linha de desfecho, então o período filtra o `at` dela e a pasta a que ela gravou; a busca olha o input da invocação (a linha de desfecho não tem input). O retrato fixa quem está na lista e em que ordem; o estado de cada invocação é lido na hora | ✅ |
| D-23 | Os eventos de conta na linha do tempo, por sessão e por pasta | 2026-12-05 · a pasta alcança os `session.*`, que gravam a pasta no `subject_label`; a sessão alcança o `session.filesRewound`, que a grava em `details.sessionId`. Os demais eventos não dizem pasta nem sessão e saem com esses filtros. O filtro `ruleId` (os links da tela de regras) entra como filtro só de invocação | ✅ |
| D-24 | O que o aviso da trilha ao vivo diz que mudou | 2026-12-05 · a linha `recorded` é `new` (uma invocação começa, ou um fato da conta); decisão e desfecho são `updated`. O repositório de eventos passa a devolver o `seq` gravado, e os três gravadores avisam pelo `AUDIT_FEED` em memória, que o `AuditModule` exporta: só o aviso, nunca a linha | ✅ |
| D-25 | O que a command palette oferece da trilha (S-83, S-111) | 2026-12-05 · os comandos da tela e do item aberto — buscar, próxima e anterior (`j`/`k`), fechar o detalhe (`Esc`, que devolve o foco à linha), copiar o link, limpar os filtros. As ações de cada linha (copiar input, filtrar por sessão, tipo, ferramenta ou pasta, abrir a regra) ficam no menu de contexto da linha e nos botões do detalhe, que são as mesmas; a palette não age sobre uma linha que não está aberta | ✅ |
| D-26 | O teclado da lista | 2026-12-05 · as setas são da linha com foco (o `onKeyDown` do botão da linha); `j`/`k` são comandos globais da tela, para que andem de qualquer lugar sem mover duas vezes | ✅ |
| D-27 | Os fatos de arquivo e de orçamento em `/audit` | 2026-12-05 · as seções `FileFacts` e `BudgetFacts` continuam abaixo da trilha até a B-26 (F3), quando o registro de tipos explica cada fato dentro da própria linha do tempo e elas saem | ✅ |
| D-28 | As chaves de tradução da tela | 2026-12-05 · no máximo três segmentos, como o `i18n.spec` exige: `audit.chipDecision.*`, `audit.storyOutcome.*`, `audit.filterField.*` e afins; um segmento não começa por dígito (`audit.period.days7`); sem sufixo de plural — a contagem vai em `{{count}}`. A tela antiga saiu inteira, e as chaves dela que nada mais lia foram apagadas | ✅ |
| D-29 | Voltar da página de um item para a lista, no celular (S-97) | 2026-12-05 · a lista guarda, em memória da aba, onde estava rolada ao abrir o item, e a devolve quando a mesma busca tem as linhas de novo. O elemento que rola é o do `ScreenFrame`, marcado com `data-screen-scroll` | ✅ |
| D-30 | Os links antigos para `/audit` | 2026-12-05 · a search lê ainda `sessionId`, `toolName` e `ruleId` (links já colados, o plano 17, a tela de regras); quem gera link passa a escrever `session`, `tool` e `rule` | ✅ |
| D-31 | Os fatos de arquivo e de orçamento em `/audit`, revisitando a D-27 | 2026-12-06 · as seções `FileFacts` e `BudgetFacts` **ficam** abaixo da trilha: são as vistas dedicadas dos planos 07 e 16, com o que a frase da linha do tempo não repete (de → para de uma mudança, os valores de um orçamento). A linha do tempo já explica cada um desses fatos pelo registro de tipos (B-26); as seções continuam sendo a lista inteira de cada assunto | ✅ |
| D-32 | Como o web chega ao ponto da conversa (B-27) | 2026-12-06 · o painel abre a conversa pela cauda, como sempre, e lê páginas anteriores até a chamada estar na tela, então rola até ela e a marca; não pede a página `aroundToolUseId`, que deixaria um buraco entre ela e o fim da conversa que o acompanhamento ao vivo do painel completa. O backend serve `aroundToolUseId` (contrato em `backend/03 · transcript`) para quem lê uma página só. O pedido de mostrar a chamada vai pela URL do workbench (`around`, só com `conversation`) a um store pequeno do painel. Os fatos `session.resumed`/`forked` passam a gravar o motor em `details.engine`, para levarem de volta à conversa; os anteriores não oferecem o link | ✅ |
| D-33 | A mensagem de uma exportação que a trilha não grava (S-129) | 2026-12-06 · erro próprio, `INTERNAL_ERROR` com `audit.error.exportUnrecorded` ("a exportação não pôde ser gravada na trilha, então nada foi exportado"), em vez do `audit.error.unavailable` que a S-129 citava, cujo texto diz que nada pôde rodar — verdade para uma ferramenta, não para um arquivo | ✅ |
| D-34 | O diff montado só da trilha (B-28, S-123) | 2026-12-06 · `recordedDiffOf` no domínio de `session`: o "antes" é `unavailable · noSnapshot` (a trilha guarda a chamada, nunca os arquivos), a edição mostra os trechos substituídos e a escrita o texto inteiro. O detalhe ganha `sessionLive` (opcional no contrato) e, com a sessão viva, "abrir a sessão" leva ao painel, onde está o diff com os arquivos | ✅ |
| D-35 | O que "Exportar seleção" exporta (B-32) | 2026-12-06 · a seleção da lista é o filtro dela — a lista não tem multisseleção. Um botão "Exportar" no cabeçalho e o comando `audit.export` na palette exportam o que a lista mostra; a contagem vem do resumo, que conta o mesmo recorte | ✅ |
| D-36 | O título da tela | 2026-12-06 · volta a ser "O que rodou na sua máquina" / "What ran on your machine": a F2 o trocara por "Trilha de auditoria" só no lote de chaves, sem decisão, e o título é o que a navegação, a ajuda e os e2e de outros planos já nomeiam. A frase de propósito nova fica — a tela agora mostra tudo, não só o que rodou sem perguntar | ✅ |
| D-37 | Como o e2e interrompe um comando que já roda (S-149) | 2026-12-06 · o SDK falso ganhou `[hold:ran]`: segura a vez **depois** dos hooks, com o comando autorizado e sem desfecho — o `[hold]` de sempre segura antes deles, como a ferramenta anunciada e ainda não perguntada. A spec espera a invocação estar na trilha, em execução, antes de interromper | ✅ |
| D-38 | Achados do e2e na tela (S-143) | 2026-12-06 · o axe reprovou o chip vermelho sobre o próprio tom (4,19:1 no tamanho do chip) e o input exato que rola sem receber foco: o chip passa a marcar o tom com borda, e o bloco do input recebe foco. Um link antigo (`sessionId`, `toolName`, `ruleId`) é lido nos nomes novos e os antigos saem do endereço | ✅ |

## Ao decidir

1. Marque a linha com ✅ e preencha **Resultado**: a data, a escolha e o que ela muda.
2. Atualize o documento normativo correspondente — ou abra uma
   [ADR](../../architecture/shared/00-decisions.md), quando a decisão muda uma escolha de
   arquitetura. Decisão registrada só aqui é decisão que o resto do repositório não conhece.
3. Rode `pnpm plan progress 13`: o contador desta tabela sai daqui, no
   [progresso do plano](progress.md) e no [progresso geral](../progress.md).
4. Decisão que **bloqueia** fase sai da tabela de bloqueios do
   [progresso geral](../progress.md) no mesmo momento.

## Convenções

- `D-nn` é sequencial **no plano inteiro** e nunca é reaproveitado — decisão descartada mantém
  o número, com o motivo em **Resultado**.
- Fase sem decisão em aberto **diz isso**, com uma linha própria. Silêncio não é ausência.
- Decisão descoberta durante a execução entra aqui; a mudança que ela causou no plano vai para o
  [progresso](progress.md). Uma é a escolha, a outra é o efeito.

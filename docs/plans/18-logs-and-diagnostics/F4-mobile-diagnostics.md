# F4 — Logs e saúde no app

Plano: [18 — Logs e diagnóstico](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F3](F3-health-screen.md) — e, de fato, das rotas e do contrato `diag.logs.*` da
[F1](F1-log-backend.md), das rotas da saúde da F3 e do desenho das telas do web da
[F2](F2-logs-screen.md) e da F3, que esta fase repete.
**Entrega:** as duas telas do web no app Flutter
([D-18](decisions.md#d-18--o-app-ganha-a-tela-de-logs),
[D-19](decisions.md#d-19--o-app-ganha-a-tela-de-saúde)):

- **Logs**, só para o operador: lista, JSON expansível, filtros, seguir ao vivo, a cadeia de um
  `traceId`, "ver nos logs" a partir de todo erro do app, o nível do backend e a exportação pelo
  compartilhamento do sistema;
- **Saúde**, para todo usuário autenticado: o resumo, cada item com a explicação e o que fazer, o
  ping, "Este aparelho", a sonda do Claude para o operador e o relatório para compartilhar.

---

## Por quê

O seguir ao vivo foi para o WebSocket ([D-04](decisions.md#d-04--seguir-ao-vivo-long-poll-http-stream-no-websocket-ou-sse)),
e com ele o contrato `diag.logs.*` chega ao Dart de qualquer forma. O usuário decidiu que o app não
só o entende, mas o mostra — e, com a saúde, responde no celular a "está tudo bem?" e a "por que
isto falhou?", longe da máquina. É uma exceção deliberada ao "Não entra" do
[plano 06](../06-workbench/README.md#não-entra), restrita às duas telas deste plano.

A fase vem depois da F3 por ordem de validação, não de dependência de código: as telas do web, já
verdes, são a referência de comportamento, e os cenários do app são os mesmos com o idioma do
Flutter.

A navegação segue a [D-08](decisions.md#d-08--logs-e-saúde-uma-entrada-ou-duas): uma entrada
"Logs e diagnóstico", que abre a Saúde, com Logs ao lado. A tela de diagnóstico que já existe no app
(05 · B-11, o `debug` deste aparelho) fica como está e passa a ser alcançável também a partir da
Saúde, no painel "Este aparelho".

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-37 — A feature no app: dados, operador e o seguir ao vivo 🔲

`mobile/lib/features/diagnostics/`, na estrutura de
[mobile/02](../../architecture/mobile/02-folder-structure.md) e no estado de
[mobile/03](../../architecture/mobile/03-state-and-data.md):

- `data/` com as rotas HTTP da B-04 (capacidades, consulta, facetas, rastreio, exportação, nível) e
  os DTOs gerados do schema;
- o seguir ao vivo sobre o socket que o app já tem: `diag.logs.follow` a partir do cursor da página,
  `seq` contíguo, `gap` e `reset` como estados, e **reassinar** na reconexão — nunca remendar
  (S-146); frame `diag.logs.*` sem assinatura é descartado (S-131);
- providers para capacidades, consulta paginada nos dois sentidos, facetas, rastreio, nível; resposta
  antiga depois da troca de filtro é descartada (S-139);
- o papel vem de `GET /diagnostics/capabilities`: quem não é operador não dispara consulta nem
  assinatura.

### B-38 — A tela de logs no app 🔲

Página na navegação do app ([mobile/04](../../architecture/mobile/04-ui.md)), com o mesmo conteúdo da
B-17 e da B-18 no idioma do Material:

- lista com `ListView.builder` (só o visível é construído), uma linha por registro com hora, chip de
  nível, módulo, `op`, mensagem; tocar expande o JSON em árvore, com copiar valor e copiar linha
  (S-136);
- `[REDACTED]` como marca com a explicação, sem ação de revelar; `truncated` e `unparsed` marcados;
- os quatro estados, e o cabeçalho "desde o reinício às HH:MM" e "N linhas saíram por espaço"
  (S-138);
- quem não é operador vê, no lugar da lista, por que o log do backend é do operador, e a ajuda (S-137);
- filtros numa folha inferior: nível, módulo e `op` por facetas com contagem, período com atalhos,
  termos com `!`, chips de `traceId`/`sessionId`/`userId` e "limpar" (S-139).

### B-39 — Seguir ao vivo no app 🔲

O botão "seguir" liga a assinatura da B-37:

- linhas novas entram no fim; rolar para cima pausa a rolagem automática e mostra "N linhas novas"
  (S-140);
- app em segundo plano **solta** a assinatura, e ao voltar reassina do último cursor sem duplicar
  (S-140) — a bateria e o socket não pagam por uma lista que ninguém vê;
- teto de linhas na vista, com aviso; `gap` e `reset` como divisores traduzidos; teto de assinaturas
  (`DIAG_LOG_FOLLOW_LIMIT`) explicado na barra da lista (S-141);
- socket caído com o seguir ligado: a barra diz, e a reconexão reassina sozinha (S-146).

### B-40 — Rastreio, "ver nos logs", nível e exportar no app 🔲

- tocar num `traceId` abre a cadeia em tela cheia: camadas, pares com duração, pendurada e erros
  destacados (S-142);
- o estado de erro comum do app ganha "copiar id do rastreio" e, para o operador, "ver nos logs",
  que abre a tela filtrada pelo `traceId` do envelope (S-142);
- nível do backend para o operador: o atual e o configurado, "elevar", "voltar", quem mudou, e o
  aviso permanente enquanto estiver acima do `LOG_LEVEL` ([D-06](decisions.md#d-06--mudar-o-nível-do-backend-em-execução),
  S-143);
- exportar baixa o `.jsonl` da rota da B-14 — mesma redação, mesma trilha — e abre o compartilhamento
  do sistema (S-144); copiar link não existe no app (não há URL), e a ajuda diz.

### B-43 — A saúde no app: dados e ritmo 🔲

Em `mobile/lib/features/diagnostics/data/`, as rotas da B-05 e da B-28 — `GET /diagnostics/health` e
`POST /diagnostics/health/run` —, com os DTOs gerados:

- o relatório chega já filtrado por papel pelo backend ([D-09](decisions.md#d-09--quem-vê-o-quê-na-saúde));
  o app não esconde nada que recebeu, nem pede o que não pode ver (S-149);
- "verificar de novo" respeita o `429` com `Retry-After`: o botão fica desabilitado até lá, com a
  explicação (S-152); dois toques seguidos fazem uma chamada só;
- a última verificação boa fica em memória para o estado de backend inalcançável (S-150).

### B-44 — A tela de saúde no app 🔲

Página "Saúde", a que a entrada "Logs e diagnóstico" abre, com o conteúdo da B-29:

- **resumo** no topo — "tudo certo" ou "N problemas", a hora da verificação e "verificar de novo" —,
  e os itens por categoria (uma por motor de `GET /engines`, com o `displayName`), os com problema
  primeiro (S-148);
- cada item: chip de estado, o que mede, e em `warn`/`fail` **a explicação e "o que fazer"**
  traduzidas; detalhes recolhíveis; "verificar só este"; para o operador, "ver nos logs" com o
  `traceId` da execução, que abre a tela da B-38 (S-148);
- backend inalcançável: a tela diz "o backend não responde", mostra a última verificação boa e tenta
  de novo com recuo (S-150);
- atualização automática a cada 60 s só com o app em primeiro plano e a tela visível; de volta do
  segundo plano, verifica na hora ([D-16](decisions.md#d-16--cache-e-frequência), S-151);
- os quatro estados, sem pular layout.

### B-45 — Ping, "Este aparelho", sonda e relatório no app 🔲

- **ida e volta**: o `diag.ping` como item, com tempo medido e histórico das últimas; com o socket
  caído, o botão explica por que está desabilitado (S-154);
- **Este aparelho**: versão do app e do backend, protocolo, conectado desde, reconexões, último
  `gap`, limites anunciados no `connection.ready`, diferença de relógio com o servidor, idioma — e o
  atalho para a tela de diagnóstico do 05 · B-11, que liga o `debug` deste aparelho (S-155);
- **sonda do Claude** para o operador, com o aviso de custo antes do toque: a ação é da extensão
  (`mobile/lib/engines/claude/`), registrada no item do motor pelo registro de motores do app — a
  tela não a importa ([D-17](decisions.md#d-17--ajuste-às-diretivas-do-plano-28)); segunda sonda em
  curso é o `409` explicado (S-153);
- **relatório**: "compartilhar" em markdown e em JSON pelo compartilhamento do sistema, com o mesmo
  conteúdo e a mesma redação da B-30 — sem raiz alheia, e linhas de log só no relatório do operador
  (S-156).

### B-41 — Ajuda, i18n e acessibilidade das duas telas no app 🔲

- ajuda traduzida em `en` e `pt-BR` (ARB), com o conteúdo da B-23 e da B-31 adaptado ao app: na de
  logs, que o `debug` **deste aparelho** é a tela de diagnóstico que já existe (05 · B-11), e não
  esta; na de saúde, cada item — o que mede, por que importa, o que fazer —, e que a sonda do Claude
  consome o plano;
- zero literal apresentável, `Semantics` e tooltip em todo controle de ícone, alvo de toque mínimo,
  tamanhos de fonte do sistema respeitados (S-145);
- nenhum nome de motor fora de `mobile/lib/engines/` (`pnpm neutral:check`);
- log estruturado das bordas da feature em `debug`, como manda
  [mobile/05](../../architecture/mobile/05-logging.md) — sem o conteúdo das linhas que leu, pela
  mesma regra do R-02.

---

## Cenários cobertos

S-131, S-136…S-146, S-148…S-156.

---

## Critério de conclusão

```bash
pnpm verify
```

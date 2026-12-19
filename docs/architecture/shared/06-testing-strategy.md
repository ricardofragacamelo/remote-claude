# Estratégia de testes

Duas regras estruturais, antes de qualquer outra coisa:

1. **Teste nunca fica ao lado do fonte.** Sem `*.spec.ts` vizinho do `.ts`.
2. **Tudo que é construído gera os três níveis: unit, integração e e2e.** Não são níveis
   alternativos, e não é "quando couber". Ver [Todo entregável gera os três níveis](#todo-entregável-gera-os-três-níveis).
3. **Enumere o máximo de cenários possível** — não só o caminho feliz. Ver
   [Como enumerar cenários](#como-enumerar-cenários).
4. **Cobertura mínima de 90 % em todas as dimensões**, nas três pontas. Ver [Cobertura](#cobertura).
5. **A tarefa só está pronta quando toda a validação passa.** Ver
   [Definition of Done](10-definition-of-done.md).

Voltar para o [índice transversal](README.md).

---

## Onde o teste mora

| Ponta | Fonte | Testes |
|---|---|---|
| Backend | `backend/src/` | `backend/test/unit/` · `backend/test/integration/` |
| Web | `web/src/` | `web/test/unit/` · `web/test/integration/` |
| Mobile | `mobile/lib/` | `mobile/test/unit/` · `mobile/test/widget/` · `mobile/integration_test/` |
| E2E | — | `e2e/` (raiz do repositório) |

A árvore de testes **espelha** a do fonte:

```
backend/src/application/session/start-session.use-case.ts
backend/test/unit/application/session/start-session.use-case.spec.ts
```

**Por quê separado:** o requisito veio do projeto, e tem uma consequência boa — a suíte de
unit consegue rodar contra a API pública do módulo sem acesso privilegiado ao interior dele.
Teste que só passa porque está na mesma pasta está testando implementação, não comportamento.

> Exceção de toolchain: no Flutter, `mobile/test/` e `mobile/integration_test/` já são
> separados de `lib/` por convenção da própria linguagem. Nada a fazer além de manter a
> subdivisão `unit/` e `widget/`.

---

## Todo entregável gera os três níveis

Qualquer coisa construída — endpoint, evento WS, tela, use case, regra de domínio, adapter —
sai acompanhada de **unit, integração e e2e**. Não existe "esse é simples demais para testar",
nem "o e2e a gente faz depois". Depois não chega.

| Você construiu | Unit | Integração | E2E |
|---|---|---|---|
| Regra de domínio | a regra e todos os ramos de erro | — (não tem I/O) | o fluxo que a exercita |
| Use case | orquestração, com portas fakeadas | com adapters reais | o fluxo do usuário |
| Endpoint HTTP | validação e mapeamento de erro | controller + filter + banco real | a chamada pela porta do usuário |
| Evento / comando WS | mapper e redutor | gateway com socket real | o fluxo interativo completo |
| Repositório | mapper domínio ↔ row | SQL contra Postgres real | coberto pelo fluxo acima |
| Hook / componente web | lógica e estados | com MSW e store reais | o clique do usuário |
| Tela Flutter | notifier | widget + providers reais | `integration_test` |

Quando um nível genuinamente não se aplica (regra pura não tem integração), isso é **declarado
no PR**, não omitido em silêncio.

---

## Como enumerar cenários

"Máximo de cenários possível" não é convite a escrever teste aleatório até cansar. É um
método. Para cada unidade, percorra as seis dimensões abaixo — nesta ordem:

### 1. Partições de equivalência
Entradas que o código trata do mesmo jeito. Um teste por partição, não um por valor.

### 2. Valores de fronteira
Onde o bug mora. Zero, um, limite exato, limite ± 1, vazio, máximo, estouro.
`seq` no limite do ring buffer; prompt no tamanho máximo; timeout no instante exato.

### 3. Caminhos de erro — todos
**É aqui que a dimensão `branches` da cobertura reprova.** Cada `throw`, cada `catch`, cada
retorno de erro precisa ser alcançado por um teste. Neste sistema o caminho de erro é o que
não pode falhar: permissão negada, timeout, workspace fora da allowlist, socket caído,
`AGENT_UNAVAILABLE`.

### 4. Transições de estado
Para tudo que tem máquina de estados (sessão, permission request, connection): teste cada
transição **válida** e pelo menos uma **inválida** por estado. `interrupt` em sessão já
fechada; `permission.resolve` em request expirado.

### 5. Concorrência e ordem
O que acontece quando duas coisas chegam juntas, ou fora de ordem.
Dois clientes resolvendo a mesma permissão; dois prompts simultâneos; evento com `seq`
repetido no replay; resposta chegando depois do timeout.

### 6. Idempotência e repetição
O que acontece quando a mesma coisa chega duas vezes. É obrigatório para tudo que envolve
`requestId`, `seq` ou retry — ver
[o contrato](05-websocket-protocol.md#o-fluxo-de-permissão).

> **Regra prática:** se a sua lista de cenários tem só caminho feliz e um erro genérico, você
> parou na dimensão 1. Faltam cinco.

---

## Os três níveis

### Unit — rápido, isolado, sem I/O

Testa uma unidade com **todas** as dependências externas substituídas por duplo.

| | |
|---|---|
| **Alvo principal** | `domain/` e `application/` (backend); hooks e funções puras (web); use cases e notifiers (mobile) |
| **Pode tocar** | nada externo: sem rede, sem disco, sem banco, sem timer real |
| **Deve rodar em** | < 10 ms por teste |

A cobertura mínima é global e está definida em [Cobertura](#cobertura).

### Integração — componentes reais conversando

Testa a junção, com as dependências **de verdade** dentro do processo ou em container.

| | |
|---|---|
| **Alvo** | repositórios contra Postgres real, controllers com o container do Nest de pé, gateway WS com socket real, adapter do Agent SDK |
| **Banco** | **Postgres 18 via testcontainers**. Nunca SQLite, nunca mock. Ver [ADR-004](00-decisions.md#adr-004--testcontainers-para-testes-de-integração) |
| **Agent SDK** | fake controlável que emite `SDKMessage` roteirizados — não gasta cota nem depende de rede |
| **Isolamento** | cada teste em transação com rollback, ou schema dedicado. Nunca compartilhe estado entre testes |

Por quê Postgres real: banco em memória mente sobre transação, constraint, tipo, colação e
concorrência. Um teste que passa no SQLite e quebra no Postgres é pior que teste nenhum.

### E2E — o sistema inteiro, pela porta do usuário

Fica em `e2e/`, na raiz.

| Alvo | Ferramenta | O que sobe |
|---|---|---|
| API + WebSocket | Playwright (API mode) | backend real + Postgres (testcontainers) + Agent SDK fake |
| Web | Playwright | tudo acima + web buildado |
| Mobile | `integration_test` do Flutter, em `mobile/` | app real contra backend real |

> O e2e de mobile não cabe em `e2e/`: exige emulador e toolchain Dart. Fica em
> `mobile/integration_test/`, mas os **cenários** são escritos em `e2e/scenarios/` e
> compartilhados, para que web e mobile testem o mesmo comportamento. Eles viajam até o app por
> `--dart-define`, não por leitura de arquivo: num device não existe repositório para ler.
> Ele **não é portão obrigatório** — ver [por quê](#por-que-o-e2e-de-mobile-não-bloqueia).

**E2E não usa o Claude de verdade.** O Agent SDK é substituído por um fake roteirizado.
Teste e2e precisa ser determinístico; o Claude não é — e cada execução custa dinheiro.

**Os roteiros do fake não são escritos à mão.** São capturados de execuções reais do SDK e
commitados como fixtures — inclusive a assimetria medida no spike, em que 6 tool calls
produziram 6 hooks e apenas 2 `canUseTool`. Fake escrito de memória prova que **o fake**
funciona: ele não pode ser otimista a respeito de um stream que ele mesmo inventou. Gravar
fixture é, portanto, ferramenta do repositório, não tarefa manual.

**O backend roteirizado é _um_ Claude.** O que o replay diz ele grava no store de conversas que o
mesmo backend lê — como o `persistSession: true` grava —, sob a conversa que as opções nomeiam
(nova, continuada no mesmo arquivo, ou bifurcada), com ids **próprios** a cada turno, como o CLI.
E escreve os arquivos que a gravação escreveu, no diretório em que a sessão roda. Então o
histórico, a retomada, a recarga do `gap` e o desfazer são provados sobre o que o **próprio
produto** produziu na execução, nunca sobre um transcript ou um arquivo plantado pelo teste
([plano 04, F5](../../plans/04-transcript-and-resume/F5-e2e.md)).

**Os limites têm uma stack própria, ao lado da principal.** Cada execução de `pnpm test:e2e` sobe,
sobre o mesmo Postgres e o mesmo Keycloak, um **segundo backend e um segundo web** com os limites
apertados — teto de **2** sessões, **20 s** de ociosidade, **20** frames por segundo (o número do
produto), um minuto para responder permissão e a janela de login recente para aprovar um celular no
**piso**, um minuto (`LIMITS_STACK` em `scripts/lib/stack.mjs`; na principal ela fica no teto, porque
muitas specs aprovam um celular minutos depois de entrar — [plano 17, B-24](../../plans/17-devices/F4-e2e.md)). Os
números de que o resto da suíte precisa são o oposto desses: um TTL de segundos na stack principal
encerraria sessões de qualquer spec que parasse para esperar, e um ritmo de vinte faria os cenários
que estouram o ring buffer levarem um minuto cada. A suíte lê os endereços dela em `e2e/.env`
(`RC_LIMITS_*`), o app os recebe por `--dart-define`, e a execução `--live` não a sobe
([plano 05, F4](../../plans/05-hardening-operations/F4-e2e.md)). Dois cenários dela mudam o que o
**provedor de teste** faz — encurtar o token de um client, encerrar as sessões de um usuário —, pela
administração do Keycloak local, e desfazem o que mudaram; o produto nunca fala com ela.

**O push tem um provedor de teste na execução web.** O backend roteirizado serve, ao lado dele, um
dublê do provedor de push (`backend/test/e2e/push-provider-double.ts`), e a execução hermética do web
aponta para ele as três configurações de push, com uma credencial gerada na hora
(`pushProviderDouble` em `scripts/lib/stack.mjs`). Nada do produto é trocado: a credencial é lida, a
asserção assinada e trocada, o corpo montado e enviado pelo código do próprio backend — só o servidor
do outro lado é o dublê, e a suíte lê de volta o que atravessou ([plano 17, B-26](../../plans/17-devices/F4-e2e.md)).
A stack de limites e as execuções do app ficam com o provedor `.invalid` (ou o real, com `--push`).

**O email e o webhook têm dublês, e o agendamento uma porta, no backend roteirizado.** Nas execuções
web e do app (não na viva), o backend roteirizado serve, no próprio processo, um servidor SMTP
(`backend/test/e2e/mail-provider-double.ts`, em `/e2e/mail-double`: as mensagens, `accept`/`refuse`/`silent`)
e um receptor de webhook em `127.0.0.1` (`backend/test/e2e/webhook-receiver-double.ts`, em
`/e2e/webhook-receiver`: as chamadas e a fila de respostas), nas portas livres que o runner escolheu
(`mailProviderDouble` e `webhookReceiverDouble` em `scripts/lib/stack.mjs`). O `RC_MAIL_*` chega ao
backend por `--set`, a senha do dublê e o cabeçalho secreto do receptor em arquivos `600`, e a allowlist
da execução ganha a seção `webhooks:` do receptor antes do boot. A porta `/e2e/schedules`
(`backend/test/e2e/schedules-door.ts`) grava o próximo horário de uma agenda no passado — e, para o
perdido, o `last_evaluated_at` uma hora atrás —, e o job, no intervalo de 1 s da stack, o encontra:
nenhum ramo de teste no produto, nenhum relógio falso. As duas suítes usam as mesmas portas, o app pelo
web da stack em `/api` ([plano 37, B-18](../../plans/37-workflow-mail-webhook-schedule/F5-e2e.md),
[D-61…D-63](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f5--e2e)). O backend de limites
não serve dublê nenhum e olha as agendas no teto de 5 min.

**Os diagnósticos têm uma porta de teste no backend roteirizado.** `backend/test/e2e/diagnostics-door.ts`
serve, em `/e2e/diagnostics`, os dois botões de que o e2e do plano 18 precisa e que nenhuma porta do
produto tem: uma **rajada de log** escrita pelo logger do próprio produto (linhas largas que empurram
o buffer, e depois linhas numeradas que o seguir ao vivo carrega até a tela), e cada **dependência da
saúde** — banco, allowlist, a CLI do agente padrão, a credencial de push, o provedor de identidade —
respondendo como se tivesse caído, uma por vez. O check roda, lê a porta dele e julga; só a resposta
da porta é do dublê. Nenhum container da stack é parado, então nenhuma spec espera o Docker
([plano 18, F5](../../plans/18-logs-and-diagnostics/F5-e2e.md)). A stack de teste também encurta para
um minuto o limiar do nível elevado (`RC_LOG_LEVEL_ELEVATED_WARN_MINUTES`, o piso), para o `warn` da
saúde chegar dentro de uma spec.

Existe **uma** suíte separada, `e2e/smoke-live/`, que roda contra o Claude real. Não roda em PR
e **não roda em nightly**: roda **sob demanda**, porque não há credencial do Claude no CI nem
máquina ligada à noite. A consequência está dita e não é confortável — o risco de o fake divergir
do SDK real passa a ser mitigado por **disciplina**, então rodar o `smoke-live` é item explícito
do Definition of Done de qualquer mudança no adapter do Claude. Se não estiver escrito lá, não
acontece.

Rodado por `pnpm test:e2e:live:report`, a falha não morre num terminal: vira **issue** com o rótulo
`smoke-live` (ou comentário na que já está aberta), e a execução verde não faz nada — nem fecha
issue. Agendamento continua fora: a [D-12 do plano 01](../../plans/01-live-session/decisions.md)
foi mantida na [D-11 do plano 05](../../plans/05-hardening-operations/decisions.md).

**Um timeout intermitente em specs sem relação entre si é pista, não ruído.** O plano 27 viu
`chat-layout.spec.ts`, `claude-panel-phone.spec.ts`/`claude-panel-sessions.spec.ts` e
`live-history.spec.ts` — de três planos diferentes (08, 09, 22) — estourarem o teto de 120 s em
`locator.click`, sempre em specs que conferem texto estático logo após o carregamento da página,
nunca nas mesmas exatas, sob carga variável. A tentação é aceitar como "instabilidade sob carga" e
seguir — mas o rastro do Playwright mostrou um botão preso no texto de reserva do i18n ("the
agent"), nunca atualizado para "Claude Code": a variável que guarda o `GET /engines` resolvido
(`web/src/shared/i18n/agent-names.ts`) não é reativa por si (nada no React assina um módulo-nível),
então um componente que já renderizou uma vez antes dela chegar fica preso até algum outro
re-render incidental acontecer — o que a maioria das telas tem de sobra, e por isso nunca aparecia
fora do e2e. Três execuções nunca fecharam 154/154 porque a causa era real, não a carga; o teto de
120 s nunca precisou mudar. Specs "instáveis" que sempre falham no mesmo tipo de asserção, mesmo
trocando qual teste exatamente falha a cada rodada, merecem o trace antes de qualquer reinício.

---

## Cenários e2e obrigatórios

Estes cobrem os caminhos que, se quebrarem, tornam o produto inútil:

1. Autenticar → listar workspaces → abrir sessão → enviar prompt → receber resposta completa.
2. **Permissão pelo web:** Claude pede tool → web mostra → usuário aprova → tool executa.
3. **Permissão pelo mobile:** mesmo fluxo, com o web só observando o `permission.resolved`.
4. **Corrida de permissão:** web e mobile respondem juntos → primeira vence, segunda recebe `ack`.
5. **Timeout de permissão:** ninguém responde → `deny` automático → sessão continua coerente.
6. **Reconexão com replay:** derruba o socket no meio do turno → reconecta com
   `resumeFromSeq` → nenhum evento perdido, nenhum duplicado.
7. **Reconexão com gap:** fora por tempo suficiente para estourar o ring buffer → cliente
   detecta `gap: true` e recarrega o transcript.
8. **Interrupt:** tool longa em execução → `session.interrupt` → para e a sessão volta a `idle`.
9. **Workspace negado:** tentar abrir caminho fora da allowlist → `403 WORKSPACE_NOT_ALLOWED`.
10. **Multi-cliente:** web e mobile na mesma sessão → ambos veem o mesmo stream, na mesma ordem.
11. **Limites:** máquina no teto, sessão ociosa encerrada, cliente que martela, token que expira no
    meio do turno → a tela diz **o que aconteceu**, traduzido, e nada fica esperando uma resposta
    que não vem ([plano 05 · S-41…S-45, S-78, S-79](../../plans/05-hardening-operations/scenarios.md)).

---

## A dimensão motor (plano 28, ADR-025)

Desde o núcleo neutro de agente, a matriz de cenários de uma sessão ganha uma dimensão a mais, ao
lado das seis de [Como enumerar cenários](#como-enumerar-cenários): **motor**. Nenhum cenário sobre
`AgentSessionHandle`/`AgentEnginePort` — uma sessão abre, um prompt enfileira, uma chamada de
ferramenta passa pela permissão, `interrupt` encerra um turno preso, `close` é idempotente — prova
a abstração do port rodando só contra o Claude: prova, na melhor das hipóteses, que **o adapter do
Claude** está certo. O portão de neutralidade (`pnpm neutral:check`) prova que o núcleo não _fala_
de um motor; só um segundo motor de verdade, com outras ferramentas e menos capacidades, prova que
ele não _depende_ de um.

O backend constrói esse segundo motor só para teste — `backend/test/fakes/engine/`, nunca
alcançável por um build de produção — e roda a mesma bateria universal contra os dois, pela porta do
gateway real. O [testing do backend](../backend/07-testing.md#a-dimensão-motor--a-suíte-de-contrato-da-porta-plano-28-b-43)
tem o detalhe: o que entra na bateria universal, o que fica específico do Claude e por quê, e como um
motor real futuro (Codex, Copilot — discovery 03) se encaixa no mesmo molde.

Web e app herdam a mesma dimensão pela porta do usuário (plano 28, B-44/B-45): a mesma conversa,
pelo mesmo motor de teste, tem que desenhar cada `kind` igual ao do Claude, com os controles de
capacidade ausente simplesmente **não existindo** — nunca desabilitados, nunca mostrando o nome de
um motor onde hoje se lê "Claude". Até lá, o princípio vale como regra para qualquer tela que
leia `capabilities` ou `kind`: nada ali pode supor que o motor é o Claude, só que ele é _um_ motor.

---

## Cobertura

**Mínimo de 90 % em todas as dimensões, nas três pontas.** Dimensão significa cada uma das
quatro métricas — abaixo de 90 % em qualquer uma delas, o build falha:

| Dimensão | O que mede |
|---|---|
| `statements` | comandos executados |
| `branches` | **cada lado de cada `if`, `?:`, `&&`, `switch`, `??`** |
| `functions` | funções invocadas |
| `lines` | linhas executadas |

`branches` é a que realmente importa e a que costuma reprovar. É fácil ter 95 % de linhas e
60 % de branches: basta nunca testar o caminho de erro. Neste sistema, o caminho de erro é
exatamente o que não pode falhar — permissão negada, timeout, workspace fora da allowlist,
socket caído.

### Configuração

O portão é por projeto **e** global. Não existe média que compense: um módulo em 70 % não é
salvo por outro em 99 %.

```jsonc
// vitest.config.ts — backend e web
coverage: {
  provider: 'v8',
  thresholds: {
    statements: 90, branches: 90, functions: 90, lines: 90,
    perFile: true,          // o portão vale POR ARQUIVO, não só no agregado
  },
}
```

No Flutter, o equivalente é `flutter test --coverage` com verificação do `lcov.info` —
`node scripts/mobile.mjs coverage`, que lê o relatório e sai com a verdade, porque o
`flutter test` sozinho escreve o arquivo e para por aí.

**Nesta ponta a barra é sobre `lines`, e só.** O `lcov.info` que o `package:coverage` escreve
carrega registros `DA` e nada mais: não há `BRDA` nem `FN`, então `branches` e `functions` não
existem para medir em Dart. Está registrado como risco R-06 do
[plano de bootstrap](../../plans/00-bootstrap/README.md#riscos-e-decisões-em-aberto), não
escondido — e o que compensa a falta é a
[matriz de cenários](../../plans/00-bootstrap/scenarios.md): é ela, não o número, que garante
que o caminho de erro foi exercitado.

### A cobertura é medida sobre unit + integração juntos

Rodar só unit e exigir 90 % empurra o código para teste artificial de adapter. O portão
considera as duas suítes somadas — cada camada é coberta pelo nível que faz sentido para ela
(ver a tabela em cada `*-testing.md` de ponta). E2E **não** conta para a cobertura: ele valida
comportamento de ponta a ponta, não linha executada.

### O que fica fora da medição

Excluir é decisão explícita e justificada no config — não use `/* istanbul ignore */` espalhado
pelo código:

- Arquivos gerados (tipos de `packages/contracts`, código Dart gerado, `*.g.dart`).
- `main.ts` / `bootstrap` — coberto pelo e2e.
- Wiring puro de framework (`*.module.ts`) — sem lógica para cobrir.
- Arquivos de definição de tipo (`*.d.ts`), barris (`index.ts`), constantes.
- `mobile/lib/l10n/` gerado.

Qualquer outra exclusão precisa de comentário dizendo **por que** aquele arquivo não pode ser
testado. Na prática, "não dá para testar" quase sempre significa "está acoplado demais" — e a
resposta certa é refatorar, não excluir.

### Cobertura não é qualidade

90 % é piso, não meta. Teste que executa a linha sem afirmar nada sobre o resultado sobe a
métrica e não protege ninguém. O portão existe para impedir código não testado de entrar, não
para provar que o código está correto — isso quem faz são os [cenários obrigatórios](#cenários-e2e-obrigatórios)
e os cenários de cada ponta.

---

## Regras que valem nos três níveis

- **Nome descreve comportamento, não implementação.**
  `denies permission when the request has expired` ✅
  `should call resolve()` ❌
- **Arrange / Act / Assert** explícito, com linha em branco entre os blocos.
- **Uma razão para falhar por teste.** Vários `expect` sobre o mesmo ato, tudo bem;
  vários atos, não.
- **Sem `sleep`.** Espere condição (`waitFor`), nunca tempo. Teste com `sleep` é flaky por
  construção. Timer é sempre falso (fake timers).
- **Sem ordem entre testes.** Cada um monta e derruba o próprio estado.
- **Sem teste `skip` no main.** Ou conserta, ou apaga, ou vira issue com link no código.
- **Teste flaky é bug P1.** Quarentena por no máximo uma sprint, depois conserta ou remove.
- **Fixture é dado mínimo.** Use builders com default (`aSession().withStatus('running')`),
  não JSON gigante colado.
- **Nunca teste contra o Claude real** fora de `e2e/smoke-live/`.

---

## O que NÃO precisa de teste

Escrever teste onde não há risco só cria custo de manutenção:

- Getter/setter e DTO sem lógica.
- Wiring de framework (`@Module`, providers) — o teste de integração já cobre.
- Estilo e layout visual — use snapshot só quando a regressão visual for real risco.
- Biblioteca de terceiro. Teste o **seu** uso dela, não ela.

---

## Portões de CI

| Portão | Roda quando | Falha bloqueia merge |
|---|---|---|
| Lint + typecheck | todo push | sim |
| Unit (3 pontas) | todo push | sim |
| Cobertura ≥ 90 % em 4 dimensões, por arquivo | todo push | sim |
| Integração (testcontainers) | todo PR | sim |
| E2E web + API | todo PR | sim |
| E2E mobile | sob demanda (`pnpm test:e2e:mobile`) | **não** — ver abaixo |
| Paridade de chaves i18n | todo push | sim |
| Contrato WS ↔ Dart gerado | todo push | sim |
| `smoke-live` contra o Claude real | **sob demanda** — sem nightly (`pnpm test:e2e:live:report`) | não (abre issue) |

### Por que o e2e de mobile não bloqueia

Ele **existe**, é escrito, e roda com um comando: `pnpm test:e2e:mobile` sobe a mesma stack
efêmera e executa o `integration_test` contra ela. O que ele não é, é obrigatório.

Emulador mais build Gradle custa minutos e gigabytes por execução — o suficiente para inviabilizar
a máquina de quem está desenvolvendo. Verificação cara demais para caber no ciclo de correção é
verificação que alguém acaba desligando, e portão desligado é pior que portão declarado opcional.
Está declarado, com o custo dito: [R-07 do plano de bootstrap](../../plans/00-bootstrap/README.md#riscos-e-decisões-em-aberto).

O que compensa a falta: o mesmo cenário roda no navegador, contra o mesmo backend, em todo PR —
e os **cenários** são um arquivo só, lido pelas duas pontas ([`e2e/scenarios/`](#e2e--o-sistema-inteiro-pela-porta-do-usuário)),
de modo que uma expectativa nova chega às duas de uma vez.

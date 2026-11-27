# F1 — PTY

Plano: [12 — Terminal integrado](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F0](F0-decision.md).
**Entrega:** o módulo `terminal` no backend — um shell de verdade na pasta aberta, com ambiente sem
os segredos do backend, perfis, shell integration, limites, reconexão com scrollback, e nenhum
processo que sobreviva a quem o abriu; a trilha de abrir, reanexar e fechar, sem nenhuma tecla; e o
subprocesso do Claude, que hoje herda os segredos do backend, deixando de herdá-los.

---

## Por quê

O backend inteiro antes da tela porque as garantias moram aqui: a tela pode ser qualquer uma, o
ambiente do shell não. E o ambiente vem cedo (B-07) porque o achado que ele corrige já existe no
subprocesso do Claude ([D-10](decisions.md#d-10--o-ambiente-do-subprocesso-do-claude)) — a B-13
reusa a mesma função.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-06 — O módulo `terminal`: domínio e política ✅

Módulo novo, nas quatro camadas ([criando um módulo](../../architecture/backend/03-modules.md#criando-um-módulo-novo)),
registrado no catálogo e no diagrama de fronteiras: `terminal` consulta `auth` (principal),
`workspace` (resolver a pasta) e escreve em `audit`. Nada de `@nestjs/*` em `domain/terminal/`.

- Entidade `Terminal` com estados `starting → running ↔ detached → exited`; transição inválida é
  erro de programação.
- `TerminalPolicy`, pura: quem abre (interruptor → origem web → step-up, nessa ordem, parando no
  primeiro que falha), limites por usuário e da instalação, dimensões. O step-up guarda abrir e
  reanexar — não a vida de um shell já aberto.
- Configuração com piso e teto ([D-06](decisions.md#d-06--limites-e-ttl)):
  `RC_TERMINAL_MAX_PER_USER`, `RC_TERMINAL_MAX_CONCURRENT`, em `.env.example` com comentário.

### B-07 — O ambiente dos processos filhos sem os segredos do backend ✅

`childEnvironment(base, policy)` — função pura em `domain/shared/`, recebendo por parâmetro as
chaves que o schema de configuração declara (o domínio não conhece o schema; quem as passa é a
infraestrutura). Duas políticas:

- **terminal — lista de permissão:** `PATH`, `HOME`, `USER`, `LOGNAME`, `SHELL`, `LANG`, `LC_*`,
  `TZ`, `TMPDIR`, `XDG_*`, `SSH_AUTH_SOCK`; define `TERM=xterm-256color`, `COLORTERM=truecolor` e a
  marca do terminal; fallback de `LANG` e `HOME`. O shell é aberto como **shell de login**, que relê
  o perfil do usuário — é o que devolve a ele o próprio ambiente, sem devolver o do backend;
- **agente — lista de negação** (`agentPolicy`, nome neutro — [D-14](decisions.md#d-14--ajuste-às-diretivas-do-plano-28)): a da
  [D-10](decisions.md#d-10--o-ambiente-do-subprocesso-do-claude), usada pela B-13 para o subprocesso
  do Claude.

O teste lê as chaves **do schema**: variável nova de configuração é testada sem ninguém lembrar.
Regra de `semgrep` nova: spawn de PTY (e o `env` do `sdk-options.factory`) só com um valor que saiu
de `childEnvironment` ([segurança estática](../../architecture/shared/09-code-quality.md#segurança-estática)).
A lista de [redação](../../architecture/shared/03-logging.md#redação-o-que-nunca-vai-para-o-log) não
muda — o que muda é que o segredo deixa de chegar ao filho.

### B-08 — O adapter de PTY ✅

Fecha a [D-04](decisions.md#d-04--node-pty-e-a-distribuição) e a parte de servidor da
[D-05](decisions.md#d-05--os-bytes-no-websocket). Porta `PtyPort` em `application/terminal/ports/`,
adapter em `adapter/outbound/terminal/` — o único lugar que importa `node-pty`
(`dependency-cruiser`, [regras de arquitetura](../../architecture/shared/09-code-quality.md#backend--dependency-cruiser)).

- `node-pty` em `onlyBuiltDependencies` do `pnpm-workspace.yaml`, com o comentário do porquê;
  carregado dinamicamente e **só** se o terminal estiver ligado para alguém; ligado e não
  carregável → o boot não sobe.
- `cwd` = a pasta resolvida pelo `ResolveWorkspaceUseCase` (regra, existência, realpath, é
  diretório) — a allowlist decide onde o shell **nasce**, e só isso.
- Saída: decodificador UTF-8 com estado; coalescência numa janela curta com teto por frame; pausa do
  PTY acima da marca alta do `bufferedAmount` do socket e retomada abaixo da baixa — uma enxurrada
  não pode derrubar a connection que também leva a sessão do Claude
  ([backend/06 · Fan-out](../../architecture/backend/06-realtime.md#fan-out)).
- Fechar: `SIGHUP` ao grupo de processos do PTY e `SIGKILL` depois do prazo; o que o usuário
  desacoplou (`nohup`, `setsid`) sobrevive, como a ADR-017 diz. Matar um PTY morto não lança.
- O programa em primeiro plano (o `process` do `node-pty`) alimenta `terminal.titleChanged` — é o
  que dá título à aba e nome à confirmação de fechar.
- Log de I/O em `debug` com `terminalId`, pid, tamanhos e código de saída — nunca bytes.

**Fechada (2026-11-26).** O que faltava: S-49…S-51 pelo gateway real (`terminal-open-guards.gateway.spec.ts`
— o `pwd` confirma o realpath; fora da raiz, link que escapa, inexistente, arquivo e raiz alheia);
S-53/S-54 contra um PTY real (um `é` partido em duas leituras chega inteiro; bytes inválidos viram
U+FFFD e o stream segue) — integração, não unit como a matriz dizia; S-56/S-57 num `yes` de verdade
(`terminal-flood.gateway.spec.ts`: 2 MiB de saída, um `diag.ping` no meio responde, `Ctrl-C` e o
terminal responde de novo); S-62 em unit, com o carregador de `node-pty` injetável no
`ptyPortFactory`. Dois achados de execução:

- **`node-pty` não lança para um shell que não existe** — faz `fork`, o `execvp` falha no filho, e
  devolve um terminal que morre na hora com código 1. O adapter passou a conferir, antes do spawn,
  que o caminho é um arquivo executável; é isso que torna real o caminho `spawnFailed` de S-52.
- **A pausa do PTY não segurava o que já tinha sido lido**: até um frame inteiro (64 KiB) parado no
  coalescedor saía no tique seguinte, para um socket já atrasado — a causa do teste "pauses and
  resumes delivery" que falhava sob carga (ciclo 3 do histórico). O `FrameCoalescer` ganhou
  `hold()`/`release()`, e `pause()`/`resume()` do handle os chamam; o limite do teste não mudou.

### B-09 — Os casos de uso e o registro em memória ✅

`OpenTerminal`, `AttachTerminal`, `WriteTerminalInput`, `ResizeTerminal`, `CloseTerminal`, sobre um
registro **em memória** (`Map<TerminalId, …>`), como o de sessões: é estado de processo e morre com
ele ([backend/04 · Ciclo de vida](../../architecture/backend/04a-claude.md#ciclo-de-vida-e-recursos)).

- A vaga do limite é **reservada** antes do spawn e devolvida se ele falhar: duas aberturas
  simultâneas nunca passam do teto.
- `seq` atribuído num ponto só, por terminal, independente do da sessão.
- `close` repetido pelo dono é `command.accepted`, sem segunda linha na trilha (o registro guarda o
  terminal que saiu por alguns minutos para responder isso); id desconhecido é `TERMINAL_NOT_FOUND`.
- `resize` para o tamanho atual não reenvia `SIGWINCH`.
- Frames de terminal contam no `maxFramesPerSecond` como qualquer frame
  ([limites](../../architecture/shared/05-websocket-protocol.md#limites-por-connection)) e **não** em
  `maxAttachedSessions` — terminal não é sessão.

**Entregue:** `TerminalRegistry` (reserva por caller e por instalação, `require`/`requireLive`,
nunca `FORBIDDEN` — ver a correção abaixo), e os cinco casos de uso
(`backend/src/application/terminal/`). `OpenTerminalUseCase` reutiliza o `ResolveWorkspaceUseCase`
do módulo `workspace` diretamente (sem porta própria): o `cwd` do terminal passa pelo mesmo portão
que o de uma sessão. Nenhum `TerminalAuditPort` ainda — a trilha é da B-12, que estende estes casos
de uso quando existir, e não o contrário.

**Decisão corrigida durante a execução:** `scenarios.md` (S-71, S-85) e a descrição da B-10 acima
diziam `FORBIDDEN` para um terminal de outra pessoa; o contrato já fechado em F0
([04-errors-and-http](../../architecture/shared/04-errors-and-http.md), `TERMINAL_NOT_FOUND`) manda
as duas respostas iguais, para não confirmar que o terminal existe — o mesmo padrão do D-17 do
plano 01 para sessões. Os dois documentos foram corrigidos para `TERMINAL_NOT_FOUND`; nada no
código mudou, só a prosa que estava desatualizada.

**Estados parciais (🔄), à espera do gateway (B-10) ou da trilha (B-12) para fechar:**
S-71/S-72 (o mecanismo de recusa é unit, a resposta pelo socket real é da B-10),
S-75 (o fechamento idempotente está provado; a linha única na trilha é da B-12),
S-76/S-77 (a reserva síncrona antes do `await` torna a corrida estruturalmente impossível, provado
em unit; a concorrência num socket real é da B-10). S-74 é a única inteiramente unit e fecha aqui.

**Fechada (2026-11-26)** junto com a B-12: S-75 tem a linha única de fechamento na trilha.
`CloseTerminalUseCase` passou a devolver o `terminal.exited { closedByUser }` para depois do ack
(`afterAck` do `ContractCommandHandler`) — desde a guarda `alreadyExited` da B-11, o fechamento pelo
usuário fixava o motivo e **ninguém** anunciava o fim ao cliente.

### B-10 — Gateway, `GET /terminals` e a reconexão com scrollback ✅

Fecha a [D-07](decisions.md#d-07--reconexão-scrollback-e-quem-vê).

- Handlers em `adapter/inbound/ws/terminal/`: validam, autorizam por connection (terminal de outra
  pessoa → `TERMINAL_NOT_FOUND`, igual a um id inexistente — [04-errors-and-http](../../architecture/shared/04-errors-and-http.md)),
  chamam o caso de uso. Sem regra no gateway ([backend/06](../../architecture/backend/06-realtime.md)).
- `GET /terminals?folder=` (Bearer): os terminais vivos **do chamador** naquela pasta, com
  `enabled`, a janela de step-up (`satisfiedUntil` calculado do token da requisição, para o web
  pedir a reautenticação antes de tentar) e os limites. `401`/`400`/`403` como no resto.
- Scrollback: um terminal headless por PTY (`@xterm/headless`), alimentado pela mesma saída;
  reanexar manda o estado serializado e o `seq` de onde a saída viva continua. Teto de linhas
  configurado (`RC_TERMINAL_SCROLLBACK_LINES`). Só em memória.
- Uma connection vê: reanexar de outra **toma** o terminal — a anterior recebe `terminal.detached` e
  o `input` dela é recusado com `TERMINAL_LOCKED`. Reanexar de outra connection exige step-up.

**Entregue até aqui:** a medição do D-07 (ver `decisions.md`) confirmou a opção **b** — o mirror
headless não custa mais que um ring de bytes crus, e reconstrói a tela alternativa do `vim`
corretamente (S-82, provado contra a biblioteca real) e respeita o teto de scrollback (S-83). A
cadeia de portas e adapters que **b** precisa já está pronta e testada: `TerminalMirrorPort` +
`XtermHeadlessMirrorPort` (`adapter/outbound/terminal/`, isolado por `xterm-headless-is-isolated`,
mesma forma do `node-pty-is-isolated`); `TerminalBroadcaster` + `HubTerminalBroadcaster`, sobre um
novo `TerminalHub` (`infrastructure/websocket/terminal-hub.ts`) — fan-out de zero ou uma connection
por terminal (D-07), `seq` próprio por `terminalId`, frame sem `sessionId`, e `takeOver` que avisa
`terminal.detached { reason: 'attachedElsewhere' }` à connection que perde o terminal antes de
substituí-la. `OpenTerminalUseCase` (B-09) ganhou a fiação do `onData`/`onTitleChanged`/`onExit` ao
mirror e ao broadcaster; `AttachTerminalUseCase` (B-09) passou a devolver `snapshot` (aguardando o
mirror, que escreve assíncrono — ver a nota abaixo) e `seq` lido do broadcaster, e por isso passou a
`async`. `ResizeTerminalUseCase` redimensiona o mirror junto com o PTY.

**Achado durante a execução:** `@xterm/headless`'s `Terminal.write()` processa de forma assíncrona —
sem aguardar, um `snapshot()` chamado logo depois de escrever não reflete o que acabou de ser escrito
(o próprio `.d.ts` da biblioteca avisa isso). Corrigido com uma cadeia de promises interna no
`XtermHeadlessMirror` (`pending`), que `snapshot()` aguarda antes de serializar — por isso a porta
`TerminalMirror.snapshot()` é `Promise<string>`, não `string`.

**Entregue — o round-trip real:** os cinco handlers de `terminal.*` em `adapter/inbound/ws/terminal/`
(`TerminalOpenHandler`, `TerminalAttachHandler` — ambos chamam `TerminalHub.takeOver` em `publish()`,
nunca antes do caso de uso aceitar — e os três via `ContractCommandHandler`), o controller HTTP de
`GET /terminals` (com o schema de contrato que faltava desde a B-04,
`packages/contracts/schema/http/terminal-list.schema.json`), a variável
`RC_TERMINAL_SCROLLBACK_LINES`, e a composição em `terminal.module.ts` (novo) e `gateway.module.ts`.
`node-pty` carrega atrás de um `try`/`catch` no boot (`FailingPtyPort`): uma falha ao carregar nunca
derruba a instalação inteira, só recusa `terminal.open` até reiniciar (D-04). `terminal.input` é o
único comando com a trava de D-07: antes de escrever, confere a posse pelo registro (`NOT_FOUND`
primeiro, nunca confirma um terminal alheio) e só depois se esta é a connection que vê agora
(`TERMINAL_LOCKED`).

Um teste de integração novo (`terminal-lifecycle.gateway.spec.ts`) prova o ciclo inteiro contra o
gateway real e um shell real: abrir, receber `terminal.output`, `resize`, uma segunda connection
reanexando **toma** o terminal (a primeira recebe `terminal.detached` e seu `input` seguinte vem
`TERMINAL_LOCKED`), fechar duas vezes (`command.accepted` as duas) e o shell saindo sozinho
(`terminal.exited`, `processExited`). Fecha S-67, S-69, S-74, S-81, S-82, S-83 e S-86 de ponta a
ponta.

**Bug achado por este teste, não por unit:** `TerminalRegistry.countFor`/`countTotal` contavam um
terminal **fechado** como se ainda estivesse rodando — a entrada fica no registro de propósito,
para `close` responder idempotente (S-75), mas o teto de D-06 não deveria olhar para ela. Sem a
correção, a sexta abertura de um teste que fecha e reabre batia em `TERMINAL_LIMIT_REACHED` — e, pela
forma como o teste lia a resposta, isso aparecia como um simples timeout, não como o erro real.
Corrigido: as duas contagens agora pulam `entry.terminal.isExited`; a entrada continua existindo (a
B-11 que a remove), só não conta mais para nenhum teto. `terminal-registry.spec.ts` ganhou o cenário.

**Fechando os cenários que faltavam:** cinco arquivos novos de integração isolam exatamente os
cenários que antes só tinham o mecanismo provado em outro lugar —
`terminal-lifecycle.gateway.spec.ts` ganhou S-71, S-72 (terminal alheio e id desconhecido/já saído,
para `input`/`resize`/`close`), S-73 (`stty size` confirma o resize no processo real), S-77 (uma
rajada de `input` logo após `close` nunca derruba o backend, e a connection segue usável), S-84
(reanexar de outra connection com `auth_time` velho → `STEP_UP_REQUIRED`), S-85 (reanexar id
desconhecido ou alheio → `TERMINAL_NOT_FOUND`), S-87 (duas reanexações disputando o mesmo terminal:
`terminal.input` prova que exatamente uma delas fica como quem vê, nunca as duas nem nenhuma) e
S-88 (reanexar duas vezes pela mesma connection nunca entrega o mesmo `seq` duas vezes). Três
arquivos novos: `terminal-concurrency.gateway.spec.ts` (S-76 — duas aberturas disputando a vaga
única de `RC_TERMINAL_MAX_CONCURRENT=1`, nunca limite + 1 processos vivos);
`terminal-frame-limits.gateway.spec.ts` (S-70 — `terminal.input` acima do teto de frame é
`PAYLOAD_TOO_LARGE`, a connection continua; S-78 — frames de terminal contam no
`maxFramesPerSecond`, e `terminal.open`/`terminal.attach` nunca contam em `maxAttachedSessions`,
porque não estão no `ATTACHING` do gateway); `terminal-session-seq.gateway.spec.ts` (S-68 — lido
direto do `TerminalBroadcaster.currentSeq`, não do primeiro frame observado: um segundo terminal
começa em `1` mesmo com o primeiro já adiante, e uma sessão na mesma connection nasce em `1` no seu
próprio `NumberedStream`, sem nenhum dos três se tocar). E `terminal-list-api.spec.ts`, HTTP, contra
`GET /terminals` de verdade (S-79 — só os terminais do chamador, naquela pasta, com `enabled`,
`stepUp.satisfiedUntil` e os limites; S-80 — `401` sem token, `400` para pasta relativa ou que sobe
diretório, `403` `WORKSPACE_NOT_ALLOWED` fora da allowlist).

**S-75 permanece 🔄, de propósito:** o comportamento idempotente do `close` já está provado (o teste
de `terminal-lifecycle.gateway.spec.ts` existia desde antes desta entrega); o que falta é só a linha
única na trilha que o cenário também exige — e a trilha é inteira da B-12, que ainda não existe.
Marcar S-75 ✅ agora seria afirmar algo que o código não cobre ainda; ele fecha quando a B-12 fechar.

**Confirmado sem regressão:** `pnpm test:integration` do backend inteiro (a extensão do
`WsCommandContext` com `clientId`/`authTime`, o `CurrentAuthTime` do `BearerAuthGuard`, o novo
`TerminalModule`/`TerminalHub` compostos em `gateway.module.ts`, e agora os cinco arquivos de
integração do fechamento acima) — 129 arquivos, 1816 testes, verde, nada de sessão, transcript,
arquivos ou permissão quebrou.

**`pnpm verify` (gates 1–7) verde**, do gate 1, depois de dois bugs reais que só o gate do e2e (que
sobe o processo de verdade, não pelo Vitest) revelou — nenhum teste unit ou de integração deste
plano os via:

1. `import { Terminal } from '@xterm/headless'` tipa certo e roda sob o Vitest, mas quebra sob o
   loader ESM real do Node (`SyntaxError: ... does not provide an export named 'Terminal'` — o
   pacote é CJS). Corrigido com import default + desestruturação.
2. `scripts/lib/stack.mjs` — o ambiente do e2e real, fora do backend — não tinha
   `RC_TERMINAL_SCROLLBACK_LINES`: a quarta vez que uma variável nova desta tarefa ficou de fora de
   um fixture (depois de três vezes na B-09, com outras variáveis).

Os dois só apareceram depois de corrigidos um do outro, em ciclos sucessivos do mesmo portão —
cada um foi uma causa distinta, nunca o mesmo bug reaparecendo. Ver `progress.md` para o registro
completo.

### B-11 — O ciclo de vida: TTL, carência, recarga, shutdown e órfãos ✅

Fecha a parte de tempo da [D-06](decisions.md#d-06--limites-e-ttl). É o que impede o "shell remoto
sem dono".

- **Carência:** sem nenhuma connection vendo por `RC_TERMINAL_DETACH_GRACE_MS`, o terminal morre
  com `viewerGone`. Recarregar a página cabe na carência; fechar a aba de pasta, não. Token que
  expira sem `reauthenticate` fecha o socket com `4401` e cai aqui.
- **TTL ocioso:** `RC_TERMINAL_IDLE_TTL_MS` sem **entrada humana** → `idleTimeout`. Saída sozinha não
  conta. Nunca desligável.
- **Recarga do interruptor** que tira alguém encerra os terminais dele com `disabled` — inclusive o
  que estava nascendo durante a recarga.
- **Shutdown:** a `GracefulShutdown` ganha o passo dos terminais, ao lado do das sessões
  ([backend/06 · Shutdown](../../architecture/backend/06-realtime.md#shutdown)): `terminal.exited
  { reason: shutdown }` antes do `1001`, e todo PTY morto. Chamado duas vezes, não mata duas vezes.
- **Órfãos:** o shell nasce com a marca do terminal e o pid do backend; se o backend morrer com
  `kill -9`, o `SIGHUP` do PTY fechado encerra o shell, e a `OrphanSweep` do boot seguinte mata o
  que sobrou **com a marca e cujo backend morreu** — nunca por nome de binário, que mataria o
  terminal do próprio usuário na máquina.

Testes de tempo com relógio falso em unit; o processo real em integração, contando filhos.

**Entregue:** a entidade `Terminal` ganhou `detach(at)`/`reattach()`/`isDetachedFor`/`recordInput`/
`isIdleFor` — o estado `detached` (já previsto desde a B-06) passou a ser alcançado de verdade: um
novo `TerminalWatcherTracker` (`infrastructure/websocket/`) ouve `ConnectionRegistry.onRemoved`,
olha `TerminalHub.watchedBy` (novo) e marca `detached` o terminal que ficou sem ninguém vendo;
`AttachTerminalUseCase` chama `reattach()` ao reanexar, cancelando a carência por construção —
nunca um timer armado por terminal, só os dois status e dois carimbos de tempo que a entidade já
carrega. `ReapTerminalsUseCase` (novo, o par do `ReapIdleSessionsUseCase`) e `TerminalReaperJob`
(novo, sobre o mesmo `PeriodicJob`/`reaperIntervalFor` das sessões) varrem o registro periodicamente:
`detached` além da carência vira `viewerGone`; sem entrada humana além do TTL (observado só por
`WriteTerminalInputUseCase`, nunca pela saída) vira `idleTimeout`; e uma entrada já `exited` — por
qualquer motivo, de qualquer passada anterior — é removida do registro **uma passada depois** de
terminar, nunca na mesma, para que `terminal.close` em rajada continue respondendo `command.accepted`
duas vezes (S-75) mesmo perto da varredura.

Um `TerminalEnder` novo (o par do `SessionEnder`) concentra `announce`/`release`: `announce` fixa o
motivo e manda `terminal.exited` na hora — por isso o `onExit` já fiado pela B-10 ganhou uma guarda
(`alreadyExited`), para o processo morrendo de verdade depois não mandar um segundo `terminal.exited`
com o mesmo motivo. `release` fecha o PTY e também descarta o mirror headless (`mirror.dispose()`),
que não tinha dono nenhum até aqui — nem o `close` do usuário o descartava; corrigido também lá.

A recarga que tira alguém (D-08) ganhou `EndTerminalsForUserUseCase` e um
`TerminalAllowlistReloadListener` (`adapter/outbound/terminal/`, o par do `AllowlistReloadListener`
de pastas), ouvindo o mesmo `WORKSPACE_ALLOWLIST_RELOADED` — a interface ganhou os dois campos que a
B-02 já calculava (`terminalUsersAdded`/`terminalUsersRemoved`) e que o evento nunca expunha. S-13 (a
corrida entre a recarga e um `terminal.open` em andamento) fecha dentro do próprio
`OpenTerminalUseCase`: ele confere `allowsTerminal` de novo, bem antes do `registry.add`, e termina o
terminal com `disabled` na hora se a recarga já tiver revogado o dono — sem depender de quando a
recarga e o open terminam de correr um em relação ao outro.

O shutdown ganhou `ShutdownTerminalsUseCase` (o par do `ShutdownSessionsUseCase`, mas síncrono — fechar
um PTY não espera um `query.close()` de SDK), e `GracefulShutdown` passou a chamar `announce()` dos
terminais junto com o das sessões (antes dos sockets fecharem) e `release()` junto com o deles
(depois) — a mesma ordem documentada, com o passo novo dentro dela.

Os órfãos (B-03) ganharam uma segunda marca: `orphansIn` recebe agora um `ProcessMarkerSet` (piso
`AGENT_MARKER_SET`, o de sempre) e `OrphanSweep.sweep()` varre com os dois — o do agente
(inalterado) e o do terminal (`TERMINAL_MARKER_SET`, de `shared/process/terminal-environment.ts`,
que a B-07 já definia para o ambiente do shell, mas que nenhuma varredura ainda consultava). As duas
nunca se confundem — testado nos dois sentidos.

As duas variáveis novas (`RC_TERMINAL_IDLE_TTL_MS`, `RC_TERMINAL_DETACH_GRACE_MS`) entraram nos
cinco lugares de uma vez (`environment.ts`, `process-environment.ts`, `.env.example`,
`scripts/lib/stack.mjs`, `test-app.ts`) — a quinta vez que este plano mexe em variável de ambiente
nova, e a primeira em que nenhum fixture ficou de fora.

**Cenários parciais, de propósito:** S-89 fica 🔄 — o mecanismo (desconectar → `viewerGone` na
carência) está provado de ponta a ponta por integração; o que falta é só "a trilha fecha", e a
trilha é inteira da B-12, como o S-75 da B-10 antes dele. S-94/S-95/S-96 fecham em **unit**, não
integração como a matriz nomeava: o shutdown é provado com os dois casos de uso de verdade e um
gateway/sessions simulados (a mesma classe de prova que `GracefulShutdown` já tinha para sessões),
e a varredura de órfãos com um `ProcessTable` falso — o mesmo nível que a varredura de órfãos de
agente já usa desde o plano 01/B-03, nunca gastando um processo real de verdade para provar uma regra
pura sobre marca e pid. S-13 fecha em **unit**, não integração: é a mesma reserva síncrona que fecha
S-76, provada sem round-trip de socket.

**Achado, não corrigido aqui — fora do escopo desta task:** ao atualizar `scenarios.md`, S-03
(`terminal.open` de quem não está na lista, pelo socket real), S-09 e S-10 (origem `web`/`app`, pelo
socket real) seguem ⬜, embora B-02/B-06 — que os declaram — já estejam ✅. O mecanismo de cada um
está provado em unit (`TerminalPolicy`, `assertTerminalCanOpen`); falta só o teste de integração que
isola o cenário pelo gateway de verdade, do mesmo jeito que a B-10 fechou S-71/S-72/S-84/S-85 para
outros cenários que também ficaram só com o mecanismo provado. Não é desta task (B-11 não toca
`TerminalOpenHandler`), mas fica registrado para quem fechar o plano não presumir que B-02/B-06
estão 100 % cobertos só porque a tarefa está ✅.

**Confirmado sem regressão:** as suítes de integração de terminal já existentes
(`terminal-lifecycle`, `terminal-concurrency`, `terminal-frame-limits`, `terminal-session-seq`, a
API HTTP) e as de recarga da allowlist (`allowlist-reload`, `allowlist-reload-signal`) seguem verdes.

### B-12 — A trilha: abrir, reanexar, fechar — nunca as teclas ✅

Fecha a [D-03](decisions.md#d-03--o-que-a-trilha-grava).

- Kinds novos em `audit_events` por **migration versionada nova**: `terminal.opened`,
  `terminal.attached`, `terminal.closed` ([persistência](../../architecture/backend/05-persistence.md#a-trilha-de-auditoria)).
- `terminal.opened` é gravado **antes** do spawn — quem, pasta, perfil, shell, connection, tipo de
  cliente e endereço **do socket** (nunca `X-Forwarded-For`). Trilha indisponível → nada abre.
- `terminal.closed`: duração, código de saída, sinal, motivo e contagem de bytes. Trilha
  indisponível no fechamento → o processo morre assim mesmo, e o `error` vai para o log.
- Recusa (desligado, step-up, origem) → `warn` no log, não trilha.
- Prova de que nenhuma tecla chega a lugar nenhum: uma senha-marcador digitada num terminal real é
  procurada em toda linha da trilha e no log capturado em `debug`, e não está.
- [backend/03 · audit](../../architecture/backend/03-modules.md#audit) passa a listar os kinds do
  terminal entre os fatos de `audit_events`.

**Entregue (2026-11-26).** Migration `0031_terminal` (os três kinds e a tabela da B-14); `TerminalTrail`
sobre o `RecordAuditEventUseCase` do módulo `audit`, com um `TerminalTrailReporter` para o `error` de um
fechamento que o banco recusou. O `terminal.closed` é escrito num lugar só — quando o processo morre de
fato (`onExit`), quem quer que o tenha encerrado —, e por isso é uma linha só (S-75). Bytes contados na
entidade (`recordInput(at, bytes)`, `recordOutput`), nunca guardados. O endereço é o do socket TCP
(`request.socket.remoteAddress` no `handleConnection`), levado pela `Connection` até o
`WsCommandContext.remoteAddress`. `terminal.attached` só quando quem reanexa **não** é a connection que
já vê (S-88 não vira linha). Provado pelo gateway real (`terminal-trail.gateway.spec.ts`,
`terminal-trail-down.gateway.spec.ts`), incluindo a senha-marcador digitada num `read -s` procurada
em toda linha da trilha e todo log em `debug` (S-105).

### B-13 — O subprocesso do Claude sem os segredos do backend ✅

Fecha a [D-10](decisions.md#d-10--o-ambiente-do-subprocesso-do-claude). Hoje o
`session-runner.ts` passa `markedEnvironment(process.env, …)` inteiro ao SDK, e o `pnpm dev` põe o
`.env` inteiro no `process.env`: um `Bash` do Claude que rode `env` vê a senha do banco. Passa a
receber `childEnvironment(process.env, claudePolicy)` com a marca do processo por cima.
[backend/04 · Ciclo de vida](../../architecture/backend/04a-claude.md#ciclo-de-vida-e-recursos)
passa a dizer o que o subprocesso herda e o que não.

A prova de que o CLI continua funcionando é o Claude real: `pnpm test:e2e:live` entra no critério
desta fase e do plano.

**Fechada (2026-11-27):** `pnpm test:e2e:live` verde contra o Claude real (6/6, backend pelo `start` de
produção, não o roteirizado) — S-110: a sessão real autentica e responde com o ambiente filtrado.

> **Nota (2026-10-10, [D-14](decisions.md#d-14--ajuste-às-diretivas-do-plano-28)):** a política do subprocesso do agente (`claudePolicy`) passa a ser
> entregue pela extensão do motor no [plano 28](../28-agent-neutral-core/README.md) (F6); aqui ela nasce
> com nome neutro (`agentPolicy`).

### B-14 — Perfis de shell ✅

Fecha a [D-13](decisions.md#d-13--perfis-de-shell).

- Detectados: `/etc/shells` filtrado para executáveis que existem, mais o shell da conta
  (`os.userInfo().shell`). Sem `/etc/shells`, só o da conta.
- Personalizados por usuário: nome, caminho **absoluto** de executável e argumentos — validados ao
  salvar e de novo ao abrir. Sem variáveis de ambiente por perfil: seriam o caminho de volta para o
  que a B-07 tirou.
- `GET /terminals/profiles` e `PUT /terminals/profiles` (Bearer), com o perfil padrão; guardados
  onde a D-13 do [plano 06](../06-workbench/README.md) manda as configurações do usuário.
  `terminal.open` sem `profile` usa o padrão; padrão que sumiu do disco cai no shell da conta, e o
  `terminal.opened` diz qual valeu.

**Entregue (2026-11-26).** Tabela `terminal_settings` (servidor — o perfil muda o que o backend spawna,
então segue o usuário, como a D-13 do 06 manda para o que segue o usuário); contrato
`terminal-profiles.schema.json` (`GET|PUT /terminals/profiles`), que leva também o `shellIntegration` da
B-15. Detectados: o shell da conta, depois `/etc/shells` filtrado por arquivo executável e deduplicado
pelo caminho real (num `/usr` mesclado, `/bin/bash` e `/usr/bin/bash` são um programa só), todos com
`-l` (login). O perfil padrão implícito `default` da B-10 deixou de existir: sem nada salvo, o perfil
é o shell da conta, com o nome dele (`bash`). A resolução acontece **dentro** do `OpenTerminalUseCase`,
depois das guardas — um usuário desligado recebe `TERMINAL_DISABLED`, nunca um erro de perfil.

### B-15 — Shell integration ✅

Fecha a [D-12](decisions.md#d-12--shell-integration).

- Scripts nossos, curtos, versionados, para bash (`--init-file` que lê o `rc` do usuário e depois o
  nosso), zsh (`ZDOTDIR` temporário) e fish (`XDG_DATA_DIRS`); emitem as sequências OSC 633 de
  início, fim e código de cada comando, e do `cwd`.
- Desligável por usuário (Configurações › Terminal, B-21); shell sem suporte abre sem integração.
- O backend **não** interpreta nem loga essas sequências: elas seguem no `terminal.output` como
  qualquer byte, e é o navegador que as lê (B-19). Por serem cooperativas, nunca servem de trilha
  nem de decisão.
- `rc` do usuário que falha não impede o shell de abrir; um `bash` aninhado não duplica as marcas.

**Entregue (2026-11-26), com uma lacuna.** Scripts próprios em
`backend/src/adapter/outbound/terminal/shell-integration/` (escritos do zero, sem trecho copiado do VS
Code), e `shellIntegrationFor` — função pura que decide argumentos e variáveis por shell; perfil bash
com argumentos próprios fica como o usuário escreveu. Provado contra **bash e dash reais**
(`test/integration/adapter/outbound/terminal/shell-integration.spec.ts`: as seis marcas, escape de `;`,
desligada, `dash` sem integração, `.profile` que falha, `bash` aninhado, nada no log).
**Fechada (2026-11-27).** O usuário instalou zsh 5.8.1 e fish 3.3.1; a suíte ganhou os dois, contra os
shells reais: as marcas, os arquivos do próprio usuário (`.zshenv`, `.zprofile`, `.zshrc`;
`config.fish`) lidos, o `ZDOTDIR` devolvido ao usuário sem variável nossa sobrando, um zsh aninhado sem
marcas, `rc` que falha no meio e integração desligada — 15/15, três vezes seguidas, sem mexer em nenhum
script. zsh e fish são **pré-requisitos só de teste**: o `pnpm doctor` os lista como aviso, e sem eles os
blocos de zsh e fish são pulados com um aviso `RC_TEST_SHELL_MISSING` na saída — decisão do usuário,
registrada em [backend/07](../../architecture/backend/07-testing.md#shells-de-verdade--zsh-e-fish-pré-requisitos-só-de-teste)
como a única exceção à regra de não pular teste.

---

## Cenários cobertos

S-03, S-06, S-07, S-09…S-11, S-13, S-19…S-21, S-24, S-31, S-37…S-122.

---

## Critério de conclusão

```bash
pnpm verify
pnpm test:integration
pnpm test:e2e:live       # a B-13 mexe no ambiente do Claude: só o Claude real prova que ele continua funcionando
```

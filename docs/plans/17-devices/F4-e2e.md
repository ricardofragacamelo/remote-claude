# F4 — E2E

Plano: [17 — Dispositivos](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F2](F2-devices-screen.md) e [F3](F3-approval-push.md).
**Entrega:** os fluxos da tela provados pela porta do usuário, no web e no app — e as quatro
garantias do plano 02 provadas de novo, agora pela tela nova.

---

## Por quê

A tela nova troca o componente por onde se aprova e se revoga. As garantias do plano 02 foram
provadas pelo componente antigo; trocar a porta sem provar de novo é a forma mais barata de perder
uma delas sem ninguém ver. Por isso metade desta fase é regressão, dita como tal.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-24 — Aprovar reconhecendo o aparelho ✅

Playwright contra a stack efêmera, com um aparelho registrado pelo cenário: a tela mostra o
pendente no topo, o segundo passo mostra o **mesmo** código que o registro devolveu ao app, aprovar
muda o estado e o aparelho passa a poder decidir. Renomear, filtrar e buscar, com a URL
reproduzindo a tela depois da recarga. E, com a janela de reautenticação no piso, aprovar depois
dela pede o login de novo, volta ao diálogo reaberto, e só o clique seguinte aprova
([D-12](decisions.md#d-12--reautenticar-para-aprovar)) — como o `terminal.spec.ts` já faz.

### B-25 — Revogar em lote fecha o socket ✅

Dois aparelhos com socket aberto (cliente WS roteirizado com `client.installId`, como os cenários
`mobile-*` já fazem), revogados em lote pela tela: os dois sockets fecham com `4401`, nenhum dos
dois responde mais pedido (`DEVICE_REVOKED` — no socket, o handshake fechado com `4401` e o motivo
`device revoked`; ver [progress.md](progress.md#decisões-tomadas-durante-a-execução)), e a trilha tem uma linha por aparelho. Recusar um
pendente pela tela. E a regressão de [02 · D-02](../02-mobile-approval/decisions.md#d-02--quem-aprova):
um aparelho pedindo a aprovação de outro continua `403`.

### B-26 — Push de teste e histórico ✅

Contra o provedor de teste que a stack e2e já tem (o de [05 · B-25](../05-hardening-operations/F0-limits.md)):
o teste pela tela chega ao provedor, o payload não carrega sessão, pedido, comando nem arquivo, e
aparece no histórico do aparelho e na trilha. Um pedido de permissão respondido pelo aparelho
roteirizado aparece nas respostas **daquele** aparelho, com o link para a trilha.

> Na execução: a stack e2e não tinha esse provedor (o da 05 · B-25 só existe na execução `--push` do
> app); ganhou um dublê servido pelo backend roteirizado — ver as decisões da F4 em
> [progress.md](progress.md#decisões-tomadas-durante-a-execução).

### B-27 — O app, de verdade ✅

`pnpm test:e2e:mobile`: o app registra com modelo, versão do SO e permissão de notificação; o
estado pendente mostra o código, e é o mesmo que a tela do web mostra; o push de teste chega e o
toque abre o app. Regressão do plano 02: pendente continua sem conseguir decidir, e revogado pela
tela nova cai na hora.

Lembrete operacional da máquina: parar os daemons do Gradle depois do e2e mobile, antes do
`verify:full`, ou o portão 7 estoura o tempo.

> Na execução: a suíte hermética é `mobile/integration_test/devices_test.dart` (cenário
> `e2e/scenarios/mobile-device-report.json`) — o registro com modelo, versão do SO e permissão, o
> código da faixa igual ao da lista da tela, e a revogação pelo `POST /devices/revocations` da tela
> nova derrubando o app. O push de teste que chega à bandeja e o toque que abre o app são da execução
> com push de verdade (`patrol_test/push_delivery_test.dart`, `pnpm test:e2e:mobile:push`): a stack
> hermética aponta o push para `push.invalid`. O "pendente continua sem decidir" é o `02·S-55` do
> `permission_flow_test.dart`, na mesma execução. E a fase achou que **toda aprovação do e2e do app
> falhava desde a B-33** — ver as decisões da F4 em [progress.md](progress.md#decisões-tomadas-durante-a-execução).

### B-28 — Celular, teclado, axe e o pendente que vence ✅

Viewport de celular (cartões, gaveta de detalhe, sem scroll horizontal), fluxo de revogar só com
teclado, axe na tela e nos diálogos. Regressão de
[02 · D-11](../02-mobile-approval/decisions.md#d-11--o-pendente-esquecido): um pendente registrado
há 8 dias (relógio do cenário) não aparece e não é aprovável.

### B-32 — O celular fica sabendo que foi aprovado ✅

No e2e do app (o mesmo do plano 02, com o navegador como segundo cliente): o app registra-se pendente,
o navegador aprova, e a faixa do app troca para aprovado sem reiniciar — pelo push roteirizado do e2e
e, sem ele, pela volta ao primeiro plano ([F3](F3-approval-push.md), S-132).

> Na execução: `devices_test.dart` (cenário `e2e/scenarios/mobile-device-approved.json`) prova os dois
> caminhos com o app ainda pendente por uma janela depois da aprovação — o push roteirizado é a
> chegada entregue ao canal `remote_claude/push/events` no formato do lado Android; a volta ao
> primeiro plano é o `recheckOnForeground` do `main.dart`, agora em `app/lifecycle.dart`. O push de
> verdade (`deviceApproved` pelo provedor real, sem `recheck` à mão) é provado no
> `push_delivery_test.dart`.

---

## Cenários cobertos

S-111…S-118, S-132, S-141.

---

## Critério de conclusão

```bash
pnpm verify:full
pnpm test:e2e:mobile
```

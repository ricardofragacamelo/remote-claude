# Plano 17 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** F1 — backend de dispositivos, a começar; a F0 fechou em 2026-11-27 com o `pnpm verify` verde (ciclo 3, depois de dois ciclos por causas alheias ao plano — ver o histórico de validação); a F3 — o celular fica sabendo que foi aprovado — foi feita antes dela, em 2026-10-04, por pedido do usuário ([D-13](decisions.md#f3--o-celular-fica-sabendo-que-foi-aprovado))
**Última atualização:** 2026-11-27
**Bloqueios:** nenhum — as decisões D-01…D-12 foram fechadas em 2026-11-27, e os planos 06 e 12, de que a F2 e a B-33 dependem, estão concluídos

```
F0 ████████████████████ 100%   ✅ concluída
F1 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F2 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F3 ████████████████████ 100%   ✅ concluída
F4 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-contract.md) | B-01…B-04 | 4/4 | ✅ |
| [F1](F1-devices-backend.md) | B-05…B-15, B-33 | 0/12 | 🔲 |
| [F2](F2-devices-screen.md) | B-16…B-23 | 0/8 | 🔲 |
| [F3](F3-approval-push.md) | B-29…B-31 | 3/3 | ✅ |
| [F4](F4-e2e.md) | B-24…B-28, B-32 | 0/6 | 🔲 |
| **Total** | **B-01…B-33** | **7/33** | 🔄 |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 141 | 123 | 0 | 18 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 16 | 0 | 0 | 16 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-11-27 | F0 | 7 (cobertura — `gates.spec.mjs` › scan:secrets) | o gitleaks varre o histórico, e o commit `b092edd` (plano 12) trouxe o marcador de teste `pw-marker-7f3c91d2` (S-105 do 12), lido como `generic-api-key`; o verify do 12 rodou antes do commit e não o viu. Antes disso, o `render-check` (portão 6) reprovava por `ToolOutputView` extraído de `ToolRow.tsx` pela outra sessão sem atualizar `render-parity.json` | marcador na allowlist do `.gitleaks.toml`, com comentário, como a fixture do 13; a entrada de paridade aponta para o arquivo novo | reiniciado do portão 1 |
| 2 | 2026-11-27 | F0 | 7 (cobertura — web, `RulesRoute.spec.tsx` do plano 15, "saiba mais" do padrão) | passa isolado 3/3; sob a carga do portão, o foco ia para um alerta "Something went wrong". Causa real: os três mocks de `api.get` do arquivo devolviam `{ rules }` para **qualquer** rota, e o workbench em volta pede `/engines` e `/workspaces/open-folders` — formato errado vira erro, e o alerta chega depois do clique quando a máquina está ocupada | `workbenchShell()` no spec responde as duas rotas no formato delas (`listedEngines`, `{ folders: [] }`) antes do pega-tudo | reiniciado do portão 1 |
| 3 | 2026-11-27 | F0 | — | — | — | **verde** — os sete portões do `pnpm verify`, código 0; F0 fechada |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| 2026-10-04 | **O plano ganhou a F4 — o celular fica sabendo que foi aprovado**, antes da F0 (D-13): o push `deviceApproved` e o app que se atualiza ao ser aprovado. Quatro tarefas (B-29…B-32), 14 cenários (S-119…S-132), quatro decisões (D-13…D-16) | pedido do usuário: aprovou o celular no navegador e o celular não ficou sabendo | F4 nova, README (fases e rastreio), decisions, scenarios |
| 2026-11-27 | **As 12 decisões em aberto (D-01…D-12) fechadas pelo usuário.** Dez seguem a recomendação. **Duas mudam o plano:** a tela fica em `/devices`, a entrada da navegação global que o plano 06 já entregou (D-01 — a recomendação `/settings/devices` era anterior ao 06 fechar); e aprovar exige reautenticação recente (D-12, contra a recomendação), reaproveitando o mecanismo do plano 12 — só aprovar, janela própria `RC_DEVICE_APPROVAL_STEP_UP_WINDOW_MS` | respostas do usuário às perguntas de cada decisão; o conflito da D-01 com a B-29 do 06 foi levado a ele antes de registrar | B-16, S-77, S-80 (D-01); B-33 nova na F1, B-19, B-24, B-02, B-04, B-01, S-133…S-141 (D-12); README (dependências, escopo, fases, rastreio, R-07) |
| 2026-11-27 | **F0 · B-02 — o lote responde `207` quando algum item falha**, não `200` sempre: `200` quando todo item é `revoked`/`unchanged`; `207` quando algum é `notFound`/`failed`, com o envelope de erro naquele item | o normativo manda: [04-errors-and-http § Sucesso](../../architecture/shared/04-errors-and-http.md#sucesso) define o `207` para lote com resultado por item e ao menos uma falha (o precedente é o upload do plano 07); a tabela da B-02 contradizia o catálogo. `unchanged` não é falha — é a revogação idempotente | B-02 (tabela), [backend/03 § rotas de `devices`](../../architecture/backend/03-modules.md#as-rotas-http-de-devices), B-11 e S-41/S-47 na F1, B-20 na F2 |
| 2026-11-27 | **F0 · B-03 — os limites:** `model` ≤ 100 e `osVersion` ≤ 50 caracteres (`maxLength` no schema, que o gerador leva aos guards TS e Dart e ao `DEVICE_REGISTER_PAYLOAD_LIMITS` que o DTO lê); vazio recusado na borda (`min(1)`, como `name`), porque o gerador não tem `minLength` | o S-02 fixa 100 para o modelo; "Android 15"/"iOS 18.1" cabem com folga em 50, o mesmo teto do `appVersion` | `device-register.schema.json`, `devices.dto.ts` |
| 2026-11-27 | **F0 · B-03 — os três campos novos são validados e aceitos em `POST /devices`, e ainda não gravados**: o DTO os valida (S-01, S-02), o use case não os recebe | as colunas entram com a B-06 (F1); passar ao use case um valor que ele não tem onde pôr seria um campo morto no comando | B-06 (F1) passa os três ao `RegisterDeviceCommand` e à entidade |
| 2026-11-27 | **F0 · B-02/B-03 — o `verificationCode` no `201` e o formato enriquecido do aparelho ficam no normativo, não no schema HTTP, até a F1**: `http/device.schema.json` e `device-list.schema.json` crescem na mesma entrega que implementa cada campo | campo obrigatório no schema sem implementação quebraria a resposta de hoje; opcional seria um contrato que mente sobre o que vem. O contrato HTTP completo está em [backend/03](../../architecture/backend/03-modules.md#as-rotas-http-de-devices) | B-06 (código no `201`), B-08, B-09, B-11…B-13 (os schemas HTTP) |
| 2026-11-27 | **F0 · B-04 — os erros entram como classes de domínio, e só as chaves que algo emite entram no catálogo**: `DeviceNotReachableError` e `PushProviderFailedError` em `domain/notification/errors/` (o `SendTestPushUseCase` da B-12 é do `notification`), com `devices.error.notReachable` e `devices.error.pushProviderFailed` en/pt-BR no web. `devices.error.pushNotConfigured` entra com a B-12 e `devices.error.stepUpRequired` com a B-33; as `push.test.*` do backend, com a B-12 | o `pnpm i18n:check` reprova chave órfã — a chave que nenhum código emite nem usa —, e a regra é que a chave entra com a fase que a usa. As duas classes tornam as duas chaves do web usadas (o backend é emissor) e dão ao S-04/S-05 um código real para testar | B-12 (`push.test.*`, `devices.error.pushNotConfigured`), B-33 (`devices.error.stepUpRequired`) |
| 2026-10-04 | **O E2E voltou a ser a última fase**: a fase do aviso de aprovação virou a F3, e o E2E, a F4, com a B-32 (o e2e do aviso) dentro dele | regra do usuário: o e2e é sempre a última fase; fase nova entra antes dele | F3-approval-push.md, F4-e2e.md, README, decisions, F1 (a referência ao caminho real) |

---

## Escopo reduzido ou adiado

Tirar coisa do escopo é decisão legítima; **omitir que tirou, não**.

| Data | O que saiu | Por quê | Para onde foi |
|---|---|---|---|
| — | — | — | — |

---

## Riscos — acompanhamento

Riscos do [plano](README.md#riscos-e-decisões-em-aberto).

| # | Risco | Estado | Observação |
|---|---|---|---|
| R-01 | A revogação pode ser desfeita por corrida (`save()` reescreve `status`) | 🔲 aberto | encontrado na leitura do código em 2026-09-26; B-05 é a primeira task da F1 |
| R-02 | Último acesso é dado de rastreamento | 🔲 aberto | [D-02](decisions.md#d-02--último-acesso) decidida: só o instante, janela de 5 min — mitiga quando a B-07 entregar |
| R-03 | Push de teste como spam ou custo no provedor | 🔲 aberto | [D-06](decisions.md#d-06--push-de-teste) decidida: auditado, 1 a cada 30 s, só aprovado com token — mitiga quando a B-12 entregar |
| R-04 | Código de verificação lido como senha ou prova | 🔲 aberto | [D-04](decisions.md#d-04--código-de-verificação) decidida: a ajuda e o diálogo dizem que serve para reconhecer — mitiga com B-19 e B-23 |
| R-05 | Revogar em lote o aparelho errado | 🔲 aberto | mitigado por B-20 (confirmação nominal, foco na saída) |
| R-06 | App antigo recebendo o kind `test` | 🔲 aberto | conferir o lado Android em B-15 |
| R-07 | Plano 06 atrasar a navegação, o screen frame ou o centro de notificações | ✅ fechado | o 06 está concluído, com a tela em `/devices` |
| R-08 | Respostas antigas sem aparelho no histórico | ✅ aceito | ficam como "aparelho não registrado nesta versão" (S-63) |

---

## Como atualizar

1. Ao **começar** uma fase: estado → 🔄 aqui e no [índice do plano](README.md#fases).
2. Ao **concluir** uma tarefa: marque a task com ✅ no arquivo da fase e rode `pnpm plan progress`
   — ele reescreve os contadores **deste** arquivo e os do [progresso geral](../progress.md).
   Progresso de fase é registrado nos dois lugares, sempre.
3. A cada **ciclo de correção**: uma linha no histórico de validação.
4. Ao **concluir** uma fase: 🔄 → ✅, somente com `pnpm verify` verde.
5. Ao **concluir o plano**, ou ao mover escopo para outro: uma linha no histórico do
   [progresso geral](../progress.md) — é ele que responde em que pé o projeto está.
6. Ao **bloquear**: ⛔ com o motivo, e escale — não fique em três ciclos sem progresso. Bloqueio
   que impede uma fase de começar entra também na tabela de decisões em aberto do
   [progresso geral](../progress.md).

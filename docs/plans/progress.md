# Planos — progresso geral

O [índice](README.md) diz **quais** planos existem e qual é o formato. Este arquivo diz **em que
pé o projeto está**, somando todos eles.

Cada plano tem o seu próprio `progress.md`, que é o diário daquele trabalho. Este é o de cima:
uma linha por plano, e o total. Ele não substitui nenhum — responde a outra pergunta.

Os **contadores** — barras, linha de cada plano e total — são gerados por `pnpm plan progress`,
lidos dos arquivos de fase e das matrizes de cenário de **todos** os planos. O resto é escrito
à mão, e o comando não toca nele.

---

## Panorama

**Última atualização:** 2026-12-14

```
00-bootstrap                      ████████████████████ 100%   ✅ concluído
01-live-session                   ████████████████████ 100%   ✅ concluído
02-mobile-approval                ████████████████████ 100%   ✅ concluído
03-rules-and-audit                ████████████████████ 100%   ✅ concluído
04-transcript-and-resume          ████████████████████ 100%   ✅ concluído
05-hardening-operations           ████████████████████ 100%   ✅ concluído
06-workbench                      ████████████████████ 100%   ✅ concluído
07-explorer-and-editor            ████████████████████ 100%   ✅ concluído
08-claude-panel                   ████████████████████ 100%   ✅ concluído
09-chat-layout                    ████████████████████ 100%   ✅ concluído
10-mobile-chat-layout             ████████████████████ 100%   ✅ concluído
11-search                         ████████████████████ 100%   ✅ concluído
12-integrated-terminal            ████████████████████ 100%   ✅ concluído
13-claude-settings                ████████████████████ 100%   ✅ concluído
14-audit-explained                ████████████████████ 100%   ✅ concluído
15-rules-management               ███████████████████░  97%   ⛔ bloqueado
16-usage-and-cost                 ████████████████████ 100%   ✅ concluído
17-devices                        ████████████████████ 100%   ✅ concluído
18-logs-and-diagnostics           ████████████████████ 100%   ✅ concluído
19-distribution                   ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciado
20-dev-public                     █████████████████░░░  86%   🔄 em andamento
21-rich-previews                  ████████████████████ 100%   ✅ concluído
22-live-history                   ████████████████████ 100%   ✅ concluído
23-fluid-permissions              ████████████████████ 100%   ✅ concluído
24-structured-questions           ████████████████████ 100%   ✅ concluído
25-mobile-file-browser            ████████████████████ 100%   ✅ concluído
26-mobile-conversation-parity     ████████████████████ 100%   ✅ concluído
27-conversation-losses            ████████████████████ 100%   ✅ concluído
28-agent-neutral-core             ████████████████████ 100%   ✅ concluído
29-marketplace-external-sources   ████████████████████ 100%   ✅ concluído
30-mobile-side-menu               ██████████████░░░░░░  71%   🔄 em andamento
31-workflow-decisions             ████████████████████ 100%   ✅ concluído
32-workflow-engine                ████████████████████ 100%   ✅ concluído
33-workflow-run-exchange          ████████████████████ 100%   ✅ concluído
34-workflow-chained-work          ████████████████████ 100%   ✅ concluído
35-workflow-auto-answers          ████████████████████ 100%   ✅ concluído
36-workflow-visual-editor         ████████████████████ 100%   ✅ concluído
37-workflow-mail-webhook-schedule ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciado
38-workflow-builder-assistant     ██████████████████░░  89%   🔄 em andamento
```

---

## Por plano

Fases concluídas · tarefas concluídas · cenários passando · decisões tomadas.

| Plano | Fases | Tarefas | Cenários | Decisões | Estado |
|---|---|---|---|---|---|
| [00 — Bootstrap](00-bootstrap/README.md) | 8/8 | 52/52 | 118/119 | 5/6 | ✅ |
| [01 — Sessão viva](01-live-session/README.md) | 7/7 | 47/47 | 107/108 | 17/17 | ✅ |
| [02 — Aprovação pelo celular](02-mobile-approval/README.md) | 5/5 | 34/34 | 89/89 | 25/26 | ✅ |
| [03 — Regras e trilha](03-rules-and-audit/README.md) | 5/5 | 23/23 | 92/92 | 22/22 | ✅ |
| [04 — Histórico e retomada](04-transcript-and-resume/README.md) | 6/6 | 25/25 | 88/88 | 7/7 | ✅ |
| [05 — Endurecimento e operação](05-hardening-operations/README.md) | 5/5 | 22/22 | 77/77 | 14/14 | ✅ |
| [06 — Workbench](06-workbench/README.md) | 7/7 | 40/40 | 210/210 | 33/33 | ✅ |
| [07 — Explorer e editor](07-explorer-and-editor/README.md) | 9/9 | 61/61 | 360/360 | 26/26 | ✅ |
| [08 — Painel do Claude](08-claude-panel/README.md) | 7/7 | 58/58 | 275/275 | 25/25 | ✅ |
| [09 — Layout do chat](09-chat-layout/README.md) | 6/6 | 32/32 | 92/92 | 19/19 | ✅ |
| [10 — Layout do chat no app](10-mobile-chat-layout/README.md) | 11/11 | 48/48 | 177/178 | 30/31 | ✅ |
| [11 — Busca](11-search/README.md) | 4/4 | 25/25 | 137/173 | 8/8 | ✅ |
| [12 — Terminal integrado](12-integrated-terminal/README.md) | 4/4 | 26/26 | 175/175 | 14/14 | ✅ |
| [13 — Configuração do Claude](13-claude-settings/README.md) | 5/5 | 47/47 | 207/216 | 31/31 | ✅ |
| [14 — Auditoria explicada](14-audit-explained/README.md) | 5/5 | 38/38 | 162/162 | 38/38 | ✅ |
| [15 — Gestão de regras](15-rules-management/README.md) | 4/5 | 35/36 | 143/226 | 20/20 | ⛔ |
| [16 — Uso e custo](16-usage-and-cost/README.md) | 5/5 | 33/33 | 123/123 | 38/38 | ✅ |
| [17 — Dispositivos](17-devices/README.md) | 5/5 | 33/33 | 141/141 | 16/16 | ✅ |
| [18 — Logs e diagnóstico](18-logs-and-diagnostics/README.md) | 6/6 | 44/44 | 149/149 | 69/69 | ✅ |
| [19 — Distribuição](19-distribution/README.md) | 0/4 | 0/19 | 0/38 | 4/9 | 🔲 |
| [20 — Dev public](20-dev-public/README.md) | 0/1 | 6/7 | 38/41 | 8/8 | 🔄 |
| [21 — Rich previews](21-rich-previews/README.md) | 5/5 | 23/23 | 74/74 | 17/17 | ✅ |
| [22 — Histórico ao vivo](22-live-history/README.md) | 8/8 | 37/37 | 130/130 | 18/18 | ✅ |
| [23 — Permissões fluidas](23-fluid-permissions/README.md) | 6/6 | 19/19 | 100/100 | 14/14 | ✅ |
| [24 — Perguntas estruturadas](24-structured-questions/README.md) | 7/7 | 25/25 | 110/111 | 39/39 | ✅ |
| [25 — Navegador de arquivos no app](25-mobile-file-browser/README.md) | 8/8 | 32/32 | 153/153 | 34/34 | ✅ |
| [26 — Paridade da conversa no app](26-mobile-conversation-parity/README.md) | 8/8 | 26/26 | 78/78 | 35/35 | ✅ |
| [27 — Perdas da conversa](27-conversation-losses/README.md) | 9/9 | 31/31 | 119/124 | 15/15 | ✅ |
| [28 — Agent neutral core](28-agent-neutral-core/README.md) | 8/8 | 48/48 | 118/136 | 51/51 | ✅ |
| [29 — Fontes externas de marketplace](29-marketplace-external-sources/README.md) | 4/4 | 11/11 | 49/49 | 13/13 | ✅ |
| [30 — Menu lateral no app](30-mobile-side-menu/README.md) | 1/2 | 5/7 | 18/21 | 5/5 | 🔄 |
| [31 — Caixa de decisões](31-workflow-decisions/README.md) | 5/5 | 22/22 | 104/104 | 38/38 | ✅ |
| [32 — Workflow: motor e persistência](32-workflow-engine/README.md) | 10/10 | 48/48 | 259/259 | 83/83 | ✅ |
| [33 — Exportar e importar execuções](33-workflow-run-exchange/README.md) | 6/6 | 30/30 | 154/154 | 46/46 | ✅ |
| [34 — Trabalho encadeado](34-workflow-chained-work/README.md) | 10/10 | 40/40 | 226/226 | 98/98 | ✅ |
| [35 — Respostas automáticas](35-workflow-auto-answers/README.md) | 7/7 | 27/27 | 122/122 | 61/61 | ✅ |
| [36 — Editor e fluxo visual](36-workflow-visual-editor/README.md) | 7/7 | 33/33 | 161/161 | 50/50 | ✅ |
| [37 — Email, webhook e agendamento](37-workflow-mail-webhook-schedule/README.md) | 0/6 | 0/20 | 0/114 | 6/19 | 🔲 |
| [38 — Assistente de construção de workflow](38-workflow-builder-assistant/README.md) | 4/5 | 16/18 | 83/88 | 28/28 | 🔄 |
| **Total** | **227/241** | **1202/1247** | **5018/5336** | **1120/1141** | ⛔ |

Legenda: 🔲 não iniciado · 🔄 em andamento · ✅ concluído · ⛔ bloqueado

---

## Onde o projeto está

**Em 2026-10-05, onze planos estão concluídos — 00 a 10.** O produto (00…05), o cliente no molde do
VS Code (06…09) e o app no mesmo molde (10): conversar com o Claude da máquina pelo navegador e pelo
celular, com toda tool auditada e aprovável, regras, histórico e retomada, pastas em abas, explorer e
editor, o painel do Claude como o plugin do VS Code e o app que abre pastas e sessões como o web.

O [17](17-devices/README.md) fechou em 2026-11-28 (ver o [histórico](#histórico)).

Em andamento: o [20](20-dev-public/README.md) (a F0 espera a verificação à mão da B-06), o
[21](21-rich-previews/README.md) (a B-03 entrou antes do plano), e o [12](12-integrated-terminal/README.md)
e o [15](15-rules-management/README.md), que têm cenários escritos e nenhuma tarefa. Não iniciados: 11,
13, 14, 16, 18, 19, o [22](22-live-history/README.md), criado em 2026-10-04, e o
[23](23-fluid-permissions/README.md), criado em 2026-10-07, o [24](24-structured-questions/README.md), criado em 2026-10-08, e o [25](25-mobile-file-browser/README.md), criado no mesmo dia. Cada marco está no
[histórico](#histórico); os parágrafos abaixo são o relato de quando cada um dos primeiros planos fechou.

Em 2026-09-30 o [plano 06](06-workbench/README.md) fechou, e em 2026-10-01 o
[07](07-explorer-and-editor/README.md): pastas em abas, o explorer e o editor que não perdem trabalho
quando o Claude escreve junto. Em 2026-10-02 fechou o [08](08-claude-panel/README.md), o painel do
Claude ao lado do editor; o usuário reprovou a disposição dele, e o [09](09-chat-layout/README.md) a
refez no molde do plugin do VS Code — fechado em 2026-10-03. O [10](10-mobile-chat-layout/README.md)
pôs o app no mesmo molde, ganhou no caminho o endereço de conexão, a instalação por USB e as pastas e
sessões do web, e fechou em 2026-10-05 com o e2e no emulador, que achou e corrigiu cinco defeitos do app.

**O produto conversa com o Claude, e nenhuma tool sensível roda sem um humano dizer sim.**

O [plano 01](01-live-session/README.md) fechou em 2026-09-19: uma `query()` do Agent SDK roda de
verdade na máquina, o stream chega ao web como eventos do nosso contrato, **toda** invocação de
tool é gravada numa trilha que o próprio banco recusa reescrever, uma tool sensível **bloqueia o
loop do agente** até um humano responder — com o silêncio negando, porque o nosso prazo é o único
que existe —, existe a tela onde esse humano responde, e os nove cenários obrigatórios alcançáveis
por este plano rodam em todo PR.

O [plano 02](02-mobile-approval/README.md) está em andamento: **um aparelho já prova de onde
vem**. A F0 fechou em 2026-09-19 nas três pontas — registro, aprovação a partir do navegador,
revogação que alcança o socket aberto com `4401`, e o pendente que ninguém aprovou saindo da
lista. A metade backend da F1 fechou junto: o módulo `notification` decide a quem contar e
quando, o adapter fala com um provedor cujo nome não existe fora da configuração, e o payload
carrega três campos e nenhum output de comando.

Em 2026-09-20 a **F2 fechou**: o celular acompanha uma sessão viva — o socket com o conjunto
completo de comandos, as três regras do stream, a lista de pastas de onde uma sessão nasce e a
tela da sessão com os quatro estados, `detach` obrigatório e nada de string literal. Na F1,
B-31 e B-32 fecharam junto: o token que o sistema operacional troca se reenvia sozinho, e quando
a notificação **não** vai chegar o app diz isso — com palavras diferentes para "você negou" e
para "esta versão não recebe".

Em 2026-09-23 a **F1 fechou**: o transporte de push da plataforma, a parte de B-13 que por
[D-21](02-mobile-approval/decisions.md#d-21--o-fornecedor-não-atravessa-a-fronteira-do-dart)
vive em `android/` e nunca no Dart, passou a existir. O arquivo de credencial é de quem opera, e
sem ele o build compila e o app diz que não recebe notificação.

Em 2026-09-24 **F3 e F4 fecharam**, e com elas o plano: o celular responde permissão com o comando
inteiro na tela, dois passos para o destrutivo, biometria e revalidação no servidor ao abrir pela
notificação; os cenários de duas pontas rodam em todo PR, e o `integration_test` do app passou no
emulador fixado. A entrega real do push e o diálogo do SO estão provados numa variante opt-in, que sai da
máquina; a suíte padrão continua hermética. O próximo é o [plano 03](03-rules-and-audit/README.md).

Ainda em 2026-09-24 a **F0 do [plano 03](03-rules-and-audit/README.md) fechou**: quem aprovou
"neste projeto" ou "sempre" não é perguntado de novo — a regra responde antes de qualquer card ou
push, e toda tela vê que ela agiu. A regra é de uma pessoa, expira, e revogar vale na próxima
invocação da sessão já aberta; por isso ela **não** é devolvida ao SDK
([D-09](03-rules-and-audit/decisions.md#d-09--a-regra-nossa-é-a-única-autoridade)). Por enquanto
a regra se vê e se revoga pela API; as telas são a F1.

Ainda em 2026-09-24 a **F1 do plano 03 fechou**: o que foi autorizado antes se vê e se retira
nas duas pontas — `/rules` no web e a tela de regras no app, com escopo, padrão, autor, data e
validade, aviso a menos de sete dias, a expirada marcada e revogar a um toque. A pergunta passou a
oferecer "não perguntar de novo" **com** a regra que deixaria — padrão e validade vêm do servidor
([D-12](03-rules-and-audit/decisions.md#d-12--o-alcance-vem-na-pergunta)) —, e escolher `project`
ou `always` pede sempre um segundo passo que diz o alcance por extenso. O próximo é a trilha (F2).

Ainda em 2026-09-24 a **F2 do plano 03 fechou**: "o que rodou na minha máquina sem me perguntar?"
tem resposta. `GET /audit-entries` pagina a trilha por cursor sobre `seq`, com filtro por sessão,
tool, decisão e período, sobre os índices que o plano de execução confirma; `/audit` no web mostra
cada entrada com o `input` exato e diz em palavras quem a deixou rodar. A entrada de decisão passou
a gravar o próprio veredito — pedido, regra, `auto`, quem e de onde
([D-15](03-rules-and-audit/decisions.md#d-15--a-correlação-nasce-com-a-entrada)) — e o `traceId` do
turno ([D-16](03-rules-and-audit/decisions.md#d-16--o-traceid-é-o-do-turno)); da entrada se abre a
regra, inclusive revogada. O próximo é a retenção (F3).

Ainda em 2026-09-24 a **F3 do plano 03 fechou**: a trilha guarda no mínimo 90 dias, e o que passa
disso sai por uma purga que se registra. O backend purga sozinho — um minuto depois do boot e
depois a cada intervalo, desligável só com `off` — e `pnpm db purge` é a mesma rotina à mão, sob o
mesmo advisory lock. Cada lote é apagado **e** registrado em `audit_purges` pela mesma instrução
([D-19](03-rules-and-audit/decisions.md#d-19--a-purga-se-registra-na-mesma-instrução-que-apaga)),
as duas trilhas são varridas de forma independente
([D-20](03-rules-and-audit/decisions.md#d-20--a-trilha-são-as-duas-tabelas)), e o piso da trigger
passou a 2160 horas, igual em qualquer fuso
([D-21](03-rules-and-audit/decisions.md#d-21--o-piso-são-2160-horas-não-90-dias-de-calendário)).
O próximo é o e2e do ciclo da regra (F4).

Ainda em 2026-09-24 a **F4 fechou, e com ela o [plano 03](03-rules-and-audit/README.md)**: o ciclo da
regra está provado pela porta do usuário — conceder "não perguntar de novo", a escrita seguinte
rodar sem ninguém ser perguntado (numa **outra** sessão, para não confundir com regra de sessão),
a trilha mostrar essa escrita ligada à regra, revogar pela tela e a sessão já aberta voltar a
perguntar. A regra concedida no celular vale para a sessão do navegador, pelo contrato e pelas
telas do app. Escrever os cenários achou três defeitos: duas revogações simultâneas gravavam duas
vezes na trilha e respondiam instantes diferentes; o link de uma trilha filtrada perdia o filtro
no login; e o app chamava toda resolução automática de "regra desta sessão". Os três estão
corrigidos, com teste. O próximo é o [plano 04](04-transcript-and-resume/README.md).

Em 2026-09-25 a **F0 do [plano 04](04-transcript-and-resume/README.md) fechou**: o backend lê o
histórico — inclusive o que começou no VSCode — só pelas funções do SDK, e `lint:arch` reprova
parser próprio. A mesma allowlist que cerca onde o Claude roda cerca o que se lê, sobre o `cwd`
que o SDK devolve; conversa aberta aqui por outra pessoa responde `404`, igual à que não existe.
A página vem pela cauda, com cursor que não pula nem repete sob escrita viva, e no formato dos
eventos vivos. E a sessão aberta aqui passou a gravar a **procedência antes do subprocesso**, com
um id que nós cunhamos e o SDK usa — é o que rotula "nossa" e "externa", e o que a F2 vai usar para
decidir entre continuar o arquivo e fazer fork.

Ainda em 2026-09-25 fecharam a **F1 e a F2**: o histórico tem tela nas duas pontas, a recarga que o
`gap: true` exige finalmente tem de onde recarregar, e uma conversa encerrada continua — a nossa no
mesmo arquivo, a do VSCode por fork num id nosso, e a que já está viva por `attach`, nunca por um
segundo subprocesso.

Em 2026-09-26 fecharam a **F3 e a F4**. O menu de slash commands vem da **instalação**
(`supportedCommands()`), sem lista no código, sem os comandos internos e mortos, cacheado por versão
do CLI e workspace; o `/init` é um prompt como outro qualquer e pede o `Write` pelo fluxo normal —
provado com uma gravação real. E o **desfazer é nosso**, não o `rewindFiles()` do SDK: a tela mostra
antes o que volta, o que fica e por quê; arquivo editado à mão depois da sessão é preservado; nada é
escrito através de link nem pela metade; a trilha recebe o desfazer antes do disco; e uma conversa
continuada in-place alcança os pontos das sessões anteriores.

Ainda em 2026-09-26 a **F5 fechou, e com ela o [plano 04](04-transcript-and-resume/README.md)**: o
ciclo está provado pela porta do usuário — continuar pela tela de histórico uma conversa encerrada,
voltar de um `gap` com o transcript recarregado por HTTP e cada mensagem uma vez só, abrir no
celular a sessão que começou no navegador, `/init` pelo menu, desfazer pela tela e a recusa durante
um turno, e a retomada de uma pasta apagada ou que saiu da allowlist, recusada em palavras. Para
isso o backend roteirizado passou a ser **um** Claude: grava as conversas que reproduz e escreve os
arquivos que a gravação escreveu. O `smoke-live` dos comandos reais e do `/init` passou contra o
Claude da máquina. Escrever os cenários achou dois defeitos: web e app abriam uma sessão já em
andamento **sem pedir replay** — o celular via só o que viesse depois —, e um `CLAUDE_CONFIG_DIR`
vazio no `.env`, como o exemplo manda, deixava o CLI **sem login** e limpava a marca de confiança
no arquivo errado. Os dois estão corrigidos, com teste. O próximo é o
[plano 05](05-hardening-operations/README.md).

Em 2026-09-28 o [plano 05](05-hardening-operations/README.md) **fechou**: o sistema aguenta ficar
ligado — limite derivado da RAM, sessão ociosa encerrada, sem subprocesso órfão, rate limit
anunciado, Keycloak próprio como configuração, `osv-scanner` e complexidade nos portões — e a F4
provou tudo isso pela porta do usuário, nas duas pontas. Com ele fechado, os planos 06 a 18 podem
começar.

Em 2026-09-26, com o produto de pé pela primeira vez, **o usuário rejeitou a web como estava**: uma
coluna de cartões, a sessão aberta numa pasta de rascunho em vez do projeto, e as telas de trilha e de
regras sem detalhe, sem ajuda e sem explicar o que aconteceu. O pedido foi um **cliente do Claude no
molde do VS Code**, com o foco em abrir, criar, operar e editar arquivos; cada pasta numa aba com o
explorer, o editor e o chat lado a lado; e **uma tela para cada assunto**, completa e com ajuda. Daí
nasceram os planos **06 a 18** — sem inteligência de linguagem, sem depuração e sem git, por decisão
do usuário. Eles começam depois que o 05 fechar, e não dependem do 19
([06 · D-02](06-workbench/decisions.md)).

Planejá-los leu o código com atenção nova e achou **cinco defeitos no que já está entregue**, todos
registrados como task. Os dois mais graves foram **corrigidos em 2026-09-26**, antes dos planos, a
pedido do usuário — validados pelos portões 1–6 e pela cobertura do backend; os portões 8–11 e o
`smoke-live` não rodaram, também por decisão dele:

| Defeito | Onde | Quem corrige |
|---|---|---|
| o subprocesso do Claude herda o `process.env` inteiro do backend — um `Bash` com `env` mostra a senha do banco e a do admin do Keycloak | `adapter/outbound/claude/process-marker.ts` | **corrigido** — [12 · B-13](12-integrated-terminal/F1-pty.md) antecipada (🔄: falta o `smoke-live`) |
| a regra por prefixo casa comando encadeado: `allow Bash(git status:*)` libera `git status && curl … \| sh` | `domain/permission/services/rule-pattern.ts` | **corrigido** — casamento da [15 · B-08](15-rules-management/F1-rules-backend.md) antecipado; junto, o classificador de risco passou a separar no `&` simples |
| `POST /permission-rules` aceita `projectPath` fora da allowlist e de outro dono | `adapter/inbound/http/permission-rules` | [16 · F1](15-rules-management/F1-rules-backend.md) |
| o upsert do repositório de dispositivos regrava `status`, e uma revogação concorrente pode ser desfeita | `DrizzleDeviceRepository.save()` | [17 · B-05](17-devices/F1-devices-backend.md) |
| `turn.completed.costUsd` publica o acumulado da sessão, não o custo do turno | `sdk-message.mapper.ts` | [16 · B-07](16-usage-and-cost/F1-usage-backend.md) |

O parágrafo abaixo descreve o ponto de partida, e continua valendo para o que ainda não foi feito.

---

**O trilho existe e está provado; o produto ainda não fala com o Claude.**

O [plano 00](00-bootstrap/README.md) fechou com `pnpm verify:full` saindo 0 — os onze portões
verdes — e com `pnpm test:e2e:mobile` também verde. O que existe é um walking skeleton
atravessando autenticação, contrato WS, as quatro camadas do backend, o banco, o web e o app.

O que **não** existe ainda: nenhuma chamada a `query()` do Agent SDK, nenhum fluxo de permissão,
nenhum push. Isso é escopo declarado, não omissão — ver o
[escopo do bootstrap](00-bootstrap/README.md#escopo).

Os planos 01 a 05 constroem o produto sobre esse trilho, nesta ordem, e cada um depende do
anterior; os 06 a 18 são o cliente no molde do VS Code, e dizem de quais outros dependem; o 19
empacota o que todos eles entregam, e por isso é o último:

| Plano | Entrega a capacidade de… | Depende de |
|---|---|---|
| [00 — Bootstrap](00-bootstrap/README.md) | o trilho: autenticação, contrato WS, as quatro camadas do backend, o banco, o web e o app atravessados por um walking skeleton, e os onze portões | — |
| [01 — Sessão viva](01-live-session/README.md) | conversar com o Claude, com toda tool auditada e aprovável pela web | 00 |
| [02 — Aprovação pelo celular](02-mobile-approval/README.md) | decidir de longe, com device aprovado e push | 01 |
| [03 — Regras e trilha](03-rules-and-audit/README.md) | não repetir a mesma aprovação, e consultar o que foi executado | 01, 02 |
| [04 — Histórico e retomada](04-transcript-and-resume/README.md) | continuar o que começou antes, inclusive no VSCode | 01 |
| [05 — Endurecimento e operação](05-hardening-operations/README.md) | ficar ligado sem vazar recurso nem credencial | 01…04 |
| [06 — Workbench](06-workbench/README.md) | abrir uma pasta da máquina numa aba de workbench, várias ao mesmo tempo, e chegar a cada tela pela navegação global | 05 |
| [07 — Explorer e editor](07-explorer-and-editor/README.md) | navegar, criar, operar e editar arquivos sem perder trabalho quando o Claude escreve junto | 06 |
| [08 — Painel do Claude](08-claude-panel/README.md) | conversar com o Claude ao lado do editor, com as sessões da pasta, diffs e o contexto escolhido por `@`, arrasto e `/` | 07 |
| [09 — Layout do chat](09-chat-layout/README.md) | conversar com o Claude como no plugin do VS Code: só a conversa rola, o composer sempre à vista, o processamento, a permissão e o plano inline, e os controles na barra da caixa | 08 |
| [10 — Layout do chat no app](10-mobile-chat-layout/README.md) | conversar com o Claude pelo celular no mesmo molde: a conversa na ordem real, o composer acima do teclado com modo, modelo e esforço, o thinking, o processamento, a permissão e o plano inline, a fila e as ações da mensagem | 09 |
| [11 — Busca](11-search/README.md) | achar e substituir em qualquer arquivo da pasta | 07 |
| [12 — Terminal integrado](12-integrated-terminal/README.md) | um terminal na pasta aberta, desligado por padrão | 06 |
| [13 — Configuração do Claude](13-claude-settings/README.md) | ver e mudar modelos, padrões, MCPs, skills e a configuração de projeto numa tela própria | 06, 07, 08; F2…F4 depois do 26 e do 28 |
| [14 — Auditoria explicada](14-audit-explained/README.md) | ler cada invocação inteira — pedido, decisão, desfecho — com ajuda | 06, 28 |
| [15 — Gestão de regras](15-rules-management/README.md) | criar, testar, simular, ajustar e revogar regras numa tela própria | 06, 28 — ambos concluídos; as 20 decisões foram tomadas em 2026-11-05, nenhum bloqueio resta |
| [16 — Uso e custo](16-usage-and-cost/README.md) | saber quanto se gasta, onde e com o quê, com orçamento | 06, 28 |
| [17 — Dispositivos](17-devices/README.md) | gerir os aparelhos que respondem permissão | 06 |
| [18 — Logs e diagnóstico](18-logs-and-diagnostics/README.md) | ler os logs por `traceId` e ver a saúde da instalação | 06, 28 |
| [19 — Distribuição](19-distribution/README.md) | instalar e atualizar na máquina de quem usa | 05…18, 26…28 — o último |
| [20 — Dev public](20-dev-public/README.md) | abrir o `pnpm dev` atrás de um túnel HTTPS, num domínio só, e usar o web e o app de fora desta máquina | 05 |
| [21 — Rich previews](21-rich-previews/README.md) | ler PDF como num leitor de verdade, e markdown com tabelas largas e diagramas `mermaid` | 07 |
| [22 — Histórico ao vivo](22-live-history/README.md) | ver ao vivo, no web e no app, a conversa conduzida em outro cliente, como o Claude Code a mostra | 04 |
| [23 — Permissões fluidas](23-fluid-permissions/README.md) | parar de responder a mesma pergunta: Permitir tudo no chip da sessão, e regras que alcançam mais do que o comando exato | 03, 09, 10 |
| [24 — Perguntas estruturadas](24-structured-questions/README.md) | responder, no web e no app, as perguntas que o Claude faz com `AskUserQuestion` — escolha única, múltipla e "Outro" —, e o Claude receber as respostas | 03, 09, 10, 22, 23 |
| [25 — Navegador de arquivos no app](25-mobile-file-browser/README.md) | navegar pela pasta aberta pelo app, também de dentro de uma sessão, e ler os arquivos sem editar — texto com quebra ligável, markdown com diagramas `mermaid`, PDF e imagem, com zoom —, e baixá-los, sem enviar | 07, 10, 22 |
| [26 — Paridade da conversa no app](26-mobile-conversation-parity/README.md) | ver no app cada mensagem da conversa com o mesmo conteúdo e formato do web — markdown, código com realce, subagent aninhado, rótulo, diff e saída colorida da tool, tokens, o link da trilha —, conferido por máquina; roda antes da F2 do plano 13 | 10, 22, 25; F2…F7 depois do 28 |
| [27 — Perdas da conversa](27-conversation-losses/README.md) | ver no web e no app o que o backend hoje descarta — saída de comando, avisos de hook, de modelo e de erro, a imagem no resultado de tool, a compactação no histórico, sem balão "Você" fantasma —, e na conversa toda mensagem que nenhuma ponta conhece, por eventos canônicos; roda depois do 26 e do 13 | 13, 26, 28 |
| [28 — Núcleo neutro de agente](28-agent-neutral-core/README.md) | preparar o produto para vários agentes de código: toda mensagem que o web e o app consomem é canônica (`kind`, `label`, `origin`, `conversation { engine, id }`), quem interpreta o agente é o adapter dele, e o que é de um motor só mora em `engines/<motor>/` nas três pontas, conferido pelo lint e pelo `neutral:check`; roda entre a F1 e a F2 do 26 ([ordem](README.md#ordem-de-execução)) | 26 · F1 |
| [29 — Fontes externas de marketplace](29-marketplace-external-sources/README.md) | instalar, de um marketplace declarado, o plugin cuja entrada aponta para outro repositório git (`url`, `git-subdir`, `github`), fixado no `sha` do catálogo, sob uma política de URL de terceiro (esquemas por configuração, nenhum transporte além deles) e com a origem dita antes do clique — hoje só 62 das ~2 600 entradas dos catálogos da Anthropic instalam | 13 |
| [30 — Menu lateral no app](30-mobile-side-menu/README.md) | ter mais espaço na barra do app: as ações de uso raro das Pastas, da pasta, da sessão e do rascunho num menu lateral à esquerda, aberto pelo ☰ do começo da barra, e na barra só os arquivos | 10, 25 |
| [31 — Caixa de decisões](31-workflow-decisions/README.md) | ver num lugar só, no web e no app, tudo o que espera uma decisão sua — pergunta, plano e permissão de qualquer sessão, e depois as decisões dos workflows —, com contexto, opções, recomendação e evidência, responder com um toque, e ser lembrado do que ficou esperando; o primeiro plano do [workflow de sessões](../discovery/02-workflow-de-sessoes.md) | 24, 28 |
| [32 — Workflow: motor e persistência](32-workflow-engine/README.md) | criar workflows em YAML, guardados no banco com versões e ativação, importá-los e exportá-los, e vê-los rodar sozinhos — disparados por um clique ou por um fato da sessão, abrindo sessões, avisando e pedindo decisões —, com limites, pausa, parada e o registro de cada execução, no web e no app | 31 |
| [33 — Exportar e importar execuções](33-workflow-run-exchange/README.md) | levar uma execução para fora — texto, pacote com logs e a versão que rodou, ou relatório em Markdown, também pelo celular — e trazer de volta, de outra máquina, como histórico somente leitura | 32 |
| [34 — Trabalho encadeado](34-workflow-chained-work/README.md) | entregar uma spec inteira em lotes, uma sessão por lote, verificada pelo comando do projeto, com correção, diagnóstico e remediação, pré-voo, perfis de autonomia, git e espera longa — disparado por um formulário, sem escrever YAML | 31, 32 |
| [35 — Respostas automáticas](35-workflow-auto-answers/README.md) | deixar um workflow responder as perguntas e os planos das sessões — por resposta fixa ou por uma sessão respondedora —, e o humano só quando ela não souber | 32, 34 |
| [36 — Editor e fluxo visual](36-workflow-visual-editor/README.md) | desenhar e editar o workflow num canvas sincronizado com o YAML, testar sem rodar, e acompanhar a execução no desenho do fluxo, com "retomar daqui" — no app, o desenho em somente leitura | 32; a F4 depois do 33 e do 34 |
| [37 — Email, webhook e agendamento](37-workflow-mail-webhook-schedule/README.md) | receber por email o resumo de uma execução, chamar um webhook permitido e disparar workflows por horário | 32, 33 |
| [38 — Assistente de construção de workflow](38-workflow-builder-assistant/README.md) | pedir em texto, no editor, que o agente local monte ou corrija o workflow, com o contexto da linguagem, das ações, dos modelos do produto e da pasta, e aceitar a proposta validada por um diff | 13, 34, 35, 36 |

---

## Decisões em aberto que bloqueiam plano

Decisão em aberto não impede planejar; impede **começar a fase** que depende dela. Cada uma
está registrada no risco do seu plano.

**Em 2026-09-26, nenhuma decisão travava plano:** as cinco que travavam foram decididas pelo usuário em
2026-09-26: o provedor OIDC (Keycloak próprio — 05 · D-05), a exposição e o certificado (da
infraestrutura — 19 · D-04, D-05), os sistemas operacionais (os três, teste só em Linux — 19 · D-01),
o workbench em React (06 · D-01) e o terminal com as travas (12 · D-01). O que trava os planos 06 a
18 agora não é decisão, é ordem: eles esperam o 05 fechar ([06 · D-02](06-workbench/decisions.md)).

O que está em aberto **hoje** é a tabela gerada abaixo — uma linha por plano com decisão 🔲, tirada do
`decisions.md` de cada um pelo `pnpm plan progress`. Decisão em aberto trava a fase que ela diz bloquear
(coluna **Bloqueia** do `decisions.md`): é o que falta responder antes de essa fase começar.

<!-- open-decisions:start -->
| Plano | Em aberto | Quantas |
|---|---|---|
| [10-mobile-chat-layout](10-mobile-chat-layout/decisions.md) | D-19 | 1 |
| [19-distribution](19-distribution/decisions.md) | D-02, D-03, D-06…D-08 | 5 |
| [37-workflow-mail-webhook-schedule](37-workflow-mail-webhook-schedule/decisions.md) | D-06…D-16, D-18, D-21 | 13 |
<!-- open-decisions:end -->

Este é o recorte do que **trava** trabalho. A lista inteira, por fase e com o gap de
cada uma, vive no `decisions.md` de cada plano — e o contador de decisões do painel sai de lá.

O plano 01 saiu desta tabela em 2026-09-19: a [D-11](01-live-session/decisions.md#d-11--o-furo-que-invalidaria-o-produto)
foi medida, a resposta foi a ruim — em diretório confiado o `canUseTool` **não é chamado** — e a
mitigação está entregue e provada pela porta do usuário (S-98).

### Duas escolhas que o plano 01 deixou, e que não travam ninguém

Cenários que ficaram fora do que ele entregou. Nenhum bloqueia um plano; os dois têm dono — e o
segundo já fechou.

O terceiro — **S-38** — foi decidido em 2026-09-19 pela
[D-17](01-live-session/decisions.md#d-17--usar-o-código-http-que-cada-coisa-é): o produto usa a
semântica HTTP que cada código já tem, `403` para falha de autorização e `404` para registro que
não existe. A regra antiga, que respondia `404` também para "existe e não é seu", foi revertida em
workspace, sessão, `attach` e ping — e a [D-05 do plano 03](03-rules-and-audit/decisions.md#d-05--de-quem-é-a-trilha),
que a herdava, foi corrigida junto.

| O quê | Por quê ficou | Quem assume |
|---|---|---|
| **S-36** — fila estourada fecha com `1013` | o fan-out já é fire-and-forget, então o loop do SDK nunca fica preso; falta o limite de fila e o código de fechamento | [05 — endurecimento](05-hardening-operations/README.md), com o resto dos limites |
| ~~**S-89, S-90** — os números da fixture gravada~~ | **fechado em 2026-09-26, no plano 04**: reescritos como o que é testável — a forma da fixture (formatada, sem diretório descartável nem o home da máquina) e a assimetria no replay. Escrevê-los achou dois defeitos: o fake perguntava ao `canUseTool` por nome de tool (4 perguntas onde o `/init` real fez 2), e as gravações carregavam o home de quem gravou | [plano 04](04-transcript-and-resume/progress.md#decisões-tomadas-durante-a-execução) |

---

## Dívida do bootstrap, e quem a assumiu

O [plano 00](00-bootstrap/progress.md#escopo-reduzido-ou-adiado) registrou o que adiou. Nada
ficou órfão:

| Dívida | Assumida por |
|---|---|
| `session.detach` fora do contrato (S-119) | [01 · B-01](01-live-session/F0-contract.md) |
| Redutor de `message.delta` por `messageId` | [01 · B-32](01-live-session/F5-web-session.md) |
| `e2e/smoke-live/` vazio | [01 · B-41](01-live-session/F6-e2e.md) |
| Tela de device, cenários de auth do mobile, teto do Gradle | [02](02-mobile-approval/progress.md) |
| `LogBuffer` sem endpoint, tela de diagnóstico, `osv-scanner` (Sonar e CI do e2e mobile adiados — 05 · D-07, D-08) | [05](05-hardening-operations/progress.md) |

---

## Histórico

Um registro por marco — plano concluído, escopo movido de um plano para outro, plano criado.
Ciclo de validação é diário do plano, e fica **lá**, não aqui.

| Data | O quê | Detalhe |
|---|---|---|
| 2026-12-11 | **Plano 34 — Trabalho encadeado concluído** (F0…F9, 40/40 tarefas, 226/226 cenários) | Uma spec inteira entregue em lotes por um formulário, sem YAML: os modelos "Implementar em lotes", "até concluir" e "item de trabalho" (o planejador propõe, a pessoa edita a lista na caixa); uma sessão por lote com nota de passagem estruturada; a verificação pelo comando do projeto, o conserto até três vezes, o diagnóstico `read-only` e a escalada para a caixa com as remediações; pré-voo numa decisão só, perfis de autonomia, branch e commit por lote (worktree opcional, dentro da pasta), espera longa que estaciona a sessão e a reabre pela resposta; o painel e a caixa no web e no app. O E2E e o lote contra o agente real (CLI 2.1.309) acharam e fecharam cinco defeitos de produto ([D-89…D-96](34-workflow-chained-work/decisions.md#f9--e2e)). O fechamento achou mais dois: o portão 8 ganhou teto de 30 min (D-97) e "pular o lote" deixou de ser oferecido fora de lote (D-98). `pnpm verify:full` com os onze portões verdes no ciclo 32 (e2e web 294/294), `pnpm test:e2e:mobile` 62/62 e `pnpm test:e2e:live` 2/2. Fica para o próximo plano que tocar o executor o lote seguinte mostrado `running` numa execução parada no ponto seguro. Ver o [diário do plano](34-workflow-chained-work/progress.md) |
| 2026-12-12 | **Plano 35 — Respostas automáticas concluído** (F0…F6, 27/27 tarefas, 122/122 cenários) | Um workflow responde no lugar da pessoa as perguntas e os planos de uma sessão: resposta fixa, um respondedor `read-only` preso às opções, um revisor de plano, e os perfis do 34 respondendo as sessões dos próprios lotes. A reivindicação pela porta de resposta, a devolução com a recomendação pré-selecionada (incerto, confiança baixa, saída inválida, prazo, conflito), o teto de respondedores com espera dentro do `respondWithin`, a trilha e o push; a marca no card, na caixa, no painel da execução e o selo de conflito, no web e no app. Os e2e acharam e fecharam dois defeitos de produto ([D-57](35-workflow-auto-answers/decisions.md#f6--e2e)). Fechamento em 2026-12-13: `pnpm verify:full` verde nos onze portões e `pnpm test:e2e:mobile` 62 de 64 — 05·S-79 e 28·S-125, pendências conhecidas dos planos 24 e 28, verdes sozinhas. Ver o [diário do plano](35-workflow-auto-answers/progress.md) |
| 2026-12-13 | **Plano 36: as 4 decisões em aberto respondidas pelo usuário** | duas seguem a recomendação e duas não: o layout usa o `dagre` (MIT) e não o `elkjs`, com os grupos desenhados como moldura, e isso fecha o R-01 (D-02); o `monaco-yaml` entra sempre, e o orçamento do chunk do editor sobe se precisar, com os erros ainda só do backend (D-04); acima do teto, os grupos se recolhem e a lista vira a vista principal (D-07); o dry-run usa um `example` opcional novo no esquema de saída e, sem ele, para e pergunta qual ramo seguir (D-12). Com os planos 32, 33 e 34 fechados, o plano não tem mais bloqueio. Ver as [decisões do plano](36-workflow-visual-editor/decisions.md) |
| 2026-12-14 | **Plano 36 — Editor e fluxo visual concluído** (F0…F6, 33/33 tarefas, 160/160 cenários) | O workflow se edita num canvas sincronizado com o YAML, sem perder comentário nem formatação: projeção do grafo e layout `dagre` no backend, catálogo de ações, o `Document` sob o Monaco com o `monaco-yaml`, formulário do nó, paleta, arestas, salvar com conflito e diff, histórico de versões e dry-run com lotes e escolha de ramo. A execução se acompanha no desenho, nó a nó, ao vivo, com remediações, retomar daqui e editar e retomar no web, e em somente leitura com a folha do nó no app. Os e2e acharam e fecharam quatro defeitos ([D-46…D-49](36-workflow-visual-editor/decisions.md#f6--e2e)): escolher um nó com o texto aberto escolhia o de baixo; o worker do `monaco-yaml` nunca nascia com o Monaco 0.57 (corrigido por `pnpm patch` em `patches/`); explicação e sugestões desligadas; e dois e2e importando o mesmo pacote. Fechamento: `pnpm verify:full` verde nos onze portões e `pnpm test:e2e:mobile` 65 de 66 — o vermelho de cada rodada foi do `limits_test.dart` do plano 05 (05·S-41 na suíte, verde sozinho; 05·S-79, a pendência do plano 24, verde na suíte). Ver o [diário do plano](36-workflow-visual-editor/progress.md) |
| 2026-12-08 | **Plano 33 — Exportar e importar execuções concluído** (F0…F5, 30/30 tarefas, 154/154 cenários) | Uma execução sai como texto (`run@1`), como pacote (o registro, os logs truncados e o `workflow.yaml` que rodou) ou como relatório em Markdown — uma, ou várias num `.zip` até o teto da instalação, lida num snapshot só leitura e registrada na trilha antes do primeiro byte — e volta, de outra instalação, como histórico **somente leitura** (ADR-028): pré-visualização, confirmação idempotente pelo hash do registro, recusa por regra de cada pacote hostil (caminho, link, layout, razão de compressão, formato futuro), a decisão aberta na origem fora da caixa (D-35) e o evento `workflow.runImported`. A retenção das execuções (`DEFAULT_RUNS_KEEP` 50) avisa antes e oferece o pacote. No web, os diálogos de exportar e importar, o selo e o aviso; no app, compartilhar o relatório e o pacote pelo canal do plano 18 (D-19), com o "salvar como" do 25 onde não há folha (D-22). O E2E achou e corrigiu, nos próprios testes, a leitura de zip que adivinhava fronteiras, a segunda aba que herdava o login, o toque antes do fim da transição e a consulta à trilha com prefixo de três segmentos; os pacotes de teste vêm de `scripts/workflow-run-fixtures.mjs` (D-21, D-43). `pnpm verify:full` verde no ciclo 26 (portões 1–11), depois de corrigir a contagem do S-148 e dois tetos de tempo fora do plano (32·S-224, D-46; 18·S-45); `pnpm test:e2e:mobile` 57/58, o único vermelho o 28·S-125 conhecido, verde sozinho. Ver o [diário do plano](33-workflow-run-exchange/progress.md) |
| 2026-12-07 | **Plano 32 — Workflow: motor e persistência concluído** (F0…F9, 48/48 tarefas, 259/259 cenários) | O motor de workflows de sessões: o formato `remote-claude/workflow@1` validado e versionado no banco (versão imutável, ativação explícita lendo o texto, exportar/importar sem versão nova), os gatilhos manual e de sessão, a execução persistida passo a passo (sessão aberta pelo workflow, saída estruturada, decisões pela caixa do plano 31, pausa/retomada/parada no ponto seguro, remediações, fila por capacidade, troca de versão), a assinatura `workflow.watch` e o push `workflowRun`; no web as telas de workflows, de execuções e o painel da execução; no app a lista, as execuções, o painel, o disparo manual e o selo na sessão. O E2E achou e fechou defeitos reais ([D-76…D-83](32-workflow-engine/decisions.md#f9--e2e)): o ack `workflow.watching` descartado no web e no app, a assinatura órfã parada antes do ack, a ativação que esperava para sempre ou ativava sem revisão, o formulário manual com os inputs da versão errada, os passos reordenados pelo `jsonb` (migration 0046 faz `parsed` virar `json`, D-78), o caminho `output.<campo>`, a corrida da releitura (web e app), o selo dentro de um botão, o push sem o `notice` e o trilho do web que rolava a página a partir da décima entrada. A tela do S-226 (o diff do `412` numa segunda aba) foi para o plano 36. `pnpm verify:full` com os onze portões verdes (279/279 no e2e web, depois de corrigir a comparação do 02·S-53, que lia o tamanho do navegador antes do último status); o e2e do app 53/55 — caem o 17·S-116 e o 28·S-125, intermitentes e fora deste plano, verdes sozinhos. Ver o [diário do plano](32-workflow-engine/progress.md) |
| 2026-12-06 | **Plano 32: as 32 decisões do planejamento revistas pelo usuário** | 24 seguem como estavam. Oito mudam o plano, seis delas divergindo da proposta: um workflow passa a aprovar ferramenta, mas só no perfil `auto` e só pelo que casa a lista `allow` da sessão que ele abriu, por `kind` canônico e escopo, antes de o pedido existir (D-08, D-23, registrado na ADR-027); `matches` entra com semântica RE2 sem dependência nativa (D-06); o schema `workflow@1` nasce com todas as ações e gatilhos da proposta, e o que a instalação ainda não executa é `actionUnavailable` (D-07 — 34, 35, 36 e 37 emendados); o gatilho `files.changed` entra no 32, com um observador por workflow ativo que vive sem tela (D-09, tarefa nova B-48); o `session.origin` padrão passa a `any` (D-16); `concurrency: parallel` entra com `maxParallel` (D-17); e o disparo durante a pausa vai para uma fila com teto e validade, que despausar passa de novo pela admissão (D-18). 48 tarefas e 259 cenários. Ver o [diário do plano](32-workflow-engine/progress.md) |
| 2026-12-06 | **Plano 31 — Caixa de decisões concluído** (F0…F4, 22/22 tarefas, 104/104 cenários) | A caixa onde espera tudo o que a pessoa precisa decidir: as decisões abertas por quem precisa da resposta (tabela `decisions`, `OpenDecisionUseCase` como a porta do workflow do plano 32, recomendação por pergunta, prazo com resposta pela recomendada, lembretes, retenção de 30 dias) e os pedidos pendentes das sessões projetados do registro em memória; a assinatura `decision.follow`; o push `decision`; a caixa no web (`/decisions`, card por tipo, atalhos, lote de recomendações com confirmação, deep link) e no app (menu lateral, card com uma pergunta por passo, chegada pelo push relendo o estado). O E2E achou quatro defeitos das telas, fechados com teste ([D-36](31-workflow-decisions/decisions.md#f4--e2e)): o plano aprovado pela caixa não trocava o modo, o lote que esvaziava a caixa sumia com o resultado, cards `<li>` fora de lista e, no app, a caixa que nascia antes do login presa no erro. No caminho: `RC_DECISION_TICK_MS` (a pilha de limites, no mesmo banco, fechava prazos num barramento que ninguém seguia — D-37), o portão 9 com teto próprio de 30 min (a suíte passou dos 15 e era parada muda — D-38) e o ajudante do 14·S-149 que quebrava numa sessão ainda sem linha. `pnpm verify:full` com os onze portões verdes (271/271 no e2e web); o e2e do app 50/51 — o que cai é o 28·S-125, intermitente e fora deste plano (o nome padrão do agente no compositor enquanto o motor da sessão é desconhecido). Ver o [diário do plano](31-workflow-decisions/progress.md) |
| 2026-12-06 | **Planos 31…37 — Workflow de sessões criados** | a partir da [discovery 02](../discovery/02-workflow-de-sessoes.md), revista no mesmo dia por decisão do usuário: workflows e execuções **no banco**, com importação e exportação dos dois. Sete planos, 219 tarefas e 1 107 cenários: [31](31-workflow-decisions/README.md) caixa de decisões → [32](32-workflow-engine/README.md) motor e persistência → [33](33-workflow-run-exchange/README.md) exportar e importar execuções, [34](34-workflow-chained-work/README.md) trabalho encadeado (com o spike de estacionar na F0) e [36](36-workflow-visual-editor/README.md) editor e fluxo visual → [35](35-workflow-auto-answers/README.md) respostas automáticas e [37](37-workflow-mail-webhook-schedule/README.md) email, webhook e agendamento ([ordem](README.md#ordem-de-execução)). As decisões com recomendação na proposta foram tomadas no planejamento; ficaram abertas as que dependem de medida, de spike ou de escolha nova, cada uma bloqueando só a sua fase. ADRs 027…031 reservadas, uma por plano que abre ADR. Fora de todos: o gatilho `files.changed` (32 · D-09 — trazido de volta ao 32 pelo usuário no mesmo dia, na linha acima) |
| 2026-12-06 | **Plano 14 — Auditoria explicada concluído** (F0…F4, 38/38 tarefas, 162/162 cenários) | A trilha lida como invocações e fatos: o desfecho de cada invocação medido (concluiu, falhou com o código de saída, interrompida, recusada, não executou), quem respondeu de qual aparelho e endereço, a linha do tempo com os fatos da conta, ordenável por momento, duração, tipo e pasta, com teto de `seq`; a tela de `/audit` refeita — resumo em cartões que filtram, filtros por seletor, lista com teclado e menu, a história em frases, endereço permanente, visões salvas e entradas novas por um stream WebSocket que só avisa (`audit.follow`); os fatos da conta explicados por tipo, a conversa no ponto exato da chamada (`aroundToolUseId`), o diff montado do input gravado, a comparação com a regra, a exportação JSON Lines/CSV ([ADR-026](../architecture/shared/00-decisions.md#adr-026--exportar-a-trilha-o-recorte-filtrado-com-teto-gravado-antes-do-primeiro-byte)) e o "ver na trilha" pelo par sessão + chamada. Achados de passagem: a oscilação de cobertura do `Markdown.tsx` corrigida na causa; o SDK falso ganhou `[hold:ran]` para o comando interrompido já rodando; o axe reprovou o chip vermelho e o input que rola sem foco. `pnpm verify:full` com os onze portões verdes (264/264 no e2e web) e o e2e mobile verde à parte (49/49). Ver o [diário do plano](14-audit-explained/progress.md) |
| 2026-12-05 | **Plano 14: as 14 decisões em aberto respondidas pelo usuário** | onze seguem a recomendação (desfecho na mesma tabela, invocação montada no backend, linha do tempo única, contexto híbrido com título lido na hora, `tracks_outcome`, `410` para o purgado, trigramas medidos, ferramenta pelo `kind`, visões no servidor, conversa pelo painel do 08 e pelo histórico até lá, exportação JSON Lines + CSV sem agendamento). Três mudam o plano: o IP de quem respondeu é gravado e mostrado (D-06); a lista ordena por duração, `kind`, pasta e momento ascendente, sob teto de `seq` (D-11); entradas novas chegam por stream WebSocket de trilha, mudança de contrato nas três pontas (D-12) |
| 2026-11-29 | **Plano 29 — Fontes externas de marketplace concluído** (F0…F3, 11/11 tarefas, 49/49 cenários) | Um marketplace declarado instala também a entrada que aponta para outro repositório git (`url`, `git-subdir`, `github`): o backend busca raso, no `sha` que o catálogo fixa, sob `RC_PLUGIN_SOURCE_SCHEMES` (padrão `https`, aplicado à URL e ao `GIT_ALLOW_PROTOCOL` do `git`), e a tela diz a origem de cada entrada e, antes do clique, o repositório, a pasta e o commit; `npm`, `pip` e `command` seguem listados e nunca instalados, agora com o porquê. Nasceu de os catálogos da Anthropic terem só 62 de ~2 600 entradas instaláveis. O fechamento — `pnpm verify:full` — está no [diário do plano](29-marketplace-external-sources/progress.md) |
| 2026-11-29 | **Plano 16 — Uso e custo concluído** (F0…F4, 33/33 tarefas, 123/123 cenários) | O custo de cada turno passa a ser o do turno — a diferença entre os acumulados por modelo do SDK, com linha de base por conversa que sobrevive à retomada in-place (D-01, D-02) — e é gravado (números, nunca texto); a tela "Uso e custo" responde quanto, onde e com o quê, com gráfico acessível em SVG próprio (D-26), tabelas, detalhe, export CSV e os limites da conta do Claude persistidos; orçamentos por usuário e pasta alertam uma vez por limiar e, se pedido, recusam novos turnos (`USAGE_BUDGET_EXCEEDED`), com push pelo barramento (D-34) e trilha antes de valer. Achados de passagem: o `UsageModule` sem `AuthModule` não subia (corrigido nos testes da F1) e o `PATCH` de orçamento lia tokens como dólares (D-38). O fechamento — `pnpm verify:full` verde nos onze portões, no segundo ciclo (o primeiro caiu no `statement_timeout` de uma carga de teste) — está no [diário do plano](16-usage-and-cost/progress.md) |
| 2026-11-28 | **Plano 18 — Logs e diagnóstico concluído** (F0…F5, 44/44 tarefas, 149/149 cenários) | `pnpm verify:full` com os onze portões verdes (237/237 no e2e web) e `pnpm test:e2e:mobile` com só as falhas alheias de 13 · R-12. A tela de logs do backend (buffer em memória, redação na leitura, seguir ao vivo pelo `diag.logs.*`, a cadeia de um `traceId`, o nível sem prazo com as salvaguardas) e a de saúde (um item por check e por motor, a explicação e o "o que fazer", a sonda do Claude), no web e no app. Achados de passagem: o pool do banco não ouvia o próprio `error` — um banco reiniciado derrubava o backend (D-52) —, e o disco dava `fail` em toda instalação nova (D-69). As duas promessas do plano provadas pela porta do usuário: o segredo digitado num campo e num prompt não aparece na tela de logs, na cadeia nem na exportação (S-117), e o log do backend é só do operador (S-118); o seguir sob rajada com o `gap` e a sessão no mesmo socket no ritmo dela (S-119), o nível elevado com o `warn` no limiar curto do stack de teste e a volta, na trilha (S-120), os checks caindo um a um pela porta de teste do backend roteirizado, traduzidos (S-121), o ping, o celular, o axe, a ajuda e o link (S-122, S-123), a cadeia de um clique (S-124); no app, Logs ao vivo com a cadeia e a exportação, a explicação para quem não opera, e a saúde com um check caído e o ping (S-147, S-157). Ver o [diário do plano](18-logs-and-diagnostics/progress.md) |
| 2026-11-28 | **Plano 17 — Dispositivos concluído** (F0…F4, 33/33 tarefas, 141/141 cenários) | A gestão de aparelhos inteira: o app informa modelo, versão do SO e permissão de notificação; o backend guarda último acesso, rótulo do dono, código de verificação, estado do push, push de teste auditado e limitado, revogação em lote por item (`207` quando algum falha) e as respostas de cada aparelho; a tela `/devices` no web — lista densa com filtros na URL, painel de detalhe, aprovar com o código e **reautenticação recente** (D-12, B-33), revogar e recusar em lote, renomear com desfazer, atualização viva, aviso de pendente na navegação, na barra de status e no centro de notificações, ajuda e atalhos —; e o celular que fica sabendo que foi aprovado (F3, push `deviceApproved` e volta ao primeiro plano). Achados de passagem: **toda aprovação do e2e do app falhava desde a B-33** — o token de *direct grant* não tem `auth_time` —, e o app passou a aprovar com um login de navegador pelo code flow; a execução com push de verdade (`test:e2e:mobile:push`), parada desde o 28, voltou (define em base64, título curto, seletor neutro, toque no "Permitir" com nova tentativa). Fechar o critério achou três corridas de outros planos, corrigidas na causa: o foco roubado no `RulesRoute.spec.tsx` (15, mock do `POST /simulate`), o S-04 da raiz lendo locales que o teste de portão edita, e o axe medindo cor no meio de uma transição (15 e 22) — `violationsOn` agora espera as animações com fim. `pnpm verify:full` com os onze portões verdes (224/224 no e2e web); `pnpm test:e2e:mobile` 42/45, só as falhas alheias já catalogadas (`live_history_test.dart`, a R-12 do 13; `limits_test.dart` 05·S-79, a corrida de renovação). Ver o [diário do plano](17-devices/progress.md) |
| 2026-11-27 | **Plano 17: as 12 decisões em aberto respondidas pelo usuário** | dez seguem a recomendação: último acesso no handshake com janela de 5 min e só o instante, rótulo do dono separado, código de verificação de 6 caracteres, estado do push com desfecho e permissão do SO, push de teste auditado e limitado, revogar em lote por item com teto de 50, coluna `resolved_by_device_id` com duas listas, inativo sinalizado em 30 dias com revogação automática desligada, revogados ficam com filtro "Ativos", polling. **Duas mudam o plano:** a tela fica em `/devices`, onde o 06 já a pôs (17 · D-01); e aprovar exige reautenticação recente, pelo mecanismo do 12, só para aprovar e com janela própria (17 · D-12, contra a recomendação) — trouxe a B-33 e os S-133…S-141. Nenhuma decisão trava mais o 17: a F0 pode começar |
| 2026-11-27 | **Plano 12 — Terminal integrado concluído** (F0…F3, 26/26 tarefas, 175/175 cenários) | Um shell de verdade na pasta aberta, no painel inferior, como no VS Code — fora do `canUseTool`, da allowlist e da trilha por comando, por decisão (ADR-017), com as cercas ditas: desligado por padrão e ligado por usuário num arquivo da máquina, reautenticação recente para abrir e reanexar, só do web, ambiente sem os segredos do backend (também o do subprocesso do agente, B-13), nenhum shell sem dono (carência, TTL, shutdown, órfãos) e trilha de abrir/reanexar/fechar **sem nenhuma tecla**. Backend: PTY, perfis de shell no servidor, shell integration por OSC 633 para bash, zsh e fish, e um comando novo, `terminal.detach`, para a aba de pasta fechada com a página aberta. Web: vários terminais, divisão, busca, links, marcas de comando, aba Saída, recusas e reautenticação na tela, Configurações › Terminal e ajuda. E2E pela porta do usuário (`e2e/specs/terminal.spec.ts`). Critério: `pnpm verify:full` com os onze portões verdes, `pnpm test:e2e:live` 6/6 contra o Claude real e `pnpm test:e2e:mobile` 39 verdes (as 2 falhas são a R-12 do plano 13, pendência conhecida). zsh e fish passaram a pré-requisitos **só de teste** — `pnpm doctor` os avisa, e sem eles os testes deles são pulados com aviso, única exceção à regra de não pular teste, por decisão do usuário. De passagem, para destravar portões, três testes de outros planos dependentes da hora ou de corrida foram corrigidos (15: datas UTC × locais e a margem de "encurtar"; 11: Enter antes do resultado do Quick Open). Ver o [diário do plano](12-integrated-terminal/progress.md) |
| 2026-11-20 | **Plano 11 — Busca concluído** (F0…F3, 25/25 tarefas) | A entrada anterior, do mesmo dia, parava em "ainda não concluído": `pnpm verify` com os sete portões verdes, mas `pnpm verify:full` reprovando sempre no gate 7, cada vez por uma causa diferente, sete rodadas seguidas (ver o [diário do plano](11-search/progress.md), entradas 64-73). O usuário perguntou diretamente se havia outro processo competindo pela máquina — não havia — o que forçou uma investigação de causa raiz em vez de mais uma rodada de esperança (entradas 74-78 do mesmo diário): o vitest 4 não tem teto de workers por padrão, e o próprio *pool* já saturava os doze núcleos antes de qualquer processo que um teste dispara por cima (`rg` real, Docker, Postgres) ter sobra nenhuma — corrigido com `test.maxWorkers` (metade dos núcleos) em `backend/vitest.config.ts` e `web/vitest.config.ts`; três testes de outros planos com margem de tempo genuinamente curta demais sob qualquer carga real, não só "a máquina estava ocupada" — `push.flow.spec.ts` (05, o prazo de permissão de 1200 ms colidindo com o retry de ~1000 ms), `question.gateway.spec.ts` (15, o teto padrão de 2000 ms de um `waitFor` para uma escrita assíncrona na trilha) e `permission-api.spec.ts` (15, a ausência de `RC_QUESTION_TIMEOUT_MS` no `beforeAll` caindo no default do andaime de teste — 400 ms, não os 60000 ms que o arquivo já configurava para o prazo de ferramenta comum) — as três alargadas, nenhuma suposição de produção tocada; e uma vulnerabilidade real de dependência transitiva (`hono@4.13.13`/`@hono/node-server@2.1.3`, sete avisos do `osv-scanner`, puxados pelo `@modelcontextprotocol/sdk`) corrigida com `pnpm update hono @hono/node-server -r`, dentro da própria faixa semver que o SDK já permitia — sem subir a versão do SDK. Com as quatro correções, uma rodada completa de `pnpm verify:full` saiu com os onze portões verdes; `session-changes.spec.ts`'s S-118 (a única classe que recorreu depois) foi confirmada não-determinística por desenho do próprio teste (concorrência real entre leituras e reescritas de um arquivo), não um bloqueio. Nada commitado. Ver o [diário do plano](11-search/progress.md) |
| 2026-11-20 | **Plano 11 — Busca: F0…F3 com tarefas e cenários prontos, ainda não concluído** (25/25 tarefas) | Busca e substituir em arquivos de uma pasta aberta: o localizador do Quick Open e do `@` do composer (D-07, cache por realpath com TTL e *single-flight*), a busca em texto e o substituir em lote sobre o ripgrep fixado (ADR-016, sem shell, sem vazamento de padrão no log), a tela da Busca com prévia em diff do substituir, o editor de resultados reaberto como aba `.code-search`, histórico de consultas, atalhos/paleta/configurações, e o `@` do composer do plano 08 trocado para o mesmo localizador. 137 de 173 cenários passando, 36 não escritos — todos documentados, nenhum omitido (ver a tabela "Escopo reduzido ou adiado" do [diário do plano](11-search/progress.md)): o trio prazo/abort/`429` do B-22, o teto proativo da prévia do substituir (S-131), a consulta de uma aba de pasta não sobrevivendo a uma troca de aba sem recarregar (S-161, *routing* do 06), e nove cenários do B-09 (S-47, S-49…S-55, S-58) que a prosa do plano dizia concluídos sem nunca terem tido teste de integração HTTP próprio — achado só ao fechar, nesta sessão, a pendência deliberada de S-61 (p95 medido, não suposto, numa pasta de 50 mil), S-62 (cancelamento: `LocateCache` conta, por listagem fria, quantas consultas HTTP ainda esperam o resultado) e S-63 (nome de arquivo não-UTF-8 omitido e contado em `skipped`, novo campo do contrato de `GET /search/files`). **Mas o plano não fecha ainda**: `pnpm verify` tem os sete portões verdes, mas `pnpm verify:full` reprovou três vezes seguidas no gate 7, sempre na mesma causa — o teste de performance do próprio S-61 (p95 < 150 ms), limpo isolado e sob disputa moderada de CPU, mas instável sob a disputa agregada de ~549 suítes do backend rodando ao mesmo tempo (166 ms, depois 182 ms, depois um timeout de 20 s, cada tentativa com mais amostras, nenhuma resolvendo a causa real — medido com processos de CPU saturando os núcleos de propósito: é disputa real do agendador do SO sob carga pesada, não ruído estatístico). Três ciclos sem progresso no mesmo portão, pela mesma causa: parado aqui para o usuário decidir, em vez de insistir numa quarta tentativa — isolar esse teste do *pool* de workers da suíte principal (infra nova, fora do alcance desta sessão) ou aceitá-lo como mais um caso da classe já catalogada "Load-flaky backend tests", rodado isolado quando for o único a falhar. Nada commitado. Ver o [diário do plano](11-search/progress.md) |
| 2026-11-05 | **Plano 27 — Perdas da conversa concluído** (F0…F8, 31/31 tarefas) | O backend não perde mais nenhuma mensagem do agente: toda variante do SDK tem destino declarado, o aviso canônico (`session.notice`) cobre hook, troca de modelo, erro e retirada, a mídia de uma tool chega sem bytes crus no WS, e o histórico reconstrói o mesmo que o ao vivo mostrou — web e app com o mesmo elemento para cada caso novo. Durante a E2E (B-26, o e2e do app — a fase hoje chamada F8), a R-08 (o balão fantasma da compactação no app) foi achada e corrigida — gap de fidelidade do **fake de e2e**, não do produto — e uma segunda lacuna, a R-10 (os avisos de hook somem ao reabrir a conversa pelo histórico), foi medida como propriedade real do transcript do Claude (nenhum rastro de hook sobrevive nele, a mesma medição da F5/B-17 estendida) — o usuário decidiu corrigi-la com uma fonte de verdade própria em vez de reduzir o escopo do cenário: a **F7** (Persistência de avisos), aberta durante a execução da E2E, deu ao backend um armazém de `session.notice` fora do transcript, neutro de motor, escrito ao vivo e mesclado numa releitura fria — renumerada para antes da E2E porque ela é sempre a última fase do plano (regra violada por um tempo, corrigida em 2026-11-05: ver o [diário do plano](27-conversation-losses/progress.md#decisões-tomadas-durante-a-execução)). Fechar o critério de conclusão (`pnpm verify:full`) achou mais dois problemas, nenhum deste plano: um laço infinito de render (`AgentSettingsRoute.tsx`, plano 13, chamando `nameAgents()` direto no corpo do render — a própria correção do `{{agent}}` deste plano, B-19/F6, fez essa chamada repetida forçar um re-render a cada vez, para sempre; o sintoma — "no refresh token" — era só a thread JS presa demais para a renovação de token rodar a tempo) e nove dependências vulneráveis pré-existentes no repositório inteiro (`zod`, `body-parser`, `multer`, `undici`, `seroval`, `fast-uri`, `glob`, `minimatch`, `qs`) — corrigido com `nameAgents()` virando no-op quando chamada com o mesmo diretório, e os `pnpm.overrides` por caminho (não um bloqueio cego, que quebrava `eslint-plugin-jsx-a11y`, cujo próprio `minimatch@^3.1.2` nunca esteve na faixa vulnerável). `pnpm verify:full` com os onze portões verdes; `pnpm test:e2e` (154 casos) e `pnpm test:e2e:mobile` (17 arquivos, só as duas falhas alheias já catalogadas — `live_history_test.dart` S-128/S-129, a R-12 do plano 13; `chat_layout_test.dart` S-120, carga de outra sessão) verdes; `pnpm test:e2e:live` contra o Claude real, os seis casos, incluindo o `smoke-live` das S-105/S-106 deste próprio plano. Ver o [diário do plano](27-conversation-losses/progress.md) |
| 2026-11-01 | **Plano 13 — Configuração do Claude concluído** (F0…F4, 47/47 tarefas) | A tela inteira de configuração do Claude: modelos e modos padrão (por pasta, sobrepondo o do usuário), servidores MCP (domínio, segredos nunca de volta, composição por sessão, status vivo, `.mcp.json` de projeto aprovado por conteúdo, teste de conexão, permissão de tool MCP pelo `kind`), plugins locais e de marketplace, e as sete seções da extensão do Claude — memória, slash commands, subagents, output styles, hooks, permissões, skills (com o plugin sintético de usuário/sistema). F4 fechou com o `smoke-live` (B-46) contra o Claude real: servidor composto `connected`, tool MCP real pelo `canUseTool`/`PreToolUse`, segredo ausente do `cmdline`, subagent de projeto pedindo permissão (S-196, S-198); skill de usuário pelo plugin sintético, `allow` do `CLAUDE_CONFIG_DIR` isolado continuando sem dispensar o `canUseTool` (S-197) — achado real e ainda aberto, fora do escopo de fechar aqui: a sonda efêmera de skills nunca compõe plugins antes de uma sessão viva (13 · R-11). Quatro fixtures (tool MCP composta, skill de usuário, slash command/subagent de projeto, output style) entraram na paridade de conteúdo do plano 26 (`render:check` verde, S-214). No fechamento, três achados de contrato obsoletos desde a migração do plano 28 — nunca desta task, nunca investigados a fundo porque o `pnpm verify:full` não rodava de ponta a ponta fazia tempo: o campo `toolName` que `permission.requested` não carrega mais, o rótulo "Agent SDK"/"Claude CLI" da tela Sobre do web, e a descrição literal de uma tool Agent que o próprio Claude escreve livre (não fixa pelo frontmatter) e mudou ao regravar a fixture no app — os três corrigidos para o contrato/conteúdo real. E uma regressão real do mesmo período: a S-91 (celular, teclado aberto) não cabia mais por 27 px desde que o commit `5eff398` (plano 28) trocou o rótulo "Claude" da barra de visões do celular pela chave neutra `{{agent}}` → "Claude Code", longa demais para a coluna e quebrando em duas linhas — achada por `git bisect` real entre o fechamento do [plano 09](09-chat-layout/progress.md) e hoje, corrigida sem truncar o nome (perderia legibilidade) e sem reabrir o [R-04 do 09](09-chat-layout/progress.md), mantido ✅ como documentado. `pnpm verify:full` verde (o ruído de carga já catalogado em gate 9 — `claude-panel-sessions`/`claude-panel-phone`/`live-history`, timeouts de 120 s — nunca essas specs, nunca a causa original); `pnpm test:e2e:mobile` 39/40, só `live_history_test.dart` S-128/S-129 falhando deterministicamente, confirmado alheio a este plano (arquivo intocado, o mesmo cenário limpo no Playwright) e documentado como pendência conhecida por decisão do usuário (13 · R-12) — escopo real do plano 22. Ver o [diário do plano](13-claude-settings/progress.md) |
| 2026-10-19 | **Plano 26 — Paridade da conversa no app: F0…F7 com tarefas e cenários prontos, ainda não concluído** | 26/26 tarefas e 78/78 cenários. O app passou a desenhar a conversa como o web: markdown de verdade no balão (tabela larga, código realçado, Mermaid, "Copiar mensagem"), texto e ferramentas de subagent já não descartados (lista achatada, nunca árvore — confirmado como o próprio desenho do web), saída da tool colorida por ANSI real, diff de `file.edit`/`file.write` lido da rota do backend, tokens do turno e o link da trilha por `kind` (nunca pelo nome da tool, D-16). O portão de paridade (`render:check`) não aceita mais nenhuma entrada `pending`, e cinco fixtures de conteúdo (`packages/contracts/fixtures/conversation-parity/`) provam que o web e o app projetam o mesmo conteúdo das mesmas mensagens, ao vivo e pelo histórico. `pnpm test:e2e:mobile conversation_parity_test` e `pnpm test:e2e:live conversation-parity` verdes — o último contra o Claude real, confirmando que `parent_tool_use_id` e os blocos de texto de uma resposta continuam na forma que as fixtures assumem. A sonda do nome cru de uma tool MCP fica só na spike (D-33): `session.start` ainda não aceita um servidor MCP avulso, o que só a tela de configuração do plano 13 traz. A F7 levou catorze ciclos no emulador (D-34) — nenhum defeito do produto, quatro do próprio arnês de teste. **Mas o plano não fecha ainda**: `pnpm verify:full` reprovou três vezes seguidas no portão 9 (e2e do web) com o mesmo `SessionLimitReachedError` — o limite de 10 sessões simultâneas do backend, batido perto do fim de uma rodada longa, antes mesmo deste plano tocar qualquer spec do e2e do web. É carga, não regressão (nenhum arquivo de `e2e/specs/` foi tocado), mas três ciclos iguais no mesmo portão pedem parar e escalar — o usuário decidiu repetir o `pnpm verify:full` mais tarde, com a máquina mais livre, em vez de fechar o plano agora ou investigar o vazamento de sessão como trabalho novo. O plano 13 (F2) continua esperando o fechamento de verdade (13 · D-31) |
| 2026-10-17 | **Plano 28 — Núcleo neutro de agente concluído** (F0…F7) | 48/48 tarefas e 136 cenários. A porta de motor, as ferramentas e interações canônicas, os modos e o uso, o teste de todos os dois lados (web e app) contra um segundo motor de verdade (B-43…B-45), a regressão com o Claude real (`smoke-live` achando e fechando um variant novo do SDK, `system:commands_changed`, mapeado como `session.commandsChanged`) e, por fim, o baseline de neutralidade **vazio** — `--write-baseline` saiu do script, e a janela do protocolo anterior (`v-1`) fechou de ponta a ponta: o `protocol-window.ts` inteiro, as rotas `/claude/*` (a legada e as três duplicadas de `ClaudeController`), os campos de nível raiz de `GET /diag/versions`, e a migration `0026` derrubando `claude_session_id` das três tabelas que a B-11 havia copiado para `(engine, conversation_id)`. `pnpm verify` com os sete portões verdes; o `pnpm verify:full` fecha o plano. Achados fora do enunciado original documentados em D-50 |
| 2026-10-10 | **Plano 28 — Núcleo neutro de agente criado; a ordem dos planos muda** | a partir da [discovery 10](../discovery/10-nucleo-canonico-e-agentes-isolados.md), por pedido do usuário: preparar para vários agentes de código, com as mensagens do web e do app canônicas, o código de um agente só isolado nas três pontas e nada no núcleo de visualização dependente de um agente. 8 fases e 47 tarefas, com 130 cenários. A ordem passa a ser 26 · F1 → 28 → 26 · F2…F7 → 13 · F2…F4 → 27 → 15, 14, 16, 18 → 19 ([índice](README.md#ordem-de-execução), 28 · D-01). Os planos 12, 13, 14, 15, 16, 18, 19, 26 e 27 tiveram as tasks ainda não executadas ajustadas às diretivas na mesma data, cada um com a sua decisão ✅; a B-08 do 15 fica pausada até a F5 do 28 |
| 2026-10-09 | **Plano 25 — Navegador de arquivos no app concluído** (F0…F7) | 32/32 tarefas e 153 de 153 cenários. O app ganhou o painel de arquivos à direita (na sessão e na tela da pasta) e um leitor **somente leitura**: texto virtualizado com quebra e pinça, markdown com tabela larga, links pela regra do web e `mermaid` desenhado pelo próprio Mermaid do web num WebView fora da tela ([ADR-024](../architecture/shared/00-decisions.md#adr-024--o-app-desenha-mermaid-num-webview-fora-da-tela-sem-rede-e-sem-navegação)), PDF pelo PDFium (lido por intervalo pelo cliente do app, com senha só em memória) e imagem com zoom; e o download em stream para o "salvar como" do sistema, com progresso, cancelar e uma retomada do mesmo `ETag`. No backend, as rotas de `files` passaram a pedir aparelho aprovado a todo token que não é do web (B-32). O e2e achou e corrigiu dois defeitos (o painel por cima da conversa ao voltar, e o diagrama com link) e devolveu o `makeFolder` ao `folders_test`. `pnpm verify:full` com os onze portões verdes e `pnpm test:e2e:mobile` com 38 de 38 |
| 2026-10-09 | **Plano 21 — Rich previews concluído** (F0…F4) | 23/23 tarefas e 74 de 74 cenários. A prévia de PDF virou o leitor do pdf.js: rolagem corrida, zoom e ajustes (também por `Ctrl+=`/`-`/`0` e `Ctrl`+roda), texto selecionável, links pela regra do `Markdown`, PDF com senha só em memória, painel com índice e miniaturas, busca com `Ctrl+F` no leitor, e a posição lembrada por aba. O `Markdown` — prévia, resposta do Claude e plano para aprovar — desenha tabela larga numa caixa que rola e bloco `mermaid` fechado como SVG sanitizado em três camadas ([ADR-020](../architecture/shared/00-decisions.md#adr-020--diagrama-mermaid-é-svg-inline-sanitizado-em-três-camadas)). `pnpm verify:full` com os onze portões verdes; o app Flutter não é tocado pelo plano, e o `test:e2e:mobile` não foi rodado |
| 2026-10-08 | **Plano 24 — Perguntas estruturadas concluído** (F0…F6) | 25/25 tarefas e 110 de 111 cenários. O `AskUserQuestion` deixou de ser uma permissão genérica com o JSON: o backend normaliza a pergunta (`interaction`), valida e entrega as respostas por id ao SDK, com prazo próprio, push e trilha; o web e o app respondem por um card feito para isso — escolha única, múltipla e "Outro", em passos no app, "Não responder" com motivo —, e a linha da tool mostra o que foi respondido, ao vivo e ao reabrir o histórico (também no seguidor do plano 22). `pnpm verify:full` com os onze portões verdes; `pnpm test:e2e:mobile` 34/35: o 05·S-79 (a renovação recusada no meio de um turno escapando como erro não tratado) falha nas corridas completas sem instrumentação e passa com qualquer sonda — a causa não foi achada em cinco ciclos, e o usuário decidiu fechar e abri-lo como pendência própria ([D-39](24-structured-questions/decisions.md#f6--e2e)) |
| 2026-10-08 | **Plano 22 — Histórico ao vivo concluído** (F0…F7) | 37/37 tarefas e 130 cenários. O leitor do web e do app acompanha, ao vivo, a conversa conduzida em outro cliente (assinatura `transcript.follow` com sondagem compartilhada no backend, "N novas", "trabalhando em outro cliente…", reset na cadeia reescrita) e a mostra como o Claude Code: pensamento rotulado e "até N s", autor por turno, título e IN/OUT da ferramenta com a saída completa sob demanda, imagem do prompt. `pnpm verify:full` com os onze portões verdes (e2e do web incluído) e `pnpm test:e2e:mobile` 32/32. No caminho, três defeitos fora do plano, corrigidos com teste: a corrida de duas respostas ao mesmo pedido de permissão e a janela da `PermissionBridge` (plano 23), o `<pre>` de saída sem alcance pelo teclado (F5), e a recusa de renovação que escapava pelo `DeviceController` do app (05·S-79, exposta pelo card do plano 23); e o par `@modelcontextprotocol/sdk` do Agent SDK passou a ser declarado pelo backend (GHSA-6qxp-vccf-f47h) |
| 2026-10-08 | **Plano 25 — Navegador de arquivos no app criado** | a partir da [discovery](../discovery/07-navegador-de-arquivos-no-app.md), por pedido do usuário: o app mostrava a conversa, mas não os arquivos que ela produz. O plano dá ao app um painel de arquivos à direita e um leitor somente leitura (texto, markdown com `mermaid`, PDF, imagem, com zoom) e o download pelo "salvar como" do sistema, sem tocar no web; no backend, só um guard: a pasta é lida só por aparelho aprovado (D-12, pelo usuário). Começa por um spike que escolhe os motores com medida, e conserta antes a sessão que deixava de notificar sob uma tela empilhada (o histórico já tinha o problema) |
| 2026-10-08 | **Plano 24 — Perguntas estruturadas criado** | a partir da [proposta](../discovery/05-perguntas-estruturadas.md), por pedido do usuário: o `AskUserQuestion` aparecia como permissão genérica, com o JSON, e qualquer resposta deixava o Claude com "The user did not answer the questions." O plano normaliza a pergunta no backend (`interaction`), responde por id, valida antes do SDK, e tira as perguntas do alcance das regras de allow — que o alcance "a tool inteira" do plano 23 deixava gravar com um toque |
| 2026-10-07 | **Plano 23 — Permissões fluidas concluído** (19/19 tarefas, 100/100 cenários) | Permitir tudo no chip da sessão, no web e no app, e o alcance das regras (prefixo, linha composta, tool inteira). Unitários, integração e os e2e do web e do app verdes; o `pnpm verify:full` da árvore ainda reprova por trabalho em andamento do plano 22 (`contracts-guards.spec.mjs`, `.env.example`, `failure_messages.dart`) — ver o [diário do plano](23-fluid-permissions/progress.md) |
| 2026-10-07 | **Plano 23 — Permissões fluidas criado** | por pedido do usuário: web e mobile perguntavam o tempo todo, apesar das aprovações e regras. As 11 regras gravadas eram a linha exata e nunca voltaram a casar. O plano traz o modo Permitir tudo no chip da sessão (um modo nosso, o SDK continua em `default`, [ADR-022](../architecture/shared/00-decisions.md)) e o alcance das regras (prefixo, linha composta, tool inteira) |
| 2026-10-05 | **Plano 10 — Layout do chat no app concluído** (F10, o e2e) | 48/48 tarefas e 177 de 178 cenários — a S-140, o APK num celular de verdade pelo cabo, é verificação manual que fica com o usuário; `pnpm test:e2e:mobile` 28/28 em duas rodadas seguidas e `pnpm verify:full` verde. Três suítes novas no emulador: o endereço de conexão (com a troca para outra origem da mesma stack, que a stack do e2e passou a aceitar), as pastas e sessões com o navegador como segundo cliente, e o layout do chat em 360×640 com teclado, em 200 % e nas diretrizes de acessibilidade. O e2e achou e a F10 corrigiu cinco defeitos do app — o `ApiClient` refeito no meio de um build depois de trocar de endereço, o replay perdido da sessão aberta pelo próprio app (sem pasta, modelo, modo e às vezes o primeiro prompt), a pílula que media um card descartado, o chip do modo espremido na barra e o "Encerrar" que tirava a tela da sessão — e dois de acessibilidade. Duas decisões do agente esperam o usuário: D-30 e D-31 |
| 2026-10-04 | **Plano 22 — Histórico ao vivo criado** | a partir da [proposta](../discovery/04-historico-ao-vivo-e-fiel.md): tudo o que o Claude Code mostra de uma conversa chega ao vivo ao web e ao app, mesmo conduzida em outro cliente, e como ele mostra. 8 fases, 37 tarefas, 130 cenários e 17 decisões, respondidas na criação |
| 2026-10-04 | **Plano 10 ganhou as pastas e sessões do web (F7…F9) e a instalação por USB (F6); o E2E voltou a ser a última fase (F10)** | por pedido do usuário: várias pastas abertas (as mesmas abas do web), a tela da pasta e várias sessões com um painel que troca entre elas; e `pnpm mobile:install`, o APK de debug no celular do cabo com os endereços da rede e do `pnpm dev:public`. As fases entraram antes do E2E, que foi renumerado para o fim; F6…F9 concluídas na mesma data |
| 2026-10-04 | **Plano 17 — a F3 concluída: o celular fica sabendo que foi aprovado** | o push `deviceApproved` e o app que se atualiza ao ser aprovado, por pedido do usuário (ele aprovou o celular no navegador, e o celular não ficou sabendo); a fase entrou antes do E2E, que passou a ser a F4 |
| 2026-10-03 | **Plano 21 — Rich previews criado** | o PDF como num leitor de verdade e o markdown com tabelas largas e diagramas `mermaid`, em todo lugar onde markdown aparece. 5 fases, 23 tarefas, 74 cenários e 15 decisões respondidas pelo usuário; a B-03 (o desenho cancelado) entrou antes do plano, ao investigar o defeito |
| 2026-10-02 | **Plano 20 — Dev public criado** | `pnpm dev:public`: a stack do `pnpm dev` atrás de um túnel HTTPS, num domínio só, para usar o web — e depois o app — de fora desta máquina. A F0 ficou com a B-06, a verificação à mão, pendente |
| 2026-10-03 | **Plano 10 ganhou a F5 — Endereço de conexão; o e2e passou a ser a F6** | por pedido do usuário: a tela do app com três radios (interno, externo e outro, com campo de texto), a escolha guardada no aparelho para não se perder. Do endereço, uma origem só, saem API, WS e login; só `https` fora do `localhost`; o encaminhamento do plano 20 passa a valer no modo local, e o backend passa a aceitar uma lista explícita de issuers (D-15, condicionada ao spike da B-25; se ele reprovar, a decisão volta ao usuário). O e2e da F6 prova o layout e o endereço juntos. 6 tarefas, 29 cenários, 8 decisões |
| 2026-10-03 | **Plano 10: as 8 decisões em aberto respondidas pelo usuário** | todas seguem a recomendação, e nenhuma muda tarefa ou cenário: o plano começa agora que o 09 fechou (D-03), um mapa declarado prova que os textos comuns são iguais no web e no app (D-04), o rascunho no toque na pasta (D-05), a regra de barra do 09 medida em 360 dp (D-06), `/` abre a folha de comandos (D-07), id e custo na folha do status (D-08), pressionar e segurar para as ações da mensagem (D-09) e o push da sessão na tela suprimido (D-10, que fechou o gap: em primeiro plano quem notifica é o nativo) |
| 2026-10-03 | **Plano 09 — Layout do chat concluído** (F4, inline; F5, e2e) | 32/32 tarefas e 92 cenários; `verify:full` com os onze portões verdes (e2e 122/122), e o `chat-layout.spec` duas vezes seguidas, 36/36. Inline: o indicador do turno na cauda, o thinking vivo, a permissão e o plano no lugar da tool (ou na cauda até a linha chegar), a linha da decisão, a pílula e o comando `Mod+Alt+P`, a lista de tarefas sobre a caixa, editar, bifurcar e desfazer pela mensagem. Achados: a norma do 03 de foco no negar nunca tinha sido implementada no web; a resposta atrasada não era vigiada (o `respond` passou a devolver o id do frame). A 360×400 o card se responde com o teclado fechado (ver o progresso do plano). O contrato não mudou: o plano 10 começa sem `test:e2e:mobile` pendente deste |
| 2026-10-02 | **Plano 08 — Painel do Claude concluído** (F6, o e2e) | 58/58 tarefas e 275 cenários; `verify:full` com os onze portões verdes (e2e 102/102), `test:e2e:mobile` 15/15 e `test:e2e:live` 3/3. O e2e achou e a F6 corrigiu: o prompt que não aparecia na conversa (o backend passou a dizê-lo, como o contrato já previa), o modo depois de aprovar o plano, o `session.started` atrasado da sessão nascida no rascunho, a rolagem lateral num telefone e o diff que rola sem foco; o `smoke-live` achou a variante `command_lifecycle` que o `uuid` do prompt trouxe. O plano 09 (layout do chat), que esperava a F6, pode começar ([09 · D-01](09-chat-layout/decisions.md#f0--normas)) |
| 2026-10-02 | **Plano 10 — Layout do chat no app criado; os planos 10…19 passaram a 11…20** | o app sai do plano 09 e ganha o seu, com paridade com o painel web (10 · D-01). A renumeração foi feita pelo `pnpm plan new --at 10`, novo nesta data: pastas, títulos, links, âncoras e referências explícitas em docs e comentários de código. As referências soltas ("o 18 empacota"), que a renumeração anterior não tinha tocado, foram revisadas uma a uma pelo sentido |
| 2026-10-02 | **Plano 09: as 16 decisões em aberto respondidas pelo usuário** | treze seguem a recomendação: caixa até 40 % com menu de excesso, enviar/parar híbrido, motivo na tela só para bloqueio real, menu "Commands" sai, alternar modo pela palette, encerrar com diálogo, custo no tooltip e na status bar, permissão na linha da tool, foco que respeita a caixa, tarefas sobre a caixa, desfazer na mensagem e no `⋯`, verbos sorteados, e o app fora do plano (D-03, que virou o plano 10). **Três mudam o plano:** o 09 roda depois da F6 do 08 (D-01), o contrato pode mudar (D-02), e a caixa da sessão encerrada fica ativa e retoma no Enter (D-05). O plano foi revisado para as três na mesma data, e a B-11 ganhou o esforço só no rascunho (08 · D-16) |
| 2026-10-02 | **Plano 09 — Layout do chat criado; os planos 09…18 passaram a 10…19** (hoje 11…20, depois que o 10 entrou) | o usuário reprovou a disposição do painel do 08 e pediu o molde do plugin do VS Code: só a conversa rola, o composer sempre à vista, thinking, processamento e permissão inline, os controles na barra da caixa. O plano entra logo depois do 08; pastas, títulos, links, âncoras e referências dos planos seguintes foram renumerados na mesma data, e as referências deste histórico já usam os números novos. 6 fases, 32 tarefas, 86 cenários e 16 decisões em aberto, com recomendação |
| 2026-10-01 | **Plano 07 concluído — F6, F7 e F8** | o núcleo pela porta do usuário (F6: abrir, editar, salvar no disco, criar de modelo, renomear, apagar, o Claude roteirizado no mesmo arquivo — conflito, comparar, sobrescrever, e o desfazer do turno preservando a edição humana —, abas de pasta, grupos, celular, axe), prévias e transferência (F7: `raw` com `Range` e cabeçalhos da D-18, zip em stream, upload `multipart` em stream com manifesto e `207`, markdown seguro em `shared/` para o plano 08 reusar, imagem e PDF por blob, hexadecimal e texto paginados, upload e download na web) e o histórico local (F8: tabela `file_history_entries` + blobs por hash, purga sob advisory lock, guardar antes de salvar, apagar, restaurar e substituir por upload, restaurar com `If-Match`, apagar com **Desfazer**, Linha do tempo). O e2e achou dois defeitos de acessibilidade — o menu de contexto modal do Radix e o contraste do `vs-dark` —, corrigidos com teste. Executadas juntas, com o `verify:full` só no fim, por pedido do usuário. `pnpm verify:full` 0 (11 portões, e2e 86/86) e `pnpm test:e2e:mobile` 15/15. Escopo reduzido declarado no [diário](07-explorer-and-editor/progress.md#escopo-reduzido-ou-adiado) (pasta vazia no upload, download em stream, cancelar um arquivo do lote). Os planos 08 e 11 podem começar |
| 2026-09-30 | **Plano 06 concluído — F6** | o workbench provado pela porta do usuário: abrir pasta das raízes até a URL com o caminho real, a sessão da aba na pasta dela (o Claude roteirizado, da gravação nova `cwd-turn`, diz o diretório), abas que sobrevivem à recarga, menu Arquivo, paleta, notificação da pasta que sai da allowlist, celular a 360 px e axe nos dois temas. O e2e achou dois defeitos da F3/F4 — toda recarga apagava o layout guardado das abas, e o primeiro `Esc` no centro de notificações fechava só um tooltip —, corrigidos com teste. `pnpm verify:full` 0 (11 portões). Depois dele, e **sem novo `verify:full`** (decisão do usuário ao encerrar): o log de I/O passou a dizer o status real de uma recusa, e o runner do e2e deixou de bloquear o loop que drena o log do backend — o `smoke-live` lia um log parado no boot; validados por checagens direcionadas ([diário, ciclo 34](06-workbench/progress.md#histórico-de-validação)) |
| 2026-09-28 | **Plano 05 concluído (F4)** | os limites pela porta do usuário, nas duas pontas, sobre uma **stack de limites** própria da execução (05 · D-13): teto, ociosidade, ritmo, token que expira no meio do turno e renovação recusada. Os cenários acharam o produto travando sob limite — o iniciador do web preso em "Starting…" e o toque na pasta do app sem efeito no teto, a sessão aberta pela tela inicial tratada como de outro navegador, a primeira requisição de cada carga do web sem token, e o app que continuava "logado" com a renovação recusada — todos corrigidos com teste. O `4429` virou o estado `throttled`, com o motivo na tela. `pnpm verify:full` 0, `pnpm test:e2e:mobile` 15/15, `pnpm test:e2e:live` 2/2. Os planos 06–18 podem começar ([06 · D-02](06-workbench/decisions.md)) |
| 2026-10-01 | **Plano 08, F0, F1 e F2 concluídas** | F0: anexos do prompt, thinking, subagents, compactação, fila, fork e esforço no contrato das três pontas, códigos novos e 18 fixtures gravadas — o spike achou o `@caminho` lido pelo CLI sem `Read` nem auditoria (R-10, que a B-44 fecha) e que o esforço não muda no meio da sessão (D-16). F1: a view "Sessões do Claude" da aba de pasta — em execução aqui, ativas em outro lugar, histórico —, `GET /sessions`, atividade no histórico, subpastas, e os links de sessão e de conversa. F2: markdown seguro, código com copiar e inserir no editor, caminhos que abrem no editor, tools compactas com ANSI, thinking recolhido, subagents aninhados, aprovar plano, resumo e custo do turno, copiar e buscar, e a lista de tarefas nas duas formas do CLI (D-25, `CLAUDE_CODE_ENABLE_TODO_TOOLS=1`; o `taskId` do histórico sai do texto do resultado). `pnpm verify:full` 0 (e2e 88/88); `pnpm test:e2e:mobile` 15/15 |
| 2026-09-28 | **Plano 13: as 21 decisões em aberto respondidas pelo usuário** | vinte seguem a recomendação: store de MCP nosso com `strictMcpConfig`, segredo cifrado entregue por `setMcpServers()` e nunca pelo argv, módulo `claude-config`, fixture MCP stdio própria, padrões por usuário e por pasta, catálogo por sessão viva ou sonda efêmera, conta visível a quem tem raiz, teste de conexão com dono neste plano, esta tela dona dos padrões, apertar-vale-já, `.mcp.json` aprovado por digest, regras `mcp__` revogadas quando o programa muda, annotation só sobe risco, indicador de MCP entregue aqui, configuração de projeto lida pelo formato publicado e só leitura, criação pela escrita do 07, shell inline desligado para todas as origens se escapar da aprovação e skills de sistema por leitura tolerante. **Uma muda o plano:** plugins de marketplace entram (13 · D-15), baixados pelo backend para diretório próprio, só de marketplace declarado no arquivo da allowlist, fixados e atualizados só por decisão — nasce a B-47, com S-200…S-213 |
| 2026-09-28 | **Plano 12: as 11 decisões em aberto respondidas pelo usuário** | todas seguem a recomendação, e nenhuma muda tarefa ou cenário: step-up por `auth_time` + `max_age` (300 s, reanexar também exige, falha fechada), texto UTF-8 com fluxo no servidor, scrollback por terminal headless com uma connection por terminal, interruptor por `sub` no arquivo da allowlist, "só do web" por `azp` (o `Origin` com o 19), trilha só do ciclo de vida e nunca as teclas, `node-pty` carregado sob demanda, os limites propostos, shell integration injetada no spawn, perfis detectados + personalizados e xterm com renderizador DOM em chunk próprio. O empacotamento do `node-pty` fica como nota ao [plano 19](19-distribution/README.md) |
| 2026-09-28 | **Plano 11: as 8 decisões em aberto respondidas pelo usuário** | sete seguem a recomendação: `@vscode/ripgrep` fixado com `RC_RIPGREP_PATH`, exclusões da árvore do 07 somadas às do VS Code, o ripgrep como único motor do substituir, aplicar por arquivo como o ADR-013, tetos medidos antes de fechar a F1, cache do localizador com TTL e editor de resultados salvável como `.code-search`. **Uma muda o plano:** a busca e a prévia respondem em fluxo NDJSON desde o início (11 · D-02), sempre com uma linha final `end` ou `error`, e a ordem é montada no cliente. Isso mudou B-03, B-04, B-10, B-11 e B-13 e trouxe os S-163…S-171. O empacotamento do ripgrep virou a D-08 do [plano 19](19-distribution/decisions.md) |
| 2026-09-28 | **Plano 08: as 23 decisões em aberto respondidas pelo usuário** | todas seguem a recomendação, e nenhuma muda tarefa ou cenário: menção por referência lida pelo `Read`, imagem por upload HTTP, diff do input com o snapshot, fila de prompts no backend, subagents encaminhados, `session.setEffort`, editar e reenviar sempre por fork, link na search do workbench, rejeitar por arquivo e por trecho com `revision`, sessão que nasce no primeiro prompt, catálogo com cache e query efêmera, `@` pelo localizador do plano 11. Spikes e medidas da F0 confirmam ou acionam o desvio já decidido |
| 2026-09-28 | **Plano 07: as 20 decisões em aberto respondidas pelo usuário** | todas seguem a recomendação, e nenhuma muda tarefa ou cenário: módulo `files` por porta, trilha antes do disco com `503`, `ETag` sha256 com `If-Match` obrigatório, watch por WS com `seq` por `watchId` e sem replay, fronteira na pasta aberta, Monaco sob demanda. A D-08 (watcher) fica 🔄 até o spike B-19; os números de D-04 e D-16 são provisórios até a medida |
| 2026-09-28 | **Plano 06: as 14 decisões em aberto fechadas pelo usuário** | dez seguem a recomendação. Quatro mudam o plano: as rotas `/sessions/$id` e `/history…` saem sem deep link, e ler, continuar e desfazer conversa antiga pelo web **passa ao [plano 08](08-claude-panel/README.md)** (06 · D-07; o 08 ganhou a D-24); o histórico de notificações vai para o servidor — 30 dias, teto de 200, "lida" sincronizada — com a nova B-40 (06 · D-17); a aba inativa mantém sessões e terminais anexados, o que fecha a D-11 do 08 e a exceção do 12 (06 · D-11); a allowlist recarrega só por `SIGHUP`, e a regra "nunca watch" de backend/03 fica (06 · D-15) |
| 2026-09-26 | **Decisões bloqueantes resolvidas pelo usuário** | Keycloak próprio (05 · D-05, emenda na ADR-010); exposição e certificado são da infraestrutura (19 · D-04, D-05); Linux, macOS e Windows, teste só em Linux (19 · D-01); workbench em React (06 · D-01, ADR-014); seletor só dentro das raízes (06 · D-03); terminal com as travas (12 · D-01, ADR-017); e os planos 06–18 esperam o 05 fechar (06 · D-02). A arquitetura ganhou a seção "Onde o produto roda, e como é alcançado" |
| 2026-09-26 | **Planos 06 a 18 criados** | o cliente no molde do VS Code, a partir da recusa da web pelo usuário: workbench por aba de pasta, arquivos, painel do Claude, busca, terminal, e uma tela por assunto (configuração do Claude, trilha, regras, uso e custo, dispositivos, logs). Inteligência de linguagem e depuração chegaram a ser planejadas e saíram no mesmo dia, antes de publicadas — por isso a numeração foi refeita sem buraco; git fora. O planejamento achou cinco defeitos no que está entregue (ver "Onde o projeto está"). `pnpm plan new` corrigido: punha a linha do plano novo na tabela errada do progresso geral |
| 2026-09-26 | **Plano 04 concluído — F5** | o ciclo pela porta do usuário: S-46…S-51 e S-53 no Playwright (e2e 45/45), S-48 também no `integration_test` do app, e S-52 no `smoke-live` contra o Claude real (`pnpm test:e2e:live` 2/2). O backend roteirizado grava o que reproduz e escreve os `Write` no `cwd`. Corrigidos no caminho: o primeiro `session.attach` dos dois clientes passou a mandar `resumeFromSeq: 0` (S-88), e `CLAUDE_CONFIG_DIR` vazio deixou de chegar ao CLI. `pnpm verify:full` 0; `pnpm test:e2e:mobile` 9/9 |
| 2026-09-26 | **Plano 04, F3 e F4 concluídas; escopo movido para o plano 05** | F3: menu vindo de `supportedCommands()` por `GET /sessions/:id/commands`, filtro por metadado no backend, cache por versão do CLI e workspace, comando inexistente recusado com `INVALID_INPUT`, `/init` pelo fluxo normal. Fechou também a dívida S-89/S-90 do plano 01. F4: desfazer nosso — prévia por `GET /sessions/:id/checkpoints`, `session.rewindFiles`/`session.rewound` nas três pontas, alteração manual preservada, sem link, atômico, auditado antes do disco, alcance pela conversa (migration `0013`) e purga em job. `pnpm verify:full` 0. Movidos para o [plano 05](05-hardening-operations/progress.md#dívida-herdada-do-plano-04): prompt durante um desfazer, e o prazo no cliente para uma retomada sem resposta |
| 2026-09-25 | **Plano 04, F1 e F2 concluídas** | histórico nas duas pontas e a recarga do `gap`; retomada in-place (nossa), por fork (externa) e por `attach` (viva), auditada antes do subprocesso (migration `0012`). `pnpm verify:full` 0 |
| 2026-09-25 | **Plano 04, F0 concluída** | o histórico lido só pelas funções do SDK, cercado pela allowlist, paginado pela cauda com cursor estável, e a procedência gravada antes do subprocesso (migration `0011`) |
| 2026-09-24 | **Plano 03 concluído — F3 e F4** | F3: retenção de 90 dias (2160 h), purga que se registra na mesma instrução, job e `pnpm db purge`. F4: o ciclo da regra pela porta do usuário, S-41…S-46 e S-92, no Playwright e — S-44, S-46 — no `integration_test` do app. Corrigidos no caminho: revogação simultânea registrada duas vezes, filtro da trilha perdido no login, e a frase do app para resolução por regra. `pnpm verify:full` 0 (e2e 36/36); `pnpm test:e2e:mobile` 8/8 |
| 2026-09-24 | **Plano 03, F2 concluída** | a trilha é consultável: filtro, paginação por cursor estável sob escrita concorrente, índices verificados por plano de execução, e a tela `/audit`. O veredito e o `traceId` nascem com a entrada (D-15, D-16, migration `0009`); da entrada auto-resolvida se abre a regra, inclusive revogada (D-18). `pnpm verify:full` 0. E2E da trilha segue na F4; a trilha no app não tem dono |
| 2026-09-24 | **Plano 03, F1 concluída** | as regras têm tela nas duas pontas, e a aprovação oferece `project`/`always` com o padrão e a validade na própria sugestão (D-12, mudança de contrato nas três pontas); escopo persistido sempre em dois passos (D-14). `pnpm verify:full` 0, com o e2e novo (S-68) revogando pelo navegador |
| 2026-09-24 | **Plano 03, F0 concluída** | a aprovação deixa de ser repetitiva: regra `project`/`always` persistida, com validade e teto, resolvendo antes de notificar e publicando `permission.resolved` com `auto: true`; revogar vale na próxima invocação da sessão já de pé; `deny` sempre vence. [D-09](03-rules-and-audit/decisions.md#d-09--a-regra-nossa-é-a-única-autoridade): **não** se devolve `updatedPermissions` ao SDK. Telas de regra são a F1 |
| 2026-09-24 | **Plano 02 concluído — F3 e F4** | o celular decide: card de permissão, dois passos, biometria, deep link que revalida por `GET /sessions/:id/permissions/:reqId`, extensão de prazo, logout completo e revogação que a tela explica. `pnpm verify:full` 0 (11 portões) e `pnpm test:e2e:mobile` 0 (6/6, API 35). S-54 e S-67 provados com push de verdade, numa variante opt-in (`pnpm test:e2e:mobile:push`, D-26) |
| 2026-09-23 | **Plano 02, F1 concluída** | o transporte de push da plataforma existe em `android/`: canal, serviço, notificação com `tag` e permissão do SO. O plugin de credencial só entra quando o arquivo existe, então o build sem ele segue verde. A lógica sem Android ganhou teste de JVM no portão de unit |
| 2026-09-20 | **Plano 02, F2 concluída; F1 quase** | o celular acompanha uma sessão viva: comandos completos, as três regras do stream, lista de pastas e tela de sessão com os quatro estados. A F1 fechou B-31 e B-32 — o token rotacionado se reenvia sozinho, e o app **diz** quando a notificação não vai chegar. Falta de B-13 só o transporte da plataforma, que por [D-21](02-mobile-approval/decisions.md#d-21--o-fornecedor-não-atravessa-a-fronteira-do-dart) mora fora do Dart. `pnpm verify:full` saiu 0 |
| 2026-09-19 | **Plano 02, F0 concluída; F1 pela metade** | um aparelho prova de onde vem: registro com `(user_id, install_id)`, aprovação a partir do navegador, revogação que fecha o socket já aberto, e a trilha `audit_events` recusando UPDATE por trigger. Do push, só o backend — **B-13, B-31 e B-32 e a F2 inteira ficaram de fora**, com motivo no [diário do plano](02-mobile-approval/progress.md#escopo-reduzido-ou-adiado). `pnpm verify:full` saiu 0 |
| 2026-09-19 | **D-17: o produto usa a semântica HTTP, não uma própria** | `403` é falha de autorização e `404` é registro inexistente. Reverteu a regra de "404 para não confirmar existência" em workspace, sessão, `attach` e ping de diagnóstico, e fechou o S-38 |
| 2026-09-19 | **Plano 01 concluído** | os onze portões verdes, `pnpm test:e2e:live` saiu 0 contra o Claude real (respondeu "pong", US$ 0,274) e `pnpm test:e2e:mobile` saiu 0 com o contrato novo. Quatro cenários ficaram de fora, todos registrados com dono |
| 2026-09-19 | **Plano 01, F5 concluída** | a sessão tem tela: `/sessions/:id` reproduz a conversa a partir do link, o comando de cada tool aparece inteiro, e a fila de permissão conta o tempo, recusa o segundo clique e some sozinha quando outro dispositivo responde. `pnpm verify` saiu 0 |
| 2026-09-19 | **Plano 01, F4 concluída** | o produto pede permissão: `canUseTool` bloqueia o loop, o prazo nega em silêncio, a decisão é auditada e o pedido pendente sobrevive a uma reconexão sem `reinitialize()`. `pnpm verify` saiu 0 |
| 2026-09-19 | **Plano 01, F1 a F3 concluídas** | o produto fala com o Claude: workspace com allowlist em arquivo, sessão viva sobre o Agent SDK, e trilha de auditoria append-only garantida por trigger. `pnpm verify:full` saiu 0 |
| 2026-09-14 | **Plano 00 concluído** | `pnpm verify:full` e `pnpm test:e2e:mobile` saíram 0; onze portões verdes |
| 2026-09-15 | Planos 01…05 e 19 criados | o roteiro do produto, do Agent SDK à distribuição |
| 2026-09-15 | `decisions.md` entrou no formato | decisão em aberto e gap passaram a ser rastreados por plano, com contador |
| 2026-09-15 | **Plano 02 sem decisão em aberto** | 16 decisões fechadas, incluindo o provedor de push (FCM direto) e o escopo em Android; só D-17 segue travada pelo plano 19 |

---

## Como atualizar

1. **Nunca edite um contador à mão.** Marque a task com ✅ no arquivo da fase e rode
   `pnpm plan progress` — ele atualiza o `progress.md` do plano **e** este arquivo.
2. Plano novo: `pnpm plan new <nome>` já o adiciona ao [índice](README.md) e a este arquivo.
3. Marco (plano concluído, escopo movido, decisão destravada): uma linha no histórico acima.
4. Decisão em aberto que passou a bloquear — ou deixou de bloquear — entra e sai da tabela de
   bloqueios **na mesma hora**; é ela que diz onde o trabalho pode começar.

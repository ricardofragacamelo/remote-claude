# Plano 37 — Decisões em aberto e gaps

Toda decisão que este plano ainda não tomou, e todo gap que impede tomá-la. Existe para
**facilitar a decisão** — e para que nenhuma seja tomada por omissão, que é como um plano acaba
construído sobre uma resposta que ninguém deu.

Plano: [README.md](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Estado:** 🔲 aberta · 🔄 em análise · ✅ decidida · ⛔ travada por terceiro

Decisão em aberto **não** impede planejar; impede **começar a fase** que depende dela.

Os IDs são deste plano. Quando a decisão vem da [proposta de workflow](../../discovery/02-workflow-de-sessoes.md)
(§22), o Resultado cita "proposta D-xx". As que têm recomendação clara na proposta foram decididas
no planejamento (2026-12-06); as que a proposta não resolveu ficam abertas, com a recomendação
deste plano, e bloqueiam só a fase que dependem delas.

---

## F0 — Normas e contrato

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-01 | Plano próprio, e em que posição | — | o plano | 2026-12-06, no planejamento: segue o fatiamento da proposta (§21, plano **F**): email, webhook e agendamento num plano só, depois do motor ([32](../32-workflow-engine/README.md)) e da exportação de execuções ([33](../33-workflow-run-exchange/README.md)), de que o `email.send` com conteúdo depende. Número **37**, no fim da lista, sem renumerar | ✅ |
| D-02 | O canal de email: SMTP genérico ou API de um provedor | — | B-01, B-05 | 2026-12-06, no planejamento: segue a recomendação da proposta (D-06) — **SMTP genérico** (host, porta, segurança, credencial em arquivo), nenhum nome de provedor no código, falta de configuração não derruba o boot. Registrado numa ADR nova (B-01), porque é um canal de saída novo da instalação | ✅ |
| D-03 | Conteúdo de conversa e do projeto em email e webhook | — | B-06, B-10 | 2026-12-06, no planejamento: segue a proposta (D-03) — **só com `includeContent: true`**, e o email só para o próprio usuário. A validação recusa interpolar campo de conteúdo (`text`, `lastMessage`, `summary`, `details`, a nota de passagem) sem a opção. O mesmo vale para o `body` do webhook | ✅ |
| D-04 | O webhook entra? | — | F2 | 2026-12-06, no planejamento: segue a proposta (D-13) — **sim, neste plano**, só para URLs da allowlist da instalação | ✅ |
| D-05 | Horário agendado com o backend desligado | — | B-13 | 2026-12-06, no planejamento: segue a proposta (D-11) — **pular e registrar** o horário perdido. Sem catch-up: quem precisa rodar depois dispara à mão | ✅ |
| D-17 | O id da remediação "ignorar" do `deliveryFailed` (a proposta, §11.3, diz só "`retry` · ignorar") | — | B-02, B-06, B-10 | 2026-12-06, no planejamento: **`ignoreAndContinue`** — marca o passo como `skipped` com o motivo e segue pelo `next` dele, como o `skipItem` faz com um lote. Entra no catálogo de remediações do [plano 32](../32-workflow-engine/README.md) por emenda do schema, não por um catálogo paralelo | ✅ |

## F1 — Email

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-06 | Biblioteca SMTP: `nodemailer` · uma implementação própria · outra | conferir licença (MIT), dependências transitivas, tamanho no pacote da distribuição ([plano 19](../19-distribution/README.md)) e o suporte a `STARTTLS` obrigatório | B-05 | **Recomendação: `nodemailer`.** Escrever um cliente SMTP é reescrever TLS, autenticação e as respostas `4xx`/`5xx` que a biblioteca já trata há anos; o adapter fica fino e trocável | 🔲 |
| D-07 | Quem é "destinatário verificado" | a proposta diz "emails verificados do próprio usuário", sem dizer de onde vem a verificação | B-04, B-06 | **Recomendação: o endereço do token mais recente do usuário** (`email` com `email_verified: true`, que o backend já exige — [08-authentication](../../architecture/shared/08-authentication.md)). No workflow, `to: me` (o padrão) ou esse endereço escrito por extenso. Um endereço que o provedor deixou de afirmar deixa de valer. Endereços extras verificados por código ficam fora: um fluxo de verificação próprio é um produto à parte | 🔲 |
| D-08 | Formato do corpo: texto puro · HTML gerado do Markdown | — | B-06 | **Recomendação: texto puro**, com o Markdown da execução (do [plano 33](../33-workflow-run-exchange/README.md)) **anexado** como `.md` quando `includeContent: true`. HTML gerado de texto que veio de uma sessão é superfície de injeção num cliente de email; o Markdown já se lê como texto | 🔲 |
| D-16 | O envio que ficou incerto (o backend caiu entre entregar ao SMTP e gravar o resultado) | — | B-06 | **Recomendação: não reenviar sozinho.** A entrega é gravada `sending` antes da chamada; na volta, uma entrega em `sending` vira `deliveryFailed` com `details: "resultado desconhecido"` e a remediação `retry` à vista. Email duplicado é pior que um "não sei se foi" dito com todas as letras. O webhook segue a mesma regra, com o `Idempotency-Key` ajudando quem recebe | 🔲 |
| D-21 | Idioma do texto gerado pelo backend no email (assunto padrão, rodapé, o Markdown anexado) numa execução **sem cliente** — agendada, ou disparada por outro workflow | depende do [plano 33](../33-workflow-run-exchange/README.md) (D-39 da proposta: o catálogo `i18next` do backend para texto gerado) e de o [plano 32](../32-workflow-engine/README.md) gravar o idioma do disparo e o da ativação | B-06 | **Recomendação:** o idioma gravado no disparo; sem disparo humano, o gravado na ativação da versão; sem nenhum, `en`. O texto que o usuário escreveu no `subject` e no `body` não é traduzido | 🔲 |

## F2 — Webhook

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-09 | Onde vive a allowlist de webhooks, e onde ficam os segredos dos cabeçalhos | — | B-08 | **Recomendação: uma seção `webhooks:` no arquivo de allowlist** (o mesmo de `roots`, `terminal` e `marketplaces`), com cada entrada dizendo a origem, o prefixo de caminho, o rótulo e os cabeçalhos fixos — o valor de um cabeçalho secreto vem de um **arquivo** (`{ file: ./.secrets/… }`), como a credencial do push. Mudar exige acesso à máquina; a UI só lista. Na UI, uma lista editável seria um caminho para SSRF a um clique | 🔲 |
| D-10 | Endereço privado, loopback e link-local como destino | — | B-09 | **Recomendação: recusar sempre**, salvo a entrada da allowlist declarar `private: true` — o caso de um CI na rede de casa. A recusa olha o IP **resolvido**, não o nome | 🔲 |
| D-11 | Redirecionamento HTTP | — | B-09 | **Recomendação: não seguir.** Um `3xx` é tratado como resposta (`ok: false`), e o passo diz o `Location` que recebeu. Seguir, mesmo dentro da allowlist, é o caminho clássico de contornar a checagem de endereço | 🔲 |
| D-12 | O que o passo devolve: só `status` e `ok` · também o corpo da resposta, truncado | — | B-10 | **Recomendação: só `status` e `ok`.** O corpo é texto de um sistema de fora, e o próximo passo poderia levá-lo ao prompt de uma sessão — injeção de prompt por um terceiro ([proposta §15.2](../../discovery/02-workflow-de-sessoes.md)). Volta quando houver um caso concreto, com o rótulo de dado | 🔲 |

## F3 — Agendamento

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-13 | A sintaxe do horário: cron de 5 campos + fuso IANA · também 6 campos (segundos) · também `every: 1h` | — | B-11 | **Recomendação: cron de 5 campos e `timezone` IANA obrigatório.** Segundos não têm caso de uso numa rotina de trabalho e só tornam mais fácil estourar o `maxRunsPerHour`; um atalho `every` é açúcar que o editor visual ([plano 36](../36-workflow-visual-editor/README.md)) pode oferecer escrevendo o cron | 🔲 |
| D-14 | Biblioteca de cron: `croner` · `cron-parser` · própria | conferir licença, ausência de dependências, suporte a fuso IANA e o comportamento documentado nas duas trocas de horário de verão | B-11 | **Recomendação: `croner`** (MIT, sem dependências, fuso nativo). Usada só para **calcular** o próximo horário — quem dispara é o job, sobre o horário gravado | 🔲 |
| D-15 | Frequência mínima | — | B-11 | **Recomendação: nenhum piso próprio**; a validação recusa o cron cuja maior frequência numa hora passe o `maxRunsPerHour` do workflow (padrão 10, teto da instalação 60 — proposta §6.9). Um limite só, já conhecido, em vez de dois | 🔲 |

## F4 — Clientes

Nenhuma decisão em aberto: o que aparece em cada tela segue o escopo do plano e as decisões das
fases de backend ([D-07](#f1--email) para o endereço mostrado, [D-09](#f2--webhook) para a lista
somente leitura); os textos entram com o código que os usa.

## F5 — E2E

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-18 | Como o e2e faz um horário chegar sem esperar o relógio | — | B-18, B-19 | **Recomendação: o helper do stack grava `next_fire_at` no passado direto no banco do e2e**, e o job, com o intervalo curto do stack de teste, o encontra. Nenhum ramo de teste no código de produto, nenhum relógio falso no processo; esperar o minuto real deixaria a suíte lenta e instável | 🔲 |

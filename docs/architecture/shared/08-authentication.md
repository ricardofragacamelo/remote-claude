# Autenticação — OpenID Connect

**OIDC, agnóstico de provedor. O alvo é um Keycloak próprio, administrado por quem opera a instalação
— configuração, não dependência** ([emenda da ADR-010](00-decisions.md#adr-010--openid-connect-agnóstico-de-provedor-auth0-como-alvo-inicial), 2026-09-26; o Auth0 era o alvo inicial).

Atravessa as três pontas: web e mobile fazem o login, o backend valida o token. Por isso
está aqui, e não em uma pasta de ponta.

Voltar para o [índice transversal](README.md).

---

## As duas regras

1. **Nenhum código conhece "Auth0".** O que o código conhece é OIDC: `issuer`, `authorization_endpoint`,
   `jwks_uri`, `client_id`. Trocar de provedor é trocar configuração.
2. **O backend nunca vê senha, e nunca emite token de identidade.** Ele apenas **valida** o
   que o provedor emitiu. Não existe tabela de senha neste sistema.

O único ponto do código onde o nome do provedor pode aparecer é um comentário explicando uma
peculiaridade dele — e mesmo isso é sinal de alerta.

---

## Por que OIDC aqui

Este backend dá acesso a **execução de comando arbitrário na máquina do usuário**. Autenticar
bem não é requisito de conformidade, é o que impede alguém de ter shell na sua máquina.

Delegar para um provedor OIDC entrega, sem escrevermos nada: MFA, rotação de credencial,
detecção de credencial vazada, revogação central, e trilha de login. Reimplementar isso seria
errado — e implementar mal, perigoso.

Ver [ADR-010](00-decisions.md#adr-010--openid-connect-agnóstico-de-provedor-auth0-como-alvo-inicial).

---

## Fluxo por cliente

| Cliente | Fluxo | Por quê |
|---|---|---|
| Web | **Authorization Code + PKCE** | SPA é cliente público — não guarda segredo |
| Mobile | **Authorization Code + PKCE** em aba externa do sistema | WebView é anti-padrão: não compartilha sessão do SO e permite ao app ler a credencial |
| Backend | nenhum — **valida** o token recebido | é Resource Server, não cliente |

**Implicit flow é proibido.** Foi depreciado e expõe token na URL.

### Web

```
1. usuário clica em entrar
2. gera code_verifier + code_challenge (S256) e state
3. redireciona para o authorization_endpoint (descoberto, não hardcoded)
4. provedor autentica e volta para /callback com code
5. troca code por tokens no token_endpoint
6. guarda: access token em memória; refresh token em cookie httpOnly+Secure+SameSite
```

**Token nunca em `localStorage`.** `localStorage` é legível por qualquer script — um XSS
vira roubo de sessão permanente. Access token vive em memória (morre com a aba) e é
renovado por refresh token em cookie que o JS não alcança.

### Mobile

- Aba externa do sistema (`ASWebAuthenticationSession` no iOS, Custom Tabs no Android).
  **Nunca WebView embutida.**
- Retorno por deep link com esquema registrado do app.
- `code_verifier` e refresh token em armazenamento seguro do SO (Keychain / Keystore),
  **nunca** em `SharedPreferences` ou arquivo.
- Ver [mobile/07-auth.md](../mobile/07-auth.md).

---

## Validação no backend

Toda requisição HTTP, todo handshake WS e todo `connection.reauthenticate` validam o access token,
**na ordem**:

0. O `iss` do token, ainda não verificado, **escolhe** um issuer da lista configurada
   ([ADR-021](00-decisions.md#adr-021--o-backend-aceita-uma-lista-explícita-de-issuers-do-mesmo-realm)).
   Fora da lista → recusado aqui, sem nenhuma leitura de rede. Ele só escolhe: nunca acrescenta um
   issuer, e os passos abaixo valem contra o escolhido.
1. Assinatura, contra a JWKS **daquele** issuer — chaves buscadas do `jwks_uri` e **cacheadas com
   rotação** (o provedor gira chave sem avisar; recarregue ao ver `kid` desconhecido). A recarga
   tem um intervalo mínimo de 60 s — senão uma rajada de tokens com `kid` inventado vira uma
   rajada de requisições ao provedor — e é **compartilhada**: quem chega enquanto ela está em voo
   espera por ela, em vez de ser recusado pelo intervalo que ela acabou de abrir
   ([plano 05 · S-71](../../plans/05-hardening-operations/scenarios.md)). Cada issuer tem o seu
   cache.
2. `iss` bate, byte a byte, com o issuer que o discovery daquele issuer declara.
3. `aud` contém o identificador desta API.
4. `exp` e `nbf`, com tolerância de relógio de no máximo 60 s.
5. Algoritmo está na allowlist (`RS256` / `ES256`). **Nunca aceite `alg` do token**, e
   **nunca** `none` — aceitar o que o token declara é a vulnerabilidade clássica de JWT.
6. Claims exigidas estão presentes: `sub`, `email` e `email_verified: true`. Nenhuma role ou
   grupo do provedor é lida — a autorização é local ([D-06 do plano 05](../../plans/05-hardening-operations/decisions.md)).

Falha em qualquer passo → `401 UNAUTHENTICATED`. Não diga **qual** passo falhou na resposta;
diga no log.

O backend **não** faz introspecção remota a cada request — valida a assinatura localmente.
Introspecção síncrona colocaria o provedor no caminho crítico de cada chamada.

### Uma lista de issuers, um realm

O mesmo realm é alcançado por mais de uma origem — a porta do provedor e o servidor que encaminha
`/realms` até ele —, e o provedor, sem hostname fixo, escreve no `iss` a origem pela qual foi chamado.
Cada origem é, portanto, um issuer, e o backend aceita uma **lista explícita** deles
([ADR-021](00-decisions.md#adr-021--o-backend-aceita-uma-lista-explícita-de-issuers-do-mesmo-realm),
medido no spike da [B-25 do plano 10](../../plans/10-mobile-chat-layout/F5-connection-address.md)):

- cada issuer tem **o seu discovery e o seu cache de JWKS**; a leitura em voo é compartilhada **por
  issuer**, e a revalidação que falha mantém o último documento bom **daquele** issuer, sem tocar
  no outro;
- a `aud` é a mesma para todos — é a mesma API;
- o primeiro da lista é o do web: é pelo token endpoint dele que o backend troca o código e renova
  em nome do navegador. Um refresh token só renova na origem que o emitiu (o provedor recusa os
  outros), por isso trocar de origem é um login novo;
- lista com um issuer só é o comportamento de antes.

### Discovery

A configuração é descoberta em `${issuer}/.well-known/openid-configuration`, não escrita à
mão — para cada issuer da lista. Endpoints são cacheados e revalidados periodicamente (a cada hora). Isso é o que torna a troca
de provedor uma mudança de variável de ambiente.

- **Revalidação que falha mantém o último documento bom.** Endpoint de provedor não muda de uma
  hora para outra; provedor fora do ar por um minuto é comum. Recusar toda requisição daquele minuto
  porque não deu para **reler** um documento que já temos transformaria um soluço do provedor numa
  queda daqui. A primeira leitura não tem o que manter, e falha.
- A leitura em voo é **compartilhada**, como a da JWKS: a rajada de requisições do boot lê o
  documento uma vez.

---

## Identidade e o modelo local

O provedor é dono da **autenticação**; nós somos donos da **autorização** e do
**perfil local**.

```
sub (claim do provedor)  ─────►  User.externalId   (chave estável, imutável)
                                 User.id           (nosso UUID)
```

- **`sub` é a chave**, nunca o e-mail. E-mail muda, e em alguns provedores pode ser reusado.
- No primeiro login, o usuário é provisionado localmente (just-in-time) a partir das claims.
- `email_verified: false` **não** entra. E-mail não verificado é vetor de tomada de conta.
- **O e-mail verificado é guardado para um uso só** ([plano 37](../../plans/37-workflow-mail-webhook-schedule/README.md),
  [D-07](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f1--email),
  [ADR-031](00-decisions.md#adr-031--email-por-smtp-genérico-só-para-o-próprio-usuário)): ser o
  destinatário do email do próprio usuário. O verificador passa o endereço adiante no resultado da
  verificação — não no `Principal` —, e o `mail` grava o do token **mais recente**, só quando muda. O
  endereço nunca identifica ninguém (a chave continua o `sub`) e nunca autoriza nada. Quando o provedor
  deixa de afirmá-lo — outro endereço, ou nenhum verificado —, o antigo deixa de valer: o próximo
  token com outro endereço o substitui, e o que já não entra não manda nada.
- Autorização (quem pode abrir qual workspace, quem pode aprovar permissão) é **nossa**, na
  tabela local. Não dependa de role vinda do provedor — isso acopla o modelo de acesso ao
  fornecedor.

**O sistema é multiusuário desde a primeira migration**, mesmo instalado numa máquina pessoal.
`userId` é `NOT NULL` em workspace, audit e permission, e **toda** query é escopada. Não é
antecipação de um requisito futuro: trilha de auditoria é append-only, e retrofitar escopo nela
seria migração de dados numa tabela que o desenho proíbe reescrever. Daí decorrem três regras que
aparecem em cada módulo:

- a **raiz de workspace** declara quem a usa, e raiz de outro responde 404;
- a **regra de permissão** é sempre de **um** usuário, nunca da máquina — `always` significa "em
  qualquer projeto **deste** usuário";
- a **trilha** é lida só pelo dono, e a de outro responde 404.

### O operador

Um papel, e um só: **quem opera a instalação** ([plano 18 · D-02](../../plans/18-logs-and-diagnostics/decisions.md#d-02--quem-vê-log-de-backend-o-papel-de-operador)).
Uma linha do log do backend em `debug` carrega o prompt truncado e o input de tool de **qualquer**
usuário; até o plano 18 ela só era lida por quem tinha shell na máquina, e esse é, de fato, quem opera.
O operador:

- **lê o log do backend** pelo produto — página, facetas, rastreio por `traceId`, exportação e o
  seguir ao vivo (`diag.logs.follow`) —, com as linhas de **todos** os usuários, já redigidas;
- **muda o nível do backend** em execução, e o volta ([03-logging](03-logging.md#leitura-pelo-produto));
- vê os **detalhes de máquina** da saúde — raiz da allowlist que não é dele, pid e memória do
  processo, sessões e contagens de outras pessoas, detalhes do provedor de identidade
  ([18 · D-09](../../plans/18-logs-and-diagnostics/decisions.md#d-09--quem-vê-o-quê-na-saúde));
- dispara a **sonda ativa de um motor** — hoje, a da extensão do Claude, que consome o plano do dono
  da máquina.

**De onde vem:** de configuração local, nunca do provedor. `RC_OPERATOR_SUBS` é uma lista de `sub`
separada por vírgula, validada pelo schema do ambiente e lida **no boot**; malformada (entrada vazia
entre vírgulas, espaço dentro de um `sub`), o processo não sobe — nunca vira "todos". **Vazia é o
padrão** e falha fechado: ninguém é operador, e a tela diz como declarar um. O stack de
desenvolvimento declara o usuário `dev` do realm de teste — e não o `approver` —, para que o e2e
exercite os dois lados. É o mesmo modelo da allowlist: configuração, não código, e ninguém vira
operador por uma requisição. Mudar a lista vale no reinício; não há recarga em execução nem tela para
conceder — isso fica para quando houver mais de um operador por instalação.

**Nunca claim do provedor.** `roles`, `groups`, `permissions` ou qualquer outra claim do token são
ignorados na decisão — a regra acima ("não dependa de role vinda do provedor") vale aqui sem exceção.

**Como o cliente sabe:** `GET /diagnostics/capabilities` diz `operator` e `operatorsConfigured` a
qualquer autenticado — é a única rota de logs aberta a quem não é operador, e é por ela que a tela
sabe o que explicar sem pedir linha nenhuma. O app esconde a entrada de Logs de quem não é; o web a
mostra com a explicação.

**O que recebe quem não é:** `403` `FORBIDDEN` com `diagnostics.error.operatorRequired`, em toda rota
de leitura de log, no nível e na sonda — e, no WebSocket, o frame `error` com o mesmo código para o
`diag.logs.follow`. Nunca uma lista vazia, que diria "não há linhas" quando o que há é "não são suas".

---

## Device e o canal mobile

Autenticar o usuário não basta para aprovar execução de comando. Um **device** precisa de
registro explícito antes do primeiro uso:

```
login OIDC bem-sucedido
   → app registra o device (installId, nome, plataforma, push token, locale)
   → device entra como "pendente"
   → aprovação a partir de uma sessão já confiável (web)
   → só então pode responder permission requests
```

Motivo: o token OIDC prova *quem* é. O registro de device prova *de onde*. Como a decisão
autorizada executa comando na máquina, as duas coisas são necessárias.

**O pendente assiste, não decide e não lê a pasta.** Assistir a uma sessão é permitido a um
aparelho ainda pendente; responder a um pedido de permissão, não; e **ler os arquivos da pasta**
também não ([plano 25 · D-12](../../plans/25-mobile-file-browser/decisions.md#f1--normas-e-a-sessão-encoberta)):
ler a pasta é mais que assistir, e o celular pode ser perdido. Todo `/files/*` cujo token **não** foi
emitido para o cliente web exige o `x-install-id` de um aparelho **aprovado** daquele usuário —
sem cabeçalho, desconhecido, de outro usuário ou pendente, `403 DEVICE_NOT_REGISTERED`; revogado,
`403 DEVICE_REVOKED`. A aprovação é lida a cada pedido: aprovar no navegador vale no pedido seguinte.

**Como o backend reconhece o cliente:** pelo `azp` do access token, comparado ao
`OIDC_CLIENT_ID_WEB` da configuração — nunca por um cabeçalho, que o cliente escolhe mandar ou não.
Só o token do cliente web dispensa o aparelho; o do app, o de um cliente desconhecido e o que não traz
`azp` exigem ([25 · D-24](../../plans/25-mobile-file-browser/decisions.md#f1--normas-e-a-sessão-encoberta)).
Abrir para o `azp` ausente faria dele um jeito de contornar a regra.

**A identidade do aparelho é o `installId`**, gerado pelo app na primeira execução e guardado no
armazenamento seguro — não um identificador do SO. O identificador do SO é estável demais numa
direção: persiste depois de desinstalar, o que é questão de privacidade. O `installId` some com o
app, e a reinstalação aparece como aparelho novo, com o antigo visível na lista para ser
revogado.

**A unicidade é o par `(userId, installId)`**, não o `installId` sozinho. Com multiusuário, o
registro do usuário B no mesmo celular sobrescreveria a linha já aprovada do usuário A —
aprovação herdada em silêncio, que é o oposto do que o registro existe para garantir.

**Aprovar device é só pelo web.** Se um aparelho aprovado pudesse aprovar outro, um celular
comprometido aprovaria o próximo. O preço está dito: o primeiro aparelho depende de um navegador.
Reabrir isso é **ADR**, não decisão de plano.

**O pendente expira em 7 dias** e sai da lista; registrar de novo é abrir o app. Lista longa de
pendentes é como se aprova por cansaço o aparelho errado, meses depois. Não há teto de aparelhos
por usuário — o número não é o problema, a idade é.

**Aprovar exige login recente — e só aprovar** ([17 · D-12](../../plans/17-devices/decisions.md#d-12--reautenticar-para-aprovar)).
Aprovar é autorizar de antemão quem segura aquele telefone a decidir comando na máquina; um
navegador esquecido aberto aprovaria qualquer pendente. Por isso `POST /devices/:id/approval` usa a
mesma [reautenticação recente](#reautenticação-recente-step-up) do terminal: `auth_time` fora da
janela, ou ausente, responde `401 STEP_UP_REQUIRED` com `params.maxAgeSeconds`, e o aparelho continua
pendente, sem nada na trilha. A janela é própria, `RC_DEVICE_APPROVAL_STEP_UP_WINDOW_MS`. A checagem
é a **última** antes da escrita: chamador que é aparelho (`403`), aparelho inexistente (`404`),
revogado (`403 DEVICE_REVOKED`) e já aprovado (no-op) respondem antes, e ninguém é mandado ao provedor
para descobrir que não havia o que aprovar. **Revogar, recusar, o lote,
renomear e o push de teste não exigem**: tirar poder não pode ficar mais difícil do que dá-lo, e um
aparelho perdido tem de ser revogado na hora, com o token que se tem.

**O que o aparelho mostra de si, e de quem é cada coisa** ([plano 17](../../plans/17-devices/README.md)):

- **Nome informado × rótulo do dono** ([17 · D-03](../../plans/17-devices/decisions.md#d-03--quem-renomeia)).
  O `name` é o que o app declara, e cada abertura do app o reescreve. O **rótulo** é do dono, separado
  dele: só o navegador o muda (aparelho pedindo → `403 FORBIDDEN`, pela mesma razão que só o navegador
  aprova — a lista onde se reconhece um aparelho não pode ser editável por ele). O nome de exibição é
  o rótulo quando há, senão o nome informado; limpar o rótulo volta ao informado, que continua visível
  no detalhe. Renomear é auditado (`device.renamed`, com o anterior e o novo).
- **Modelo, versão do SO e permissão de notificação** vêm do app, em campos **opcionais** do registro:
  o app publicado antes deles continua registrando.
- **O código de verificação** ([17 · D-04](../../plans/17-devices/decisions.md#d-04--código-de-verificação))
  — 6 caracteres de um alfabeto sem ambíguos (sem `0/O`, `1/I/L`), em dois grupos de 3 — é derivado
  do `installId` pelo backend, devolvido no `201` do registro e mostrado no app pendente e no segundo
  passo da aprovação. Serve para **reconhecer** ("este pendente é o celular na minha mão?"). **Não é
  segredo, não autentica e não prova posse**: quem tem a conta vê o mesmo código nos dois lados. Não é
  guardado — é recalculado —, e não é prefixo, sufixo nem trecho do `installId`. Pareamento com prova
  de posse é alternativa registrada, para uma ADR.
- **Último acesso** ([17 · D-02](../../plans/17-devices/decisions.md#d-02--último-acesso)) é o
  registro do app **e** o handshake WS de um aparelho, com janela de 5 minutos por aparelho (uma
  escrita por janela, nunca para trás). "Conectado agora" vem do registro de connections em memória
  e não é persistido. **Guarda-se só o instante**: nem IP, nem user agent, nem localização.

**Recusar um pendente é revogá-lo.** A linha revogada é o que impede o mesmo `installId` de voltar
como pendente ao reabrir o app (o registro de um revogado nunca muda o estado); reinstalar o app gera
outro `installId`, que volta como aparelho novo. Por isso revogados **ficam** na lista, escondidos pelo
filtro padrão — nunca apagados ([17 · D-10](../../plans/17-devices/decisions.md#d-10--revogados-na-lista)).

**Revogar em lote é revogar um por um** ([17 · D-07](../../plans/17-devices/decisions.md#d-07--revogar-em-lote)):
cada aparelho tem a sua revogação completa — linha, sockets, trilha —, com resultado por item e teto
de 50 por pedido. Não é atômico, de propósito: revogar é terminal, e um lote que revogou três e falhou
no quarto **deixa** os três revogados.

**Aparelho inativo é sinalizado, não revogado** ([17 · D-09](../../plans/17-devices/decisions.md#d-09--aparelho-inativo)):
aprovado sem acesso há mais de 30 dias aparece como inativo (`RC_DEVICE_INACTIVE_AFTER_DAYS` muda o
limiar). A revogação automática existe como
configuração **desligada por padrão** (`RC_DEVICE_INACTIVE_REVOKE_DAYS`); ligada, revoga pelo mesmo
caminho da revogação manual (socket fechado, trilha com `details: { by: 'job', reason: 'inactive' }`),
na mesma varredura de hora em hora que tira os pendentes vencidos, e valor abaixo de 7 dias impede o
boot. Revogar sozinho o celular reserva é exatamente o que falharia nas férias.

**Revogar um device faz a credencial dele parar de valer aqui, na hora** — as connections abertas
fecham com `4401`, um novo handshake daquele `installId` é recusado, e toda ação que decide
responde `DEVICE_REVOKED`. É registrado em `audit`. **Revogado é terminal no banco, não só na
entidade**: toda transição de estado é um `UPDATE` condicional, e escrita que não é transição nunca
toca o estado — nenhuma corrida desfaz uma revogação ([backend/05](../backend/05-persistence.md#o-device-do-celular)).

O que a revogação **não** faz, e precisa estar dito: encerrar a sessão do usuário no provedor. O
backend é Resource Server e nunca vê o refresh token do app — quem renova é o próprio app, direto
contra o provedor —, então não há o que revogar lá sem guardar credencial, o que é proibido. O
access token daquele aparelho continua válido **para o provedor** até expirar; ele não abre nada
aqui, que é o que importa. Encerrar no provedor é o logout
([02 · D-18](../../plans/02-mobile-approval/decisions.md#d-18--o-que-a-revogação-consegue-prometer)).

---

## Token no WebSocket

O handshake manda o access token no comando `connection.authenticate` — **não** em query
string (query string vaza em log de proxy e histórico).

Ver [05-websocket-protocol.md](05-websocket-protocol.md#handshake).

Dois pontos que só existem por causa do WS:

1. **O token expira com o socket aberto.** A conexão **não** é derrubada na hora: o cliente
   renova e envia `connection.reauthenticate` com o token novo. Falhou em renovar até o fim
   do período de graça (60 s) → fecha com `4401`, e o log diz `TOKEN_EXPIRED`.
   **Renovar é renovar a credencial do mesmo usuário**: um token de outro `sub` fecha com `4401`
   — trocar de identidade num socket que já tem as sessões anexadas e as permissões pendentes do
   primeiro não tem versão honesta. E `connection.reauthenticate` antes do handshake é recusado
   como qualquer comando: seria um handshake sem nenhuma das checagens dele.
2. **Revogação precisa alcançar socket aberto.** Revogar device ou usuário fecha as
   connections dele na hora. Sem isso, um device revogado continuaria aprovando permissão
   até o token expirar.

---

## Renovação e expiração

| Token | Vida | Onde mora |
|---|---|---|
| Access | 15 min | memória (web) · Keychain/Keystore (mobile) |
| Refresh | dias, **com rotação** | cookie httpOnly (web) · armazenamento seguro do SO (mobile) |
| ID | só no login, para ler claims | não é enviado ao backend como credencial |

- **Rotação de refresh token obrigatória**, com detecção de reuso: refresh usado duas vezes
  significa credencial vazada → revoga a família inteira de tokens. Quem rotaciona e revoga é o
  provedor; no realm da instalação isso é `revokeRefreshToken: true` com `refreshTokenMaxReuse: 0`,
  e um teste lê o arquivo do realm para que uma exportação nova do console não desligue isso em
  silêncio.
- **Renovação concorrente é uma chamada ao provedor — também entre abas.** Cada cliente deduplica
  as próprias; mas toda aba do navegador manda o **mesmo** cookie, e só o backend vê todas elas. Por
  isso `POST /auth/refresh` com o mesmo refresh token em voo responde a mesma rotação a todos. Sem
  isso, o produto dispararia a detecção de reuso contra si mesmo. E a rotação continua respondendo o
  token que substituiu por **10 s** depois de terminar: é a janela de latência em que uma aba já
  saiu com o cookie antigo sem ter recebido o novo. Passados os 10 s, o token antigo é reuso de
  verdade, e vai ao provedor como tal. O preço está dito na [D-12 do plano 05](../../plans/05-hardening-operations/decisions.md):
  uma cópia roubada do token antigo, usada nesses 10 s, recebe a sessão já emitida.
- Refresh recusado apaga o cookie: token morto que o navegador continuasse mandando só seria
  recusado de novo a cada carga de página.
- ID token **não** autentica chamada de API. Ele descreve o login; o access token autoriza.
  Confundir os dois é erro comum e perigoso.
- Renovação é **proativa** (antes de expirar), não reativa depois de um `401` — senão toda
  expiração vira uma falha visível na tela.

---

## Reautenticação recente (step-up)

O terminal integrado ([plano 12](../../plans/12-integrated-terminal/README.md)) — e, desde o
[plano 17](../../plans/17-devices/decisions.md#d-12--reautenticar-para-aprovar), **aprovar um
aparelho** — precisa de uma prova que o access token sozinho não dá: que um humano **digitou uma
credencial há pouco** —
([ADR-017](00-decisions.md#adr-017--existe-um-terminal-fora-do-modelo-de-permissão-com-travas),
[12 · D-02](../../plans/12-integrated-terminal/decisions.md#d-02--como-provar-reautenticação-recente)).
Um access token renovado por refresh (acima) prova exatamente o contrário: que ninguém precisou
digitar nada.

- **A prova é o claim `auth_time`** do access token — quando o provedor o emite, "há quanto tempo"
  é `agora − auth_time`, com a mesma tolerância de relógio de 60 s que `exp`/`nbf` já usam. Sem o
  claim, a regra pura `isRecentlyAuthenticated` (domínio `auth`) responde `false` — **falha
  fechada**, nunca "sem claim, deixa passar".
- **Medido contra o realm deste repositório (2026-11-20): o claim não é automático.** O escopo
  `basic` embutido do Keycloak só põe `auth_time` no **ID token**; o access token precisa de um
  mapper próprio (`oidc-usersessionmodel-note-mapper`, lendo a nota de sessão `AUTH_TIME`),
  acrescentado em cada client de `infra/keycloak/realm-remote-claude.json`. **E o grant direto não
  o preenche** — só o fluxo de autorização (redirecionamento + formulário de login) passa pelo
  authenticator que grava `AUTH_TIME` na sessão; um teste que precise do claim precisa logar pelo
  navegador, nunca pelo atalho de senha direta que o client `remote-claude-e2e` só usa para o
  resto da suíte. O provedor do primeiro deploy real precisa do mesmo mapper — configuração dele,
  anotada para o [plano 05](../../plans/05-hardening-operations/README.md).
- **`max_age` força a reautenticação.** O pedido de abrir ou reanexar um terminal manda o usuário
  ao provedor com `max_age=<janela em segundos>` na URL de autorização; o Keycloak honra isso
  nativamente — com uma sessão de navegador mais velha que a janela, ele reapresenta o formulário
  de login em vez de reaproveitar a sessão silenciosamente (confirmado contra este realm: sem
  `max_age` o provedor responde com um `302` direto; com `max_age=0`, com `200` e o formulário).
- **A recusa é `STEP_UP_REQUIRED` (401)**, na semântica do RFC 9470 (Step-Up Authentication
  Challenge), com `params.maxAgeSeconds` — a janela que o cliente manda ao provedor. O cliente
  decide pelo `code`, nunca pelo status: não há interceptador de `401` dentro de um frame
  WebSocket, e renovar por refresh **não satisfaz** a exigência nem pode entrar em laço de
  renovação — o mesmo refresh devolve o mesmo `auth_time` de sempre.
- **Reanexar exige o mesmo tanto que abrir** — um terminal já vivo é o mesmo poder que abri-lo.
  Redirecionar para o provedor recarrega a SPA; um terminal aberto sobrevive se a volta couber na
  carência de desconexão do plano 12 (D-06), e a tela avisa disso antes do redirect.
- A janela é configuração que move a fronteira de segurança — `RC_TERMINAL_STEP_UP_WINDOW_MS`, com
  piso e teto no código (60 s a 15 min, a vida do access token); valor fora disso derruba o boot
  ([07-repository-layout](07-repository-layout.md#configuração-que-carrega-decisão-de-segurança-falha-fechada)).
- **Uma janela por porta, um mecanismo só.** Aprovar aparelho tem a sua, `RC_DEVICE_APPROVAL_STEP_UP_WINDOW_MS`
  (padrão 5 min, os mesmos 60 s a 15 min), independente da do terminal. A regra pura e o erro são do
  domínio `auth`, compartilhados; o `code` é o mesmo `STEP_UP_REQUIRED`, e a `messageKey` diz o que se
  ia fazer (`terminal.error.stepUpRequired`, `devices.error.stepUpRequired`). Só **aprovar** exige —
  revogar, recusar, renomear e testar o push aceitam um login antigo
  ([17 · D-12](../../plans/17-devices/decisions.md#d-12--reautenticar-para-aprovar)). O cliente que
  recebe a recusa leva a pessoa ao provedor com `max_age` e volta ao diálogo de aprovar **reaberto**:
  aprovar continua sendo o clique de uma pessoa, nunca um efeito da volta do login.

---

## Configuração

```bash
OIDC_ISSUER=https://<tenant>.auth0.com/    # trocar isto troca de provedor; é o issuer do web
OIDC_ADDITIONAL_ISSUERS=                   # outras origens do mesmo realm, separadas por vírgula
OIDC_AUDIENCE=https://api.remote-claude.local
OIDC_CLIENT_ID_WEB=…
OIDC_CLIENT_ID_MOBILE=…
OIDC_SCOPES="openid profile email offline_access"
RC_OPERATOR_SUBS=                          # quem opera a instalação: lista de `sub`; vazia = ninguém
```

Validado no boot com schema. Faltando ou inválido, **o processo não sobe** — backend no ar
sem autenticação configurada é pior que backend fora do ar.

Os issuers aceitos são `OIDC_ISSUER` seguido de `OIDC_ADDITIONAL_ISSUERS`
([ADR-021](00-decisions.md#adr-021--o-backend-aceita-uma-lista-explícita-de-issuers-do-mesmo-realm)).
`OIDC_ADDITIONAL_ISSUERS` é obrigatória como as outras, e vazia quer dizer "nenhum outro". Entrada que
não é URL `http(s)`, entrada vazia entre vírgulas, ou issuer repetido — com ou sem a barra final, o
`OIDC_ISSUER` incluído — não deixa o processo subir.

- **`pnpm dev`** acrescenta sozinho o realm visto pelo servidor do web,
  `http://localhost:<RC_WEB_PORT>/realms/<realm>` (o caminho do realm sai do `OIDC_ISSUER`), por onde
  o celular entra pelo `adb reverse`
  ([plano 10 · D-16](../../plans/10-mobile-chat-layout/decisions.md#f5--endereço-de-conexão)), e o
  mesmo realm pelo IP desta máquina na rede local, `http://<IP>:<RC_WEB_PORT>/realms/<realm>`, por onde
  entra o app que o `pnpm mobile:install` instala
  ([plano 10 · D-23](../../plans/10-mobile-chat-layout/decisions.md#f6--instalação-por-usb)).
- **O e2e** lista o direto e o do servidor do web da sua porta; a pilha de limites, o do seu próprio
  web.
- **Em produção**, a infraestrutura que publica o endereço externo
  ([19 · D-04](../../plans/19-distribution/decisions.md)) encaminha os mesmos caminhos e manda os
  `X-Forwarded-*`; a origem externa (`https://<host>/realms/<realm>`) entra na lista.

Nenhuma URL de endpoint em variável: vem do discovery.

---

## Erros

| `code` | HTTP | Quando |
|---|---|---|
| `UNAUTHENTICATED` | 401 | sem token, inválido, assinatura ruim, `aud`/`iss` errado, issuer fora da lista |
| `TOKEN_EXPIRED` | 401 | expirado — cliente deve renovar e repetir |
| `DEVICE_NOT_REGISTERED` | 403 | token válido, device não aprovado |
| `DEVICE_REVOKED` | 403 | device revogado |
| `INSUFFICIENT_SCOPE` | 403 | autenticado, sem o escopo necessário |
| `FORBIDDEN` | 403 | autenticado, e não é operador, pedindo o que é do operador — ler log do backend, mudar o nível, a sonda de um motor (`diagnostics.error.operatorRequired`, [O operador](#o-operador)) |
| `STEP_UP_REQUIRED` | 401 | login antigo demais para o que se pede — abrir ou reanexar um terminal, **aprovar um aparelho**; `params.maxAgeSeconds`, e renovar por refresh **não** resolve |

Distinguir `401` de `403` importa: `401` diz "renove e tente de novo"; `403` diz "não adianta
insistir". Cliente que trata os dois igual entra em laço de renovação.

Ver [04-errors-and-http.md](04-errors-and-http.md).

---

## Logging

Ver [03-logging.md](03-logging.md). Específico daqui:

- **Nunca** logue o token, nem truncado. Logue `sub`, `jti`, `kid` e `exp`.
- Toda falha de validação é `warn` com o motivo **exato** no log (mesmo que a resposta HTTP
  seja genérica).
- Login, logout, registro de device e revogação são `info` **e** entram em `audit` — e, desde o
  [plano 17](../../plans/17-devices/README.md), também aprovar, recusar, renomear o aparelho
  (`device.renamed`) e o push de teste (`device.pushTested`, com o desfecho e nunca o conteúdo). A
  aprovação recusada por login antigo vai para o log `debug` da borda, sem o token, e **não** para a
  trilha: nada foi decidido.
- Desde o [plano 18](../../plans/18-logs-and-diagnostics/README.md), o operador mudando o nível do
  backend (`diagnostics.logLevelChanged`) e exportando o log (`diagnostics.logsExported`) entram na
  trilha; a recusa a quem não é operador é `warn` no log, sem a linha que ele pediu.

---

## Testes

- Unit: validação de token com JWKS **local e fixa** — assinatura inválida, `aud` errado,
  `iss` errado, expirado, `alg: none`, `kid` desconhecido.
- Integração: provedor OIDC **fake** em container (ex.: um servidor OIDC de teste), não o
  Auth0 real. Teste que depende de tenant externo é flaky e acopla o CI a um fornecedor.
- E2E: login completo com PKCE contra o provedor fake.
- **Nunca** use credencial real de Auth0 em teste automatizado.

Cobertura de 90 % em todas as dimensões vale aqui como em todo o resto — e o caminho de
erro é justamente o que precisa estar coberto. Ver
[06-testing-strategy.md](06-testing-strategy.md#cobertura).

# Plano 30 — Matriz de cenários

Exigida pelo [Estágio 0 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-0--plano-e-matriz-de-cenários).
**Escrita antes do código**, enumerada pelas seis dimensões.

Plano: [README.md](README.md) · Progresso: [progress.md](progress.md)

**Dimensões:** `eq` equivalência · `fron` fronteira · `err` erro · `est` transição de estado ·
`conc` concorrência · `idem` idempotência

**Estado:** ⬜ não escrito · 🟡 escrito, falhando · ✅ passando · ⛔ bloqueado

**Níveis:** `widget` (`test/widget/`, Dart VM, com os fakes das portas — é o nível de integração do app:
a tela inteira, os providers e o roteador de verdade), `e2e` (`integration_test/`, no emulador, pela pilha
real do `run-e2e-local`).

---

## O menu e a barra — B-01

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-01 | numa tela que não volta (a raiz), o começo da barra é o ☰, e não há "voltar" | eq | widget | — | B-01 | ✅ |
| S-02 | numa tela empilhada, o começo da barra é "voltar" **e** ☰, nessa ordem; "voltar" sai da tela | eq | widget | — | B-01 | ✅ |
| S-03 | tocar o ☰ abre o menu à esquerda; tocar um item fecha o menu e faz o que o item diz | est | widget | — | B-01 | ✅ |
| S-04 | arrastar da borda esquerda não abre o menu — a borda é o "voltar" do Android | fron | widget | — | B-01 | ✅ |
| S-05 | sem `drawer`, a barra é a de antes: "voltar" sozinho, sem ☰ | eq | widget | — | B-01 | ✅ |
| S-06 | o ☰ aceso mostra o selo e diz no tooltip por quê; apagado, diz "Abrir o menu" | est | widget | — | B-01 | ✅ |
| S-07 | dois toques seguidos num item fazem a ação uma vez e não tiram a tela de baixo | idem | widget | — | B-01 | ✅ |

## As Pastas — B-02

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-08 | a barra das Pastas não tem ação; o menu tem ajuda, regras, servidor, logs e diagnóstico e sair | eq | widget | — | B-02 | ✅ |
| S-09 | cada item leva aonde o ícone levava: a folha da ajuda, as regras, o servidor, a saúde; sair encerra a sessão do aparelho | eq | widget | — | B-02 | ✅ |
| S-10 | com o nível do backend elevado, o ☰ acende e o item de diagnóstico mostra o selo | est | widget | — | B-02 | ✅ |

## A pasta — B-03

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-11 | a barra da pasta tem só os arquivos; o menu tem a ajuda da pasta, que abre a folha | eq | widget | — | B-03 | ✅ |
| S-12 | os arquivos continuam abrindo à direita, e o menu à esquerda — um não fecha o outro por engano | est | widget | — | B-03 | ✅ |

## A sessão e o rascunho — B-04, B-05

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-13 | com a pasta conhecida, a barra da sessão tem só os arquivos; o menu tem as sessões da pasta e, depois, encerrar, desfazer, copiar o id, histórico, regras e ajuda | eq | widget | — | B-04 | ✅ |
| S-14 | com a pasta ainda desconhecida, sem arquivos na barra; o menu tem só as ações da sessão, e o ☰ não acende | fron | widget | — | B-04 | ✅ |
| S-15 | uma pergunta em outra sessão da pasta acende o ☰ com "Outra sessão desta pasta está esperando você" | est | widget | — | B-04 | ✅ |
| S-16 | numa sessão encerrada, "Encerrar" segue no menu, desligado e dizendo por quê | err | widget | — | B-04 | ✅ |
| S-17 | o rascunho tem o ☰ com regras e ajuda, e nenhuma ação de sessão | eq | widget | — | B-05 | ✅ |
| S-18 | a pergunta que chega em outra sessão com o menu aberto aparece na linha dela sem fechar o menu | conc | widget | — | B-04 | ✅ |

## E2e — B-06, B-07

| ID | Cenário | Dim | Nível | Erro esperado | Tarefa | Estado |
|---|---|---|---|---|---|---|
| S-19 | no app real, as sessões da pasta e a nova sessão pelo menu da sessão, e o ☰ aceso pela pergunta da outra (`folders_test.dart`) | eq | e2e | — | B-06 | ✅ |
| S-20 | das Pastas, o menu leva à saúde e ao servidor (`diagnostics_test.dart`, `connection_test.dart`) | eq | e2e | — | B-06 | ✅ |
| S-21 | `pnpm verify:full` e `pnpm test:e2e:mobile` saem com código 0 | eq | e2e | — | B-07 | ⬜ |

---

## Dimensões sem cenário — justificativa

| Requisito | Dimensão ausente | Por quê |
|---|---|---|
| O menu e a barra | `err`, `conc` | o menu não fala com rede nem guarda estado: não há falha que ele mesmo trate, e as ações que ele dispara já têm os seus cenários de erro nos planos que as criaram |
| As Pastas, a pasta | `err`, `conc`, `idem` | mesma razão: cada item só navega ou abre uma folha; o toque duplo é o S-07, que vale para todo item |
| A sessão | `idem` | o S-07 vale para os itens do menu da sessão, que usam o mesmo `SideMenuItem` |
| E2e | `fron`, `err`, `est`, `conc`, `idem` | o e2e prova o caminho pelo app real; as fronteiras e transições são do nível de widget |

---

## Regras

- Cenário descoberto durante a implementação **entra aqui**, não vira teste órfão.
- Cenário coberto muda de estado **na mesma entrega** que o cobriu.
- Todo `err` cita o `code` do [catálogo](../../architecture/shared/04-errors-and-http.md) — o S-16 não
  tem `code`: é um estado da sessão, não uma resposta de erro.

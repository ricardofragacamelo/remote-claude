# Plano 43 — O desenho do workflow no app, em paridade com o editor

**Objetivo:** o desenho do workflow e da execução no app (só leitura, com os estados) mostra o que o
web passou a mostrar desde o plano 39:

- as cores de categoria e o nó redesenhado, com a descrição;
- o esboço de uma versão com erro;
- a direção e as notas do desenho;
- o zoom semântico e a busca de passo;
- a camada "onde mais falha";
- a linha do tempo da execução.

**Critério de conclusão — é um comando, não uma opinião:**

```bash
pnpm verify:full         # portões 1-11, sai com código 0
pnpm test:e2e:mobile     # o e2e do app — é ele que prova este plano
```

**Depende de:** [plano 42 — Dados, teste e execução](../42-workflow-data-test-run/README.md) (as
estatísticas por passo e a linha do tempo no web) e
[plano 40 — Edição no desenho](../40-workflow-canvas-editing/README.md) (a direção, as notas e a
descrição).

**Insumo:** a sugestão "Desenho no app" que o usuário escolheu em 2026-12-15
([39 · D-20](../39-workflow-editor-redesign/decisions.md#f0--normas-contrato-e-desenho)): "ver o
desenho do workflow e da execução no app (só leitura, com os estados)". O
[plano 36 · F5](../36-workflow-visual-editor/README.md) já entregou a base:
`mobile/lib/features/workflow_flow/`, com o canvas (`InteractiveViewer`), o pintor das ligações
calculadas pelo backend, o nó, a folha do nó, a legenda, o desenho da execução ao vivo pelo watch
das execuções e o seletor de lote. O que falta é o que os planos 39, 40 e 42 acrescentaram ao web
depois disso. Este plano é essa paridade, na regra da memória do projeto: o app mostra o que o web
mostra, com o mesmo conteúdo.

Arquivos irmãos: [matriz de cenários](scenarios.md) · [decisões](decisions.md) ·
[progresso](progress.md).

---

## Por quê

O app é por onde a pessoa acompanha uma execução longe do computador, e é ali que um desenho
legível mais importa: qual passo está rodando, qual falhou, quanto falta. Hoje o desenho do app é o
do plano 36:

- nós sem a cor de categoria;
- uma versão com erro de esquema fica sem desenho;
- as notas e a direção que a pessoa pôs no web não aparecem;
- nada diz onde o workflow costuma falhar ou quanto tempo cada passo levou.

O app continua só de leitura ([36 · D-01](../36-workflow-visual-editor/decisions.md)), e editar
segue no web. Toda informação nova vem do backend pelos mesmos contratos que o web usa: o app não
calcula layout, escopo nem estatística.

---

## Escopo

| Entra | Fase |
|---|---|
| Normas (mobile/04, o mapa de paridade do desenho), os tokens de categoria no tema do app | F0 |
| O desenho: o nó redesenhado com a cor de categoria e a descrição, o esboço, a direção, as notas, a legenda | F1 |
| Navegação e camadas: o zoom semântico, a busca de passo, "onde mais falha", a linha do tempo da execução | F2 |
| E2E do app e os portões completos | F3 |

| Não entra | Por quê |
|---|---|
| Editar no app (gestos, paleta, modo Configuração) | o app é só de leitura (36 · D-01) |
| Exportar imagem no app | pedido no editor web (plano 40); o app pode compartilhar a tela pelo sistema |
| O assistente no app | o assistente é do web (plano 41), e o app só tem o "Abrir no web" do 41 |
| A estimativa de custo e o teste no app | são ferramentas de quem escreve, no editor (plano 42) |

---

## Fases

| Fase | Arquivo | Entrega | Tarefas | Estado |
|---|---|---|---|---|
| F0 | [Normas e tema](F0-norms.md) | mobile/04, mapa de paridade, tokens de categoria | B-01, B-02 | 🔲 |
| F1 | [O desenho](F1-drawing.md) | nó com categoria e descrição, esboço, direção, notas, legenda | B-03…B-07 | 🔲 |
| F2 | [Navegação e camadas](F2-navigation-and-layers.md) | zoom semântico, busca, onde mais falha, linha do tempo | B-08…B-11 | 🔲 |
| F3 | [E2E](F3-e2e.md) | o desenho no app pela porta do usuário; os portões completos | B-12, B-13 | 🔲 |

## Mapa de normas

| Área | Tarefas | Norma | Cenários |
|---|---|---|---|
| Normas e tema | B-01, B-02 | [mobile/04](../../architecture/mobile/04-ui.md), [shared/02-i18n](../../architecture/shared/02-i18n.md) | S-01…S-08 |
| O desenho | B-03…B-07 | [mobile/01](../../architecture/mobile/01-architecture.md), [mobile/04](../../architecture/mobile/04-ui.md) | S-09…S-38 |
| Navegação e camadas | B-08…B-11 | [mobile/03](../../architecture/mobile/03-state-and-data.md), [mobile/04](../../architecture/mobile/04-ui.md) | S-39…S-66, S-72 |
| E2E e portões | B-12, B-13 | [mobile/06](../../architecture/mobile/06-testing.md) | S-67…S-71 |

---

## Riscos e decisões em aberto

| # | Risco | Mitigação |
|---|---|---|
| R-01 | o app diverge do web no que mostra | o mapa de paridade (B-01) lista cada elemento do desenho web e o equivalente no app, e o `render-parity.json` ganha as chaves novas (S-03) |
| R-02 | a linha do tempo de um lote grande trava a rolagem | a lista é preguiçosa (`ListView.builder`) e agrupa acima de 200 linhas, como no web (S-58, S-59) |
| R-03 | as cores de categoria reprovam o contraste no tema do sistema | os tokens nascem do `ColorScheme`, com o teste de contraste nos dois temas (S-05) |
| R-04 | o e2e do app fica mais lento ou intermitente | os testes novos entram no `workflow_flow_test.dart` existente, sobre os workflows já semeados, sem esperas por tempo (S-67…S-70) |

Decisões: todas tomadas no planejamento, com o motivo, em [decisions.md](decisions.md).

// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for Portuguese (`pt`).
class AppLocalizationsPt extends AppLocalizations {
  AppLocalizationsPt([String locale = 'pt']) : super(locale);

  @override
  String get appTitle => 'remote-claude';

  @override
  String get commonActionRetry => 'Tentar de novo';

  @override
  String get commonActionSignOut => 'Sair';

  @override
  String get appMenuOpen => 'Abrir o menu';

  @override
  String get commonErrorUnexpected => 'Algo deu errado do nosso lado.';

  @override
  String get commonErrorOffline => 'Não foi possível falar com o backend.';

  @override
  String get commonErrorInvalidInput => 'A requisição não era válida.';

  @override
  String get commonErrorNotFound => 'Isso não existe.';

  @override
  String get commonErrorForbidden => 'Você não tem permissão para isso.';

  @override
  String get commonErrorPayloadTooLarge => 'Isso é maior do que o servidor aceita.';

  @override
  String get commonErrorRateLimited => 'Requisições demais. Tente de novo em instantes.';

  @override
  String commonErrorTraceLabel(String traceId) {
    return 'Rastreio $traceId';
  }

  @override
  String get authErrorUnauthenticated => 'Entre novamente, por favor.';

  @override
  String get authErrorTokenExpired => 'Sua sessão expirou.';

  @override
  String get authErrorInvalidState => 'A resposta do login não corresponde ao pedido.';

  @override
  String get authSignInTitle => 'Entre para continuar';

  @override
  String authSignInDescription(String agent) {
    return 'O remote-claude executa o $agent na sua própria máquina, por isso pergunta quem é você antes.';
  }

  @override
  String get authSignInAction => 'Entrar';

  @override
  String get authSignInPending => 'Concluindo o login…';

  @override
  String get connectionErrorUnsupportedVersion =>
      'Esta versão fala um protocolo antigo. Atualize o aplicativo.';

  @override
  String get connectionStatusIdle => 'Sem conexão';

  @override
  String get connectionStatusConnecting => 'Conectando…';

  @override
  String get connectionStatusReady => 'Conectado';

  @override
  String get connectionStatusReconnecting => 'Reconectando…';

  @override
  String get connectionStatusThrottled =>
      'Enviado rápido demais — aguardando o tempo que o servidor pediu';

  @override
  String get connectionStatusClosed => 'Desconectado';

  @override
  String get sessionPingTitle => 'Ida e volta';

  @override
  String get sessionPingDescription =>
      'Um comando por todas as camadas: o gateway, o caso de uso, a regra, o banco e a volta como evento.';

  @override
  String get sessionPingAction => 'Enviar ping';

  @override
  String get sessionPingPending => 'Aguardando o pong…';

  @override
  String get sessionPingEmpty =>
      'Nenhuma ida e volta ainda. Envie uma para ver a cadeia inteira funcionar.';

  @override
  String sessionPingResult(int count, String at) {
    return 'Pong $count às $at';
  }

  @override
  String sessionPingSequence(int seq) {
    return 'Sequência $seq';
  }

  @override
  String sessionPingSessionLabel(String sessionId) {
    return 'Sessão $sessionId';
  }

  @override
  String get sessionErrorNotFound => 'Essa sessão não existe mais.';

  @override
  String sessionErrorInvalidSessionId(String sessionId) {
    return '$sessionId não é um identificador de sessão.';
  }

  @override
  String get deviceStatusRegisteringTitle => 'Registrando este aparelho';

  @override
  String get deviceStatusRegisteringBody => 'Avisando o backend de qual aparelho é este.';

  @override
  String get deviceStatusPendingTitle => 'Aguardando aprovação';

  @override
  String get deviceStatusPendingBody =>
      'Você pode acompanhar as sessões daqui. Aprovar uma tool exige este aparelho aprovado antes, e isso é feito pelo navegador na sua máquina.';

  @override
  String deviceStatusPendingCode(String code) {
    return 'Código de verificação: $code. O navegador mostra o mesmo código ao lado deste aparelho — confira se são iguais antes de aprová-lo. O código só ajuda a reconhecer este celular; não é uma senha.';
  }

  @override
  String get deviceStatusRevokedTitle => 'Este aparelho foi revogado';

  @override
  String get deviceStatusRevokedBody =>
      'Ele não responde mais a pedidos de permissão. Aprove-o de novo pelo navegador na sua máquina, ou saia da conta.';

  @override
  String get deviceStatusUnknownTitle => 'Este aparelho não está registrado';

  @override
  String get deviceStatusUnknownBody =>
      'Você pode acompanhar as sessões. Aprovar uma tool fica desligado até o registro passar.';

  @override
  String get authErrorDeviceNotRegistered => 'Este aparelho ainda não foi aprovado.';

  @override
  String get authErrorDeviceRevoked => 'Este aparelho foi revogado.';

  @override
  String get authErrorDeviceNotFound => 'Esse aparelho não existe.';

  @override
  String get authErrorDeviceApprovalForbidden =>
      'Um aparelho não aprova outro aparelho. Use o navegador.';

  @override
  String get pushDeniedTitle => 'As notificações estão desligadas';

  @override
  String get pushDeniedBody =>
      'Sem notificação, você só vê um pedido de aprovação com este app aberto. Dá para ligar nas configurações do sistema.';

  @override
  String get pushDeniedAction => 'Abrir configurações';

  @override
  String get pushUnavailableTitle => 'Notificações indisponíveis';

  @override
  String get pushUnavailableBody =>
      'Esta versão não recebe notificações. A aprovação funciona com o app aberto, e não há nada para mudar nas configurações do sistema.';

  @override
  String get pushRotationFailedTitle => 'As notificações podem não chegar';

  @override
  String get pushRotationFailedBody =>
      'Este aparelho recebeu um endereço novo de notificação e não foi possível registrá-lo. A aprovação de longe pode não chegar até que seja.';

  @override
  String get workspaceListTitle => 'Pastas';

  @override
  String get workspaceListLoading => 'Carregando as pastas';

  @override
  String get workspaceListEmptyTitle => 'Nenhuma pasta ainda';

  @override
  String get workspaceListEmptyBody =>
      'Não há nada na allowlist. Ela é definida na máquina que roda o backend, não daqui.';

  @override
  String get sessionTitle => 'Sessão';

  @override
  String get sessionEmptyTitle => 'Nada ainda';

  @override
  String get sessionEmptyBody => 'Envie um prompt para começar.';

  @override
  String get sessionPromptAction => 'Enviar';

  @override
  String get sessionPromptRefused => 'Não enviado: este aparelho não está conectado.';

  @override
  String get sessionToolStatusRunning => 'Executando';

  @override
  String get sessionToolStatusSucceeded => 'Pronto';

  @override
  String get sessionToolStatusFailed => 'Falhou';

  @override
  String get sessionToolStatusDenied => 'Recusada';

  @override
  String sessionToolRowDenied(String reason) {
    return 'Recusada: $reason';
  }

  @override
  String get sessionToolRowAttachmentLink => 'Link';

  @override
  String sessionToolTitled(String name, String title) {
    return '$name · $title';
  }

  @override
  String sessionToolFileRead(String path) {
    return 'Ler $path';
  }

  @override
  String sessionToolFileEdit(String path, String added, String removed) {
    return 'Editar $path (+$added −$removed)';
  }

  @override
  String sessionToolFileEditMany(String path) {
    return 'Editar $path (várias mudanças)';
  }

  @override
  String sessionToolFileEditCell(String path) {
    return 'Editar o notebook $path';
  }

  @override
  String sessionToolFileWrite(String path, String lines) {
    return 'Gravar $path ($lines linhas)';
  }

  @override
  String sessionToolShell(String command) {
    return 'Shell: $command';
  }

  @override
  String get sessionToolShellOutput => 'Ler a saída de um comando';

  @override
  String sessionToolSearch(String pattern) {
    return 'Buscar “$pattern”';
  }

  @override
  String sessionToolSearchIn(String pattern, String path) {
    return 'Buscar “$pattern” em $path';
  }

  @override
  String sessionToolSearchFiles(String pattern) {
    return 'Achar arquivos $pattern';
  }

  @override
  String sessionToolWebFetch(String host) {
    return 'Buscar $host';
  }

  @override
  String sessionToolWebSearch(String query) {
    return 'Pesquisar na web “$query”';
  }

  @override
  String sessionToolAgent(String type, String description) {
    return 'Subagente ($type): $description';
  }

  @override
  String sessionToolQuestion(String header) {
    return 'Perguntou: $header';
  }

  @override
  String sessionToolQuestions(String count) {
    return 'Fez $count perguntas';
  }

  @override
  String get sessionToolPlan => 'Apresentar o plano';

  @override
  String sessionToolTasksWrite(String count) {
    return 'Atualizou a lista de tarefas ($count tarefas)';
  }

  @override
  String sessionToolTaskCreate(String subject) {
    return 'Adicionou uma tarefa: $subject';
  }

  @override
  String sessionToolTaskUpdate(String id) {
    return 'Mudou a tarefa #$id';
  }

  @override
  String sessionToolTaskGet(String id) {
    return 'Leu a tarefa #$id';
  }

  @override
  String get sessionToolTaskList => 'Leu a lista de tarefas';

  @override
  String get sessionToolAnswer => 'Deu a resposta';

  @override
  String sessionToolMcp(String server, String tool) {
    return '$server · $tool';
  }

  @override
  String sessionToolOther(String name) {
    return '$name';
  }

  @override
  String get sessionKindFileRead => 'Ler';

  @override
  String get sessionKindFileEdit => 'Editar';

  @override
  String get sessionKindFileWrite => 'Gravar';

  @override
  String get sessionKindFileDelete => 'Apagar';

  @override
  String get sessionKindFileMove => 'Mover';

  @override
  String get sessionKindSearch => 'Busca';

  @override
  String get sessionKindShell => 'Shell';

  @override
  String get sessionKindShellOutput => 'Saída';

  @override
  String get sessionKindWebFetch => 'Página';

  @override
  String get sessionKindWebSearch => 'Pesquisa na web';

  @override
  String get sessionKindMcp => 'MCP';

  @override
  String get sessionKindAgent => 'Subagente';

  @override
  String get sessionKindQuestion => 'Pergunta';

  @override
  String get sessionKindPlan => 'Plano';

  @override
  String get sessionKindTasks => 'Tarefas';

  @override
  String get sessionKindAnswer => 'Resposta';

  @override
  String get sessionKindOther => 'Ferramenta';

  @override
  String sessionToolRowLabel(String tool, String status) {
    return '$tool — $status. Mostrar o input exato';
  }

  @override
  String get sessionToolRowIn => 'IN';

  @override
  String get sessionToolRowOut => 'OUT';

  @override
  String get sessionToolRowInput => 'O input exato';

  @override
  String get sessionToolRowOutput => 'O que ela disse';

  @override
  String get sessionToolRowOutputLoading => 'Carregando a saída inteira…';

  @override
  String get sessionToolRowOutputFailed =>
      'A saída inteira não carregou — aqui está só o fim dela.';

  @override
  String sessionToolRowOutputTruncated(String size) {
    return 'A saída tinha $size: aqui estão só o começo e o fim, cortada onde está marcado.';
  }

  @override
  String get sessionToolRowOutputCut => '[… o meio da saída foi deixado de fora aqui …]';

  @override
  String sessionDiffLabel(String name) {
    return 'Alterações em $name';
  }

  @override
  String get sessionDiffLoading => 'Carregando o diff…';

  @override
  String get sessionDiffUnchanged => 'O arquivo já tem exatamente isto: nada mudaria.';

  @override
  String get sessionErrorDiffNotApplicable =>
      'Esta chamada não altera arquivos, então não há alteração para mostrar.';

  @override
  String diffHunksShowAll(int count) {
    return 'Mostrar todas as $count linhas';
  }

  @override
  String get sessionImageAttached => 'Imagem anexada';

  @override
  String sessionImageAttachedWith(String details) {
    return 'Imagem anexada ($details)';
  }

  @override
  String get sessionImageOpen => 'Abrir a imagem';

  @override
  String get sessionImageClose => 'Fechar';

  @override
  String sessionImageDescription(String agent) {
    return 'A imagem que este prompt levou, como o $agent a recebeu.';
  }

  @override
  String get sessionImageLoading => 'Carregando a imagem…';

  @override
  String get sessionImageAlt => 'A imagem anexada ao prompt';

  @override
  String get sessionClosedByUser => 'Encerrada por quem a abriu.';

  @override
  String get sessionClosedCompleted => 'Terminou sozinha.';

  @override
  String get sessionClosedFailed => 'Encerrada depois de uma falha.';

  @override
  String get sessionClosedAuditUnavailable =>
      'Encerrada porque a trilha de auditoria não pôde ser gravada.';

  @override
  String get sessionClosedShutdown => 'Encerrada porque o backend parou.';

  @override
  String get sessionClosedIdleTimeout =>
      'Encerrada depois de ficar ociosa por tempo demais. Retome-a pelo histórico.';

  @override
  String get permissionPageTitle => 'Permissão';

  @override
  String permissionCardLabel(String tool) {
    return 'Permissão para $tool';
  }

  @override
  String get permissionToolFileRead => 'Ler um arquivo';

  @override
  String get permissionToolFileEdit => 'Editar um arquivo';

  @override
  String get permissionToolFileWrite => 'Escrever um arquivo';

  @override
  String get permissionToolFileDelete => 'Apagar um arquivo';

  @override
  String get permissionToolFileMove => 'Mover um arquivo';

  @override
  String get permissionToolSearch => 'Buscar nos arquivos';

  @override
  String get permissionToolShell => 'Executar um comando de shell';

  @override
  String get permissionToolShellOutput => 'Ler a saída de um comando';

  @override
  String get permissionToolWebFetch => 'Buscar uma página';

  @override
  String get permissionToolWebSearch => 'Pesquisar na web';

  @override
  String get permissionToolMcp => 'Usar uma ferramenta MCP';

  @override
  String get permissionToolAgent => 'Iniciar um subagente';

  @override
  String permissionToolQuestion(String agent) {
    return 'Responder à pergunta do $agent';
  }

  @override
  String get permissionToolPlan => 'Aprovar o plano';

  @override
  String get permissionToolTasks => 'Mudar a lista de tarefas';

  @override
  String get permissionToolOther => 'Usar uma ferramenta';

  @override
  String permissionSubagentTitle(String subagent, String title) {
    return 'Subagent $subagent — $title';
  }

  @override
  String get permissionRiskRead => 'Lê algo';

  @override
  String get permissionRiskWrite => 'Altera um arquivo';

  @override
  String get permissionRiskDestructive => 'Pode destruir algo';

  @override
  String get permissionCommandLabel => 'Exatamente o que vai executar';

  @override
  String permissionRemaining(int seconds) {
    return '$seconds s restantes — depois, é negado';
  }

  @override
  String get permissionScopeOnce => 'Permitir uma vez';

  @override
  String get permissionScopeOnceHint => 'Só este comando, só agora.';

  @override
  String get permissionScopeSession => 'Permitir nesta sessão';

  @override
  String get permissionScopeSessionHint => 'Todo pedido idêntico, até esta sessão terminar.';

  @override
  String get permissionDeny => 'Negar';

  @override
  String get permissionExtend => 'Quero mais tempo';

  @override
  String get permissionExtendExhausted => 'Este pedido não pode mais ser estendido.';

  @override
  String get permissionSending => 'Enviando sua resposta…';

  @override
  String get permissionConfirmTitle => 'Isto pode destruir algo. Permitir mesmo assim?';

  @override
  String get permissionConfirmAction => 'Sim, permitir';

  @override
  String get permissionConfirmCancel => 'Voltar';

  @override
  String get permissionLockReason =>
      'Confirme que é você para permitir este comando no seu computador';

  @override
  String get permissionLockRefused =>
      'Não foi confirmado que este celular é seu. Nada foi enviado.';

  @override
  String get permissionNoLockTitle => 'Este celular não tem bloqueio de tela';

  @override
  String get permissionNoLockBody =>
      'Um celular sem digital, PIN, padrão ou senha não pode aprovar comandos. Configure um bloqueio de tela nas configurações do sistema. Você ainda pode negar e acompanhar.';

  @override
  String get permissionNotSent =>
      'Sua resposta não saiu: a conexão caiu. Tente de novo quando ela voltar.';

  @override
  String get permissionOffline => 'Sem conexão: responder espera ela voltar.';

  @override
  String get permissionConnecting => 'Conectando à sessão antes de você poder responder…';

  @override
  String get permissionDeviceBlocked =>
      'Este celular não pode responder até ser aprovado no navegador.';

  @override
  String get permissionCheckingTitle => 'Conferindo este pedido com o servidor…';

  @override
  String get permissionGoneTitle => 'Este pedido não existe mais';

  @override
  String get permissionGoneBody =>
      'A sessão a que ele pertencia terminou, ou o servidor reiniciou. Não há mais nada a responder.';

  @override
  String get permissionOpenSession => 'Abrir a sessão';

  @override
  String get permissionOutcomeAllowedWeb => 'Permitido no navegador.';

  @override
  String get permissionOutcomeRefusedWeb => 'Negado no navegador.';

  @override
  String get permissionOutcomeAllowedPhone => 'Permitido por um celular.';

  @override
  String get permissionOutcomeRefusedPhone => 'Negado por um celular.';

  @override
  String get permissionOutcomeAllowed => 'Permitido.';

  @override
  String get permissionOutcomeRefused => 'Negado.';

  @override
  String get permissionOutcomeAllowedByRule =>
      'Permitido por uma das suas regras, sem perguntar a ninguém.';

  @override
  String get permissionOutcomeRefusedByRule =>
      'Negado por uma das suas regras, sem perguntar a ninguém.';

  @override
  String get permissionRefusedReadOnly => 'Recusado: a sessão é só leitura';

  @override
  String get permissionOutcomeAllowedBySessionPolicy =>
      'Permitido automaticamente — aprovado de antemão pelo workflow.';

  @override
  String get permissionRefusedRulesOnly =>
      'Recusado: a sessão roda só com as suas regras, sem ninguém para perguntar';

  @override
  String get permissionOutcomeAllowedByAllowAll =>
      'Permitido pelo Permitir tudo, sem perguntar a ninguém.';

  @override
  String get permissionReachLabel => 'Alcance';

  @override
  String get permissionReachExact => 'Exatamente isto';

  @override
  String get permissionReachPrefix => 'Comandos que começam igual';

  @override
  String get permissionReachTool => 'Qualquer uso desta tool';

  @override
  String get permissionOutcomeExpired => 'Negado automaticamente: ninguém respondeu a tempo.';

  @override
  String get approvalLockTitle => 'Pedir digital ou PIN antes de aprovar';

  @override
  String get approvalLockBody => 'Ligado por padrão. Negar nunca pede.';

  @override
  String get permissionErrorRequestNotFound => 'Esse pedido não está mais aberto.';

  @override
  String get permissionErrorRequestExpired => 'Esse pedido perdeu o prazo.';

  @override
  String get permissionErrorNotOwned => 'Esse pedido não é seu para responder.';

  @override
  String get permissionScopeProject => 'Não perguntar de novo neste projeto';

  @override
  String permissionScopeProjectHint(String duration) {
    return 'Pedidos iguais neste projeto executam sem perguntar, por $duration.';
  }

  @override
  String get permissionScopeAlways => 'Não perguntar de novo em lugar nenhum';

  @override
  String permissionScopeAlwaysHint(String duration) {
    return 'Pedidos iguais em qualquer projeto seu executam sem perguntar, por $duration.';
  }

  @override
  String permissionRuleDays(int days) {
    return '$days dias';
  }

  @override
  String permissionRuleHours(int hours) {
    return '$hours horas';
  }

  @override
  String get permissionPersistTitle => 'Parar de perguntar sobre isto?';

  @override
  String permissionPersistProject(String agent, String duration) {
    return 'O $agent vai executar o que casar com a regra abaixo neste projeto sem perguntar a você, por $duration.';
  }

  @override
  String permissionPersistAlways(String agent, String duration) {
    return 'O $agent vai executar o que casar com a regra abaixo em qualquer projeto seu sem perguntar a você, por $duration.';
  }

  @override
  String get permissionPersistRevocable =>
      'Você pode retirar isso a qualquer momento nas suas regras. A revogação vale no próximo pedido, em toda sessão aberta.';

  @override
  String get permissionPersistOpenRules => 'Ver suas regras';

  @override
  String get permissionPersistConfirm => 'Permitir e parar de perguntar';

  @override
  String get permissionErrorRuleNotFound => 'Essa regra não existe.';

  @override
  String permissionQuestionLabel(String agent) {
    return 'Pergunta do $agent';
  }

  @override
  String permissionQuestionProgress(int n, int total) {
    return 'Pergunta $n de $total';
  }

  @override
  String get permissionQuestionAnswered => 'respondida';

  @override
  String get permissionQuestionOther => 'Outro';

  @override
  String get permissionQuestionOtherPlaceholder => 'Digite sua resposta…';

  @override
  String get permissionQuestionRecommended => 'Recomendada';

  @override
  String get permissionQuestionPreview => 'Prévia';

  @override
  String get permissionQuestionSeePreview => 'Ver prévia';

  @override
  String get permissionQuestionBack => 'Voltar';

  @override
  String get permissionQuestionNext => 'Próxima';

  @override
  String get permissionQuestionSubmit => 'Enviar respostas';

  @override
  String get permissionQuestionDecline => 'Não responder';

  @override
  String permissionQuestionDeclineReason(String agent) {
    return 'Por quê? O $agent lê isto (opcional)';
  }

  @override
  String get permissionQuestionDeclineConfirm => 'Enviar sem responder';

  @override
  String get permissionQuestionDeclineBack => 'Voltar às perguntas';

  @override
  String get permissionQuestionExpired => 'Esta pergunta expirou. Nada foi enviado.';

  @override
  String permissionQuestionMalformed(String agent) {
    return 'Não foi possível ler a pergunta do $agent, então ela não pode ser respondida aqui. Recusar avisa o $agent disso.';
  }

  @override
  String get permissionQuestionWaiting => 'Aguardando sua resposta a uma pergunta';

  @override
  String permissionQuestionPill(String agent, String count) {
    return 'O $agent te perguntou algo ($count)';
  }

  @override
  String get permissionQuestionPending => 'Aguardando resposta';

  @override
  String permissionQuestionDeclined(String reason) {
    return 'Não respondida: $reason';
  }

  @override
  String get permissionQuestionAnsweredElsewhere => 'Respondida em outro lugar';

  @override
  String get permissionErrorAnswersInvalid =>
      'Essas respostas não servem para a pergunta. Confira cada uma e envie de novo.';

  @override
  String permissionQuestionOtherAnswer(String text) {
    return 'Outro: $text';
  }

  @override
  String get rulesTitle => 'Suas regras';

  @override
  String get rulesOpen => 'Regras que você concedeu';

  @override
  String get rulesReload => 'Ler a lista de novo';

  @override
  String rulesDescription(String agent) {
    return 'O que o $agent pode fazer nesta máquina sem perguntar a você antes. A revogação vale no próximo pedido, em toda sessão aberta.';
  }

  @override
  String get rulesLoading => 'Carregando suas regras…';

  @override
  String get rulesEmptyTitle => 'Nenhuma regra ainda';

  @override
  String rulesEmptyBody(String agent) {
    return 'Uma regra nasce quando você responde um pedido com “não perguntar de novo”. Até lá, o $agent pergunta toda vez.';
  }

  @override
  String get rulesScopeProject => 'Em um projeto';

  @override
  String get rulesScopeAlways => 'Em todos os projetos';

  @override
  String get rulesDecisionAllow => 'executa sem perguntar';

  @override
  String get rulesDecisionDeny => 'recusado sem perguntar';

  @override
  String get rulesStatusActive => 'Ativa';

  @override
  String get rulesStatusExpired => 'Expirada';

  @override
  String get rulesStatusUnknown => 'Estado desconhecido';

  @override
  String get rulesStatusDisabled => 'Desligada';

  @override
  String rulesDisabledExplanation(String agent) {
    return 'Escrita para o $agent numa forma que esta versão não traduz: não vale mais. Crie de novo se ainda quiser.';
  }

  @override
  String rulesRowLabel(String pattern) {
    return 'Regra $pattern';
  }

  @override
  String rulesToolDecision(String tool, String decision) {
    return '$tool · $decision';
  }

  @override
  String rulesProject(String path) {
    return 'Projeto: $path';
  }

  @override
  String rulesGranted(String who, String at) {
    return 'Concedida por $who em $at';
  }

  @override
  String rulesValidUntil(String at) {
    return 'Válida até $at';
  }

  @override
  String rulesExpiredOn(String agent, String at) {
    return 'Expirou em $at. O $agent volta a perguntar.';
  }

  @override
  String rulesExpiringSoon(String agent, String at) {
    return 'Expira em breve: depois de $at, o $agent volta a perguntar.';
  }

  @override
  String get rulesRevoke => 'Revogar';

  @override
  String get rulesRevoking => 'Revogando…';

  @override
  String workspaceErrorNotAllowed(String path) {
    return 'Esta instalação não permite $path.';
  }

  @override
  String get workspaceErrorForbidden => 'Essa pasta não é sua para abrir.';

  @override
  String sessionErrorLimitReached(String limit) {
    return 'Esta máquina já está rodando $limit sessões, o máximo que ela permite. Encerre uma e tente de novo.';
  }

  @override
  String usageErrorBudgetExceeded(String spent, String limit) {
    return 'Um orçamento de uso se esgotou: $spent de $limit gastos neste período. Novos prompts são recusados até a virada.';
  }

  @override
  String sessionErrorAgentUnavailable(String agent) {
    return 'O $agent parou de responder nesta máquina.';
  }

  @override
  String get transcriptErrorNotFound => 'Essa conversa não existe, ou não é sua para ler.';

  @override
  String transcriptErrorInvalidSessionId(String sessionId) {
    return '$sessionId não é um identificador de conversa.';
  }

  @override
  String transcriptErrorAgentUnavailable(String agent) {
    return 'O $agent não conseguiu ler o histórico nesta máquina.';
  }

  @override
  String transcriptErrorAgentTimeout(String agent) {
    return 'O $agent demorou demais para ler o histórico. Tente de novo.';
  }

  @override
  String get transcriptErrorCursorStale =>
      'Esta conversa mudou enquanto você a lia. Recarregue a partir das mensagens mais recentes.';

  @override
  String transcriptErrorFollowLimit(String limit) {
    return 'Há conversas demais sendo acompanhadas agora (no máximo $limit). Esta continua legível, mas não vai se atualizar sozinha.';
  }

  @override
  String get transcriptErrorFollowLiveHere =>
      'Esta conversa está aberta numa sessão viva aqui. Abra essa sessão para vê-la enquanto anda.';

  @override
  String transcriptErrorImageTypeUnsupported(String mediaType) {
    return 'Esta imagem não pode ser mostrada aqui: $mediaType não é um tipo que o servidor serve.';
  }

  @override
  String get transcriptErrorImageTooLarge => 'Esta imagem é grande demais para ser mostrada aqui.';

  @override
  String get historyListTitle => 'Histórico';

  @override
  String get historyListLoading => 'Carregando conversas';

  @override
  String get historyListEmptyTitle => 'Nenhuma conversa nesta pasta';

  @override
  String get historyListEmptyBody =>
      'Nada foi dito aqui ainda — por este app, pelo editor ou pelo terminal. Abra uma sessão nesta pasta pela lista de pastas para começar uma.';

  @override
  String get historyOriginOurs => 'Aberta por este app';

  @override
  String get historyOriginExternal => 'Começou fora deste app';

  @override
  String historyLastActive(String at) {
    return 'Última atividade $at';
  }

  @override
  String historyBranch(String branch) {
    return 'Branch $branch';
  }

  @override
  String get historyUntitled => 'Conversa sem título';

  @override
  String get historyLoadMore => 'Carregar mais';

  @override
  String get historyLoadingMore => 'Carregando…';

  @override
  String get historyConversationTitle => 'Conversa';

  @override
  String get historyConversationLoading => 'Carregando a conversa';

  @override
  String get historyConversationEmptyTitle => 'Nada foi dito nesta conversa';

  @override
  String get historyConversationEmptyBody =>
      'Ela não tem mensagens para mostrar. Retome-a para dizer algo.';

  @override
  String get historyLoadEarlier => 'Carregar mensagens anteriores';

  @override
  String get historyResumeAction => 'Continuar esta conversa';

  @override
  String get historyResumePending => 'Retomando…';

  @override
  String get historyResumeOffline =>
      'Retomar precisa da conexão com o backend, e este aparelho não está conectado.';

  @override
  String get historyResumeNotSent =>
      'A conversa não foi retomada: este aparelho não está conectado.';

  @override
  String get historyExternalNote =>
      'Esta conversa começou fora deste app. Retomá-la aqui a continua com um novo id: o editor ou o terminal de onde ela veio não verá as respostas dadas aqui.';

  @override
  String get historyExternalNoteTitle => 'Começou fora deste app';

  @override
  String get historyActiveElsewhereNote =>
      'Outro processo escreveu nesta conversa há pouco — o editor ou um terminal pode estar com ela aberta. Continuar aqui cria uma cópia, e as duas vão divergir.';

  @override
  String get historyActiveElsewhereNoteTitle => 'Escrita em outro lugar há pouco';

  @override
  String get historyFollowWorking => 'Trabalhando em outro cliente…';

  @override
  String historyFollowWorkingHelp(String agent) {
    return 'Isto é uma inferência, não algo que o $agent informou: a última entrada da conversa deixa o turno aberto — uma ferramenta sem resultado, um pensamento ou um prompt sem resposta — e algo escreveu nela há pouco. O histórico não grava o estado de um turno, e nada aqui diz qual é o outro cliente.';
  }

  @override
  String get historyFollowNewerOne => '1 nova';

  @override
  String historyFollowNewer(int count) {
    return '$count novas';
  }

  @override
  String historyFollowNewerLabel(String newer) {
    return 'Ir para o fim — $newer';
  }

  @override
  String get sessionForkTitle => 'Continuar uma conversa que está sendo escrita agora?';

  @override
  String get sessionForkDescription =>
      'Outro processo — o editor ou um terminal — escreveu nesta conversa há pouco. Continuar aqui cria uma cópia com um id novo; a outra segue sozinha, e as duas vão divergir.';

  @override
  String get sessionForkCancel => 'Cancelar';

  @override
  String get sessionForkConfirm => 'Continuar como cópia';

  @override
  String get sessionHistoryLoading => 'Carregando o que foi dito antes';

  @override
  String sessionErrorUnknownCommand(String agent, String command) {
    return '$command não é um comando que o $agent oferece nesta máquina.';
  }

  @override
  String sessionErrorAgentTimeout(String agent) {
    return 'O $agent demorou demais para responder. Tente de novo.';
  }

  @override
  String engineErrorCapabilityUnavailable(String agent) {
    return 'O $agent não consegue fazer isso.';
  }

  @override
  String get engineNameFallback => 'agente';

  @override
  String get sessionErrorResumeTimeout =>
      'O backend não respondeu à retomada. Confira a conexão e tente de novo.';

  @override
  String get sessionErrorLocked =>
      'A sessão está ocupada: um turno está em execução ou outro desfazer está em andamento. Tente de novo quando ela estiver ociosa.';

  @override
  String get sessionErrorRewindTargetUnknown =>
      'Esse ponto de desfazer não pertence a esta sessão.';

  @override
  String sessionErrorRewindIncomplete(String failed) {
    return 'Alguns arquivos não puderam ser restaurados ($failed). Cada um deles ficou exatamente como estava.';
  }

  @override
  String get sessionCommandsTitle => 'Comandos';

  @override
  String sessionCommandsDescription(String agent) {
    return 'O que o $agent oferece nesta máquina. A caixa de prompt aceita qualquer comando, listado aqui ou não.';
  }

  @override
  String get sessionCommandsSearch => 'Buscar comandos';

  @override
  String get sessionCommandsSuggested => 'Sugeridos';

  @override
  String get sessionCommandsAll => 'Todos os comandos';

  @override
  String get sessionCommandsLoading => 'Carregando os comandos';

  @override
  String get sessionCommandsEmptyTitle => 'Nenhum comando nesta máquina';

  @override
  String sessionCommandsEmptyBody(String agent) {
    return 'O $agent daqui não oferece comandos. Você ainda pode digitar qualquer coisa na caixa de prompt.';
  }

  @override
  String sessionCommandsNoMatch(String query) {
    return 'Nenhum comando corresponde a “$query”.';
  }

  @override
  String get sessionUndoTitle => 'Desfazer alterações de arquivos';

  @override
  String get sessionUndoDescription =>
      'Devolva os arquivos que esta sessão escreveu ao estado de antes de um dos turnos dela. Um arquivo alterado fora da sessão fica como está.';

  @override
  String get sessionUndoLoading => 'Carregando os pontos de desfazer';

  @override
  String get sessionUndoEmptyTitle => 'Nada a desfazer ainda';

  @override
  String get sessionUndoEmptyBody =>
      'Cada turno que escreve arquivos vira um ponto ao qual esta sessão pode voltar.';

  @override
  String get sessionUndoUntitled => 'Turno sem título';

  @override
  String sessionUndoPointAt(String date, String time) {
    return '$date às $time';
  }

  @override
  String sessionUndoFileCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count arquivos',
      one: '1 arquivo',
      zero: 'Nenhum arquivo',
    );
    return '$_temp0';
  }

  @override
  String sessionUndoConfirmTitle(String label) {
    return 'Voltar para antes de “$label”';
  }

  @override
  String get sessionUndoGoesBack => 'Volta';

  @override
  String get sessionUndoStays => 'Fica como está';

  @override
  String get sessionUndoAlready => 'Já está como era';

  @override
  String get sessionUndoRestore => 'O conteúdo de antes do turno é restaurado';

  @override
  String get sessionUndoDelete => 'Apagado: este turno o criou';

  @override
  String get sessionUndoReasonModifiedOutside =>
      'Alterado fora da sessão depois que ela o escreveu';

  @override
  String get sessionUndoReasonNotRestorable => 'Grande demais ou ilegível para ter sido guardado';

  @override
  String get sessionUndoReasonUnsafePath =>
      'Deixou de ser um arquivo comum, ou a pasta dele deixou de existir';

  @override
  String get sessionUndoReasonNoBaseline => 'Nada registra como a sessão o deixou';

  @override
  String get sessionUndoReasonOther => 'Mantido por um motivo que este app não conhece';

  @override
  String get sessionUndoNothingToRevert => 'Nada mudaria: nenhum arquivo deste ponto pode voltar.';

  @override
  String get sessionUndoConfirm => 'Desfazer';

  @override
  String get sessionUndoPending => 'Desfazendo…';

  @override
  String get sessionUndoBack => 'Voltar aos pontos de desfazer';

  @override
  String get sessionUndoBusy =>
      'Desfazer só está disponível com a sessão ociosa. Espere o turno terminar.';

  @override
  String get sessionUndoClosed =>
      'Esta sessão está encerrada, então os arquivos dela não podem mais ser desfeitos daqui.';

  @override
  String get sessionUndoOffline =>
      'Desfazer precisa da conexão com o backend, e este aparelho não está conectado.';

  @override
  String get sessionUndoNotSent => 'Nada foi desfeito: este aparelho não está conectado.';

  @override
  String get sessionUndoDoneTitle => 'Desfazer concluído';

  @override
  String get sessionUndoReverted => 'Restaurados';

  @override
  String get sessionUndoRestored => 'Restaurado ao estado de antes do turno';

  @override
  String get sessionUndoDeleted => 'Apagado: o turno o tinha criado';

  @override
  String get sessionUndoFailed => 'Não puderam ser restaurados';

  @override
  String get diagnosticsTitle => 'Diagnóstico';

  @override
  String get diagnosticsConnectionLabel => 'Conexão';

  @override
  String get diagnosticsCredentialLabel => 'Login';

  @override
  String get diagnosticsCredentialPresent => 'Conectado à conta';

  @override
  String get diagnosticsCredentialAbsent => 'Sem login';

  @override
  String get diagnosticsVersionLabel => 'Versão';

  @override
  String get diagnosticsDebugLabel => 'Log detalhado';

  @override
  String get diagnosticsDebugDescription =>
      'Registra toda troca com o servidor enquanto esta tela estiver aberta. Desliga sozinho quando você sai.';

  @override
  String get diagnosticsDebugAlwaysOn => 'Sempre ligado em um build de desenvolvimento.';

  @override
  String sessionEndedResumes(String agent) {
    return 'Mandar um prompt a retoma, num novo processo do $agent nesta máquina.';
  }

  @override
  String get sessionEndedResumeAndSend => 'Retomar e enviar';

  @override
  String get sessionEndedResuming => 'Retomando a conversa…';

  @override
  String get commonActionShowAll => 'Mostrar tudo';

  @override
  String sessionTurnLine(String costUsd, String seconds) {
    return 'Turno encerrado: $costUsd USD · $seconds s';
  }

  @override
  String sessionTurnLineNoCost(String seconds) {
    return 'Turno encerrado: $seconds s';
  }

  @override
  String get sessionToolRowTrail => 'Ver na trilha de auditoria';

  @override
  String get sessionSubagentLoading => 'Carregando o que o subagent disse…';

  @override
  String get sessionSubagentNothing => 'O histórico não guarda nada que o subagent disse.';

  @override
  String get sessionSubagentLabel => 'O que o subagent disse';

  @override
  String sessionTurnTokensIn(String count) {
    return '$count de entrada';
  }

  @override
  String sessionTurnTokensOut(String count) {
    return '$count de saída';
  }

  @override
  String sessionTurnTokensCache(String count) {
    return '$count de cache';
  }

  @override
  String get sessionTurnNoTokens => 'sem contagem de tokens';

  @override
  String get sessionTurnOutcomeLimitReached => 'O turno não terminou: limite de turnos atingido';

  @override
  String get sessionTurnOutcomeBudgetExceeded =>
      'O turno não terminou: orçamento da sessão esgotado';

  @override
  String get sessionTurnOutcomeFailed => 'O turno falhou, sem resposta';

  @override
  String get sessionTurnOutcomeCancelled => 'O turno foi cancelado';

  @override
  String get sessionCompactedManual => 'Compactada a pedido: o que veio antes agora é um resumo';

  @override
  String get sessionCompactedAuto =>
      'Compactada sozinha, o contexto encheu: o que veio antes agora é um resumo';

  @override
  String sessionCompactedManualTokens(String tokens) {
    return 'Compactada a pedido: $tokens tokens de antes agora são um resumo';
  }

  @override
  String sessionCompactedAutoTokens(String tokens) {
    return 'Compactada sozinha, o contexto encheu: $tokens tokens de antes agora são um resumo';
  }

  @override
  String get sessionCompactedSummary => 'Ver resumo';

  @override
  String sessionInjectedInstructions(String name) {
    return '$name carregada';
  }

  @override
  String get sessionInjectedOther => 'O agente acrescentou conteúdo aqui';

  @override
  String sessionNoticeModelSwitched(String to, String from) {
    return 'Respondido por $to em vez de $from';
  }

  @override
  String sessionNoticeRequestRetrying(String attempt, String maxAttempts) {
    return 'Tentando de novo — tentativa $attempt de $maxAttempts';
  }

  @override
  String get sessionNoticeUsageLimited =>
      'Perto do limite de uso desta conta. As sessões continuam; a tela de Uso mostra cada janela e quando ela renova.';

  @override
  String get sessionNoticeUsageNear =>
      'Perto do limite de uso desta conta. As sessões continuam; a tela de Uso mostra cada janela e quando ela renova.';

  @override
  String get sessionNoticeUsageReached =>
      'O limite de uso desta conta foi atingido. Novos turnos esperam até ele renovar; a tela de Uso diz quando.';

  @override
  String sessionNoticeAgentStopping(String reason) {
    return 'O agente está parando ($reason)';
  }

  @override
  String get sessionNoticeMemoryRecalled => 'O agente leu memórias salvas';

  @override
  String get sessionNoticeConversationReset => 'O agente começou uma conversa nova';

  @override
  String sessionNoticeRepeated(int count) {
    return '×$count';
  }

  @override
  String get sessionNoticeTruncated =>
      'Cortado — o texto inteiro é maior do que esta versão guarda';

  @override
  String get sessionNoticeKindCommandOutput => 'Saída de comando';

  @override
  String get sessionNoticeKindAgentInfo => 'Uma mensagem do agente';

  @override
  String get sessionNoticeKindAgentNotification => 'Uma notificação do agente';

  @override
  String get sessionNoticeKindAgentStopping => 'O agente está parando';

  @override
  String get sessionNoticeKindModelSwitched => 'O modelo mudou';

  @override
  String get sessionNoticeKindModelRefused => 'O modelo recusou responder';

  @override
  String get sessionNoticeKindRequestRetrying => 'Tentando o pedido de novo';

  @override
  String get sessionNoticeKindUsageLimited => 'Limite de uso';

  @override
  String get sessionNoticeKindTurnFailed => 'O turno terminou com erro';

  @override
  String get sessionNoticeKindCompactionFailed => 'A compactação falhou';

  @override
  String get sessionNoticeKindAuthFailed => 'A autenticação falhou';

  @override
  String sessionNoticeKindUnknown(String detail) {
    return 'O agente enviou algo que esta versão não mostra ($detail)';
  }

  @override
  String sessionNoticeReasonUnknownEvent(String detail) {
    return 'Esta versão não mostra um tipo de conteúdo da sessão ($detail). Atualize o app.';
  }

  @override
  String sessionNoticeReasonUnknownValue(String detail) {
    return 'Chegou um valor que esta versão não reconhece ($detail)';
  }

  @override
  String sessionNoticeReasonMalformed(String detail) {
    return 'A sessão enviou algo que esta versão não conseguiu ler ($detail)';
  }

  @override
  String sessionMessageUnknownBlock(String blockType) {
    return 'Conteúdo de um tipo que esta versão não mostra ($blockType)';
  }

  @override
  String get thinkingLive => 'Pensando…';

  @override
  String get thinkingDone => 'Pensou';

  @override
  String thinkingTook(String seconds) {
    return 'Pensou por $seconds s';
  }

  @override
  String thinkingTookMinutes(String minutes, String seconds) {
    return 'Pensou por $minutes min $seconds s';
  }

  @override
  String thinkingTookUpTo(String seconds) {
    return 'Pensou por até $seconds s';
  }

  @override
  String thinkingTookUpToMinutes(String minutes, String seconds) {
    return 'Pensou por até $minutes min $seconds s';
  }

  @override
  String get thinkingHidden => 'Pensou — o modelo não mostrou';

  @override
  String get thinkingNothingShown => 'O modelo pensou aqui e não mostrou o que pensou.';

  @override
  String get draftTitle => 'Uma nova conversa';

  @override
  String draftDescription(String agent) {
    return 'Nada roda até você enviar o primeiro prompt: então uma sessão do $agent abre nesta pasta, com o que você escolheu abaixo.';
  }

  @override
  String get draftCommands => 'Digite / para os comandos e skills desta instalação.';

  @override
  String get draftDefaultModel =>
      'Os modelos desta instalação aparecem depois que uma sessão desta pasta rodou; até lá, usa-se o padrão da instalação.';

  @override
  String get draftStarting => 'Abrindo a sessão…';

  @override
  String draftCatalogFailed(String reason) {
    return 'As escolhas desta instalação não puderam ser lidas, então a conversa começa com os padrões dela: $reason';
  }

  @override
  String get composerBoxLabel => 'Prompt';

  @override
  String composerPlaceholder(String agent) {
    return 'Peça ao $agent algo nesta pasta…';
  }

  @override
  String get composerPlaceholderUnnamed => 'Peça ao agente algo nesta pasta…';

  @override
  String get composerQueue => 'Pôr na fila';

  @override
  String composerQueued(String agent) {
    return 'O $agent está trabalhando: o que você enviar agora espera na fila e roda em seguida.';
  }

  @override
  String get composerStop => 'Parar';

  @override
  String get composerEmpty => 'Escreva um prompt para enviar.';

  @override
  String get composerSlash => 'Comandos e skills (/)';

  @override
  String get composerMore => 'Mais escolhas: o modelo, o esforço e o contexto';

  @override
  String get composerRefusalClose => 'Fechar esta mensagem';

  @override
  String composerBlocked(String reason) {
    return 'Nada pode ser enviado agora: $reason';
  }

  @override
  String composerChoice(String label, String value) {
    return '$label: $value';
  }

  @override
  String get composerChoicePending => 'Trocando…';

  @override
  String get engineLabel => 'Agente';

  @override
  String get engineDefault => 'Padrão da instalação';

  @override
  String get modeLabel => 'Modo';

  @override
  String get modeAsk => 'Perguntar';

  @override
  String modeAskDescription(String agent) {
    return 'O $agent pergunta antes de cada tool que precisa da sua palavra.';
  }

  @override
  String get modeAcceptEdits => 'Aceitar edições';

  @override
  String modeAcceptEditsDescription(String agent) {
    return 'O $agent edita e grava arquivos sem perguntar; ainda pergunta antes do resto.';
  }

  @override
  String modeAcceptEditsWarning(String agent) {
    return 'O $agent vai editar e gravar arquivos sem perguntar — e sem a prévia da alteração.';
  }

  @override
  String get modeReadOnly => 'Só leitura';

  @override
  String modeReadOnlyDescription(String agent) {
    return 'O $agent lê e planeja sem mudar nada: nada que grave arquivos ou rode comandos é permitido.';
  }

  @override
  String get modeAllowAll => 'Permitir tudo';

  @override
  String modeAllowAllDescription(String agent) {
    return 'O $agent executa toda tool sem perguntar, menos o que uma regra sua recusa. As perguntas dele a você continuam chegando.';
  }

  @override
  String modeAllowAllWarning(String agent) {
    return 'O $agent vai executar qualquer comando nesta máquina sem perguntar a você, até você trocar o modo.';
  }

  @override
  String get modelLabel => 'Modelo';

  @override
  String get modelDefault => 'Padrão da instalação';

  @override
  String modelsFailed(String reason) {
    return 'Os modelos desta instalação não puderam ser lidos: $reason';
  }

  @override
  String get modelsLoading => 'Carregando os modelos';

  @override
  String get effortLabel => 'Esforço';

  @override
  String get effortDefault => 'Esforço padrão';

  @override
  String get effortLow => 'Baixo';

  @override
  String get effortMedium => 'Médio';

  @override
  String get effortHigh => 'Alto';

  @override
  String get effortXhigh => 'Muito alto';

  @override
  String get effortMax => 'Máximo';

  @override
  String effortReadOnly(String agent) {
    return 'O esforço se escolhe quando a conversa começa. Trocá-lo com ela rodando faria o $agent parar de perguntar antes de cada tool.';
  }

  @override
  String get effortUnknown => 'O do início';

  @override
  String get queueTitle => 'Prompts na fila';

  @override
  String get queueDescription =>
      'Estes rodam um depois do outro, como turnos próprios, quando o turno em execução terminar.';

  @override
  String queueCancel(String position) {
    return 'Tirar o prompt $position da fila';
  }

  @override
  String queuePosition(String position) {
    return '#$position';
  }

  @override
  String get queueFromWeb => 'de um navegador';

  @override
  String get queueFromMobile => 'do celular';

  @override
  String get queueFromOther => 'de outro cliente';

  @override
  String contextLabel(String percentage) {
    return 'Janela de contexto $percentage% usada';
  }

  @override
  String contextPercentage(String percentage) {
    return '$percentage%';
  }

  @override
  String contextWindow(String total, String max) {
    return '$total de $max tokens';
  }

  @override
  String contextTokens(String tokens) {
    return '$tokens tokens';
  }

  @override
  String get contextNear =>
      'A conversa está perto do limite do contexto. Compactá-la a mantém andando.';

  @override
  String get contextCompact => 'Compactar a conversa';

  @override
  String get contextCompacting => 'Compactando…';

  @override
  String get contextUnavailable => 'O uso do contexto não pôde ser lido.';

  @override
  String get contextLoading => 'Lendo o contexto';

  @override
  String get contextSystem => 'Prompt de sistema';

  @override
  String get contextTools => 'Ferramentas';

  @override
  String get contextMessages => 'Mensagens';

  @override
  String get contextMemory => 'Arquivos de memória';

  @override
  String get contextFree => 'Espaço livre';

  @override
  String get contextReserved => 'Reservado para compactação';

  @override
  String get sessionErrorQueuedPromptStarted =>
      'Esse prompt já começou. Interrompa o turno para pará-lo.';

  @override
  String get sessionErrorQueuedPromptNotFound => 'Esse prompt não está mais na fila.';

  @override
  String sessionErrorEffortUnsupported(String model, String level) {
    return '$model não aceita o nível de esforço $level.';
  }

  @override
  String get sessionStandingConnected => 'Conectado';

  @override
  String get sessionStandingReconnecting => 'Reconectando';

  @override
  String get sessionStandingRunning => 'Rodando';

  @override
  String get sessionStandingWaiting => 'Esperando você';

  @override
  String get sessionStandingEnded => 'Encerrada';

  @override
  String sessionStandingOpen(String standing) {
    return 'Status: $standing. Abrir os detalhes da sessão';
  }

  @override
  String get sessionDotConnected => 'Conectado — nada rodando';

  @override
  String get sessionDotReconnecting => 'Reconectando…';

  @override
  String sessionDotRunning(String agent) {
    return 'O $agent está trabalhando';
  }

  @override
  String sessionDotWaiting(String agent) {
    return 'O $agent espera sua resposta';
  }

  @override
  String get sessionDotEnded => 'A sessão terminou';

  @override
  String sessionDotSession(String sessionId) {
    return 'Sessão $sessionId';
  }

  @override
  String get sessionStatusTitle => 'A sessão';

  @override
  String get sessionStatusDescription =>
      'Como ela está, qual sessão é, e quanto custou desde que abriu.';

  @override
  String sessionStatusCost(String cost, String turns) {
    return 'Esta sessão custou $cost desde que abriu, em $turns turno(s)';
  }

  @override
  String get sessionStatusNoCost => 'Nenhum turno terminou ainda, então não há custo a dizer.';

  @override
  String sessionStatusCostNotReported(String agent) {
    return 'O $agent não informa quanto custam os turnos.';
  }

  @override
  String sessionMcpSummary(int fine, int count) {
    return '$fine de $count servidor(es) MCP conectado(s)';
  }

  @override
  String get sessionMcpTitle => 'Servidores MCP';

  @override
  String get sessionMcpConnected => 'Conectado';

  @override
  String get sessionMcpFailed => 'Falhou';

  @override
  String get sessionMcpNeedsAuth => 'Precisa de login';

  @override
  String get sessionMcpPending => 'Conectando';

  @override
  String get sessionMcpDisabled => 'Desligado';

  @override
  String get sessionMenuRules => 'Regras de permissão';

  @override
  String get sessionMenuUndo => 'Desfazer alterações de arquivo…';

  @override
  String get sessionMenuCopyId => 'Copiar o id da sessão';

  @override
  String get sessionMenuCopied => 'O id da sessão foi copiado.';

  @override
  String sessionMenuCopyConversationId(String agent) {
    return 'Copiar o id da conversa do $agent';
  }

  @override
  String sessionMenuConversationIdCopied(String agent) {
    return 'O id da conversa do $agent foi copiado.';
  }

  @override
  String sessionMenuCopyFailed(String sessionId) {
    return 'Não foi possível copiar o id. Selecione e copie à mão: $sessionId';
  }

  @override
  String get sessionMenuHelp => 'Ajuda sobre esta tela';

  @override
  String get sessionMenuEnd => 'Encerrar sessão';

  @override
  String get sessionMenuEndEnded => 'A sessão já terminou.';

  @override
  String get sessionCloseTitle => 'Encerrar esta sessão?';

  @override
  String sessionCloseDescription(String agent) {
    return 'O $agent para nesta máquina. O que ele escreveu fica no disco, mas o desfazer das alterações de arquivo vai embora com a sessão. A conversa fica no histórico e pode ser retomada.';
  }

  @override
  String get sessionCloseKeep => 'Manter rodando';

  @override
  String get sessionCloseConfirm => 'Encerrar a sessão';

  @override
  String get sessionHistoryOpen => 'Conversas desta pasta';

  @override
  String get sessionHistoryUnknown => 'A pasta desta sessão ainda não é conhecida';

  @override
  String get sessionHelpTitle => 'A tela de sessão';

  @override
  String get sessionHelpIntro =>
      'Só a conversa rola. A caixa fica embaixo, acima do teclado, com o que vale para o próximo prompt sob ela; o que a sessão está fazendo aparece na própria conversa, na ordem em que aconteceu.';

  @override
  String get sessionHelpBarHeading => 'A barra sob a caixa';

  @override
  String sessionHelpBar(String agent) {
    return 'Nesta ordem: / lista os comandos e skills; depois o modo, o modelo, o esforço e a parte da janela de contexto em uso — com Compactar dentro dela — e enviar. Enquanto o $agent trabalha, enviar põe o que você escreveu na fila, e Parar fica ao lado; com a caixa vazia, o próprio botão é Parar. O esforço só se escolhe numa conversa nova. Numa tela estreita, o modelo, o esforço e o contexto vão para o … da barra.';
  }

  @override
  String get sessionHelpMenuHeading => 'O menu da sessão';

  @override
  String get sessionHelpMenu =>
      'O ☰ no começo da barra de cima abre o menu lateral: as sessões desta pasta abertas no app, com uma nova e a tela da pasta; depois o que se faz com a sessão inteira, e raramente: encerrá-la — ele pergunta antes —, desfazer as alterações de arquivo, copiar o id, as conversas desta pasta; e as regras de permissão e esta ajuda. O ☰ acende quando outra sessão desta pasta espera você. A árvore à direita da barra abre os arquivos da pasta.';

  @override
  String get sessionHelpStatusHeading => 'O status';

  @override
  String get sessionHelpStatus =>
      'O chip da barra de cima diz como a sessão está, por cor e por palavra: conectada, reconectando, rodando, esperando você ou encerrada. Toque nele para ver o id da sessão, com o jeito de copiá-lo, e quanto ela custou desde que abriu.';

  @override
  String sessionHelpWorkingHeading(String agent) {
    return 'Enquanto o $agent trabalha';
  }

  @override
  String sessionHelpWorking(String agent) {
    return 'Enquanto um turno roda, a última linha dele se mexe: um asterisco, o que o $agent está fazendo — a tool que executa, que espera você, ou uma palavra para o turno — e há quanto tempo. O raciocínio é uma linha própria, na ordem: \"Pensando…\" enquanto chega, \"Pensou por n s\" quando termina — o que pensou à vista, mais discreto que a resposta, quando o modelo mostrou; recolhido quando não mostrou. Uma tool é uma linha, recolhida: toque para ver o que entrou e o que saiu. Quando o turno acaba, a linha dá lugar ao que o turno custou.';
  }

  @override
  String get sessionHelpInlineHeading => 'Perguntas na conversa';

  @override
  String sessionHelpInline(String agent) {
    return 'Quando o $agent pergunta antes de executar uma tool, a pergunta fica na conversa, no lugar dessa tool: o comando exato, o risco, o tempo que resta e até onde vai um sim. Respondida, a linha da tool diz como — por você, no navegador, por uma regra sua, ou recusada porque ninguém respondeu a tempo. Uma pergunta nunca fecha o teclado nem tira a caixa de você: enviar continua enviando o seu prompt, e só um toque no card responde a ela.';
  }

  @override
  String get sessionHelpPillHeading => 'Esperando sua resposta';

  @override
  String sessionHelpPill(String agent) {
    return 'Com uma pergunta fora de vista — a conversa rolada para cima —, uma pílula sobre a caixa diz que o $agent espera, e quantas perguntas. Tocar nela leva à mais antiga.';
  }

  @override
  String get sessionHelpTasksHeading => 'A lista de tarefas';

  @override
  String sessionHelpTasks(String agent) {
    return 'Quando o $agent mantém uma lista de tarefas, ela fica sobre a caixa, recolhida numa linha — quantas estão feitas e o que está sendo feito agora. Toque nela para a lista inteira; ela muda enquanto o $agent trabalha, sem mexer no que você está lendo.';
  }

  @override
  String get sessionHelpActionsHeading => 'A partir de um prompt';

  @override
  String sessionHelpActions(String agent) {
    return 'Pressione e segure um prompt seu para o que dá para fazer a partir dele: editar e reenviar, bifurcar de antes dele, e devolver os arquivos a antes do turno dele — com o alcance mostrado arquivo a arquivo antes. O leitor de tela oferece as mesmas três como ações da mensagem. Enquanto o $agent trabalha, o desfazer espera o turno acabar; com a sessão encerrada não há desfazer.';
  }

  @override
  String permissionPlanLabel(String agent) {
    return 'O plano que o $agent propõe';
  }

  @override
  String permissionWorkflowHandling(String workflow) {
    return 'Sendo respondida pelo workflow $workflow — você ainda pode responder antes.';
  }

  @override
  String permissionWorkflowAnsweredAllowed(String workflow) {
    return 'Respondida pelo workflow $workflow';
  }

  @override
  String permissionWorkflowAnsweredRefused(String workflow) {
    return 'Recusada pelo workflow $workflow';
  }

  @override
  String get permissionWorkflowRecommended => 'Recomendado pelo workflow';

  @override
  String get permissionWorkflowApprove => 'aprovar o plano';

  @override
  String get permissionWorkflowReject => 'recusar o plano';

  @override
  String get permissionHandedOverUnsure => 'O workflow não soube o que responder.';

  @override
  String get permissionHandedOverLowConfidence =>
      'O workflow não teve certeza suficiente para responder por você.';

  @override
  String get permissionHandedOverInvalidAnswer =>
      'A resposta do workflow não serviu para esta pergunta.';

  @override
  String get permissionHandedOverInvalidOutput => 'O workflow respondeu numa forma que não se lê.';

  @override
  String get permissionHandedOverTimeout => 'O workflow não respondeu a tempo.';

  @override
  String get permissionHandedOverFailed => 'O workflow falhou ao responder.';

  @override
  String permissionHandedOverConflict(String workflows) {
    return 'Dois workflows quiseram esta pergunta — $workflows — e nenhum responde.';
  }

  @override
  String get permissionConfidenceLow => 'confiança baixa';

  @override
  String get permissionConfidenceMedium => 'confiança média';

  @override
  String get permissionConfidenceHigh => 'confiança alta';

  @override
  String get permissionPlanTitle => 'Aprovar o plano?';

  @override
  String get permissionPlanModeLegend => 'Depois de aprovado, seguir';

  @override
  String get permissionPlanApprove => 'Aprovar o plano';

  @override
  String get permissionPlanCommentLabel => 'Ou diga o que mudar, e continue planejando';

  @override
  String get permissionPlanKeepPlanning => 'Continuar planejando';

  @override
  String get permissionPlanModeAsk => 'perguntando antes de cada edição';

  @override
  String get permissionPlanModeAcceptEdits => 'aceitando edições sem perguntar';

  @override
  String get sessionWorkingWaiting => 'Esperando sua resposta';

  @override
  String sessionWorkingRunningTool(String tool) {
    return 'Executando $tool…';
  }

  @override
  String sessionWorkingSeconds(String seconds) {
    return '$seconds s';
  }

  @override
  String sessionWorkingMinutes(String minutes, String seconds) {
    return '$minutes min $seconds s';
  }

  @override
  String get sessionWorkingVerbPondering => 'Ponderando…';

  @override
  String get sessionWorkingVerbDeciphering => 'Decifrando…';

  @override
  String get sessionWorkingVerbMulling => 'Matutando…';

  @override
  String get sessionWorkingVerbReasoning => 'Raciocinando…';

  @override
  String get sessionWorkingVerbWeighing => 'Pesando as opções…';

  @override
  String get sessionWorkingVerbSketching => 'Rascunhando…';

  @override
  String get sessionWorkingVerbUntangling => 'Desembaraçando…';

  @override
  String get sessionWorkingVerbAssembling => 'Montando…';

  @override
  String get sessionWorkingVerbTinkering => 'Ajustando…';

  @override
  String get sessionWorkingVerbExploring => 'Explorando…';

  @override
  String get sessionWorkingVerbConnecting => 'Ligando os pontos…';

  @override
  String get sessionWorkingVerbDistilling => 'Destilando…';

  @override
  String get sessionWorkingVerbBrewing => 'Preparando…';

  @override
  String get sessionWorkingVerbCrafting => 'Elaborando…';

  @override
  String get sessionWorkingVerbInvestigating => 'Investigando…';

  @override
  String get sessionWorkingVerbPuzzling => 'Quebrando a cabeça…';

  @override
  String get sessionWorkingVerbConsidering => 'Considerando…';

  @override
  String get sessionWorkingVerbComputing => 'Calculando…';

  @override
  String get sessionWorkingVerbWorking => 'Trabalhando…';

  @override
  String get sessionWorkingVerbMusing => 'Refletindo…';

  @override
  String sessionPendingPill(String agent, String count) {
    return 'O $agent espera sua resposta ($count)';
  }

  @override
  String get sessionInlineTail => 'Perguntas esperando você';

  @override
  String sessionTasksLabel(String agent) {
    return 'A lista de tarefas que o $agent mantém nesta conversa';
  }

  @override
  String sessionTasksHeadline(String done, String total, String task) {
    return '$done/$total · $task';
  }

  @override
  String sessionTasksAllDone(String done, String total) {
    return '$done/$total · Tudo feito';
  }

  @override
  String get sessionTaskPending => 'Pendente';

  @override
  String get sessionTaskInProgress => 'Em andamento';

  @override
  String get sessionTaskCompleted => 'Concluída';

  @override
  String sessionRewoundSummary(String restored, String kept) {
    return 'Arquivos devolvidos: $restored voltaram, $kept ficaram como estavam';
  }

  @override
  String sessionRewoundFailed(String restored, String kept, String failed) {
    return 'Arquivos devolvidos: $restored voltaram, $kept ficaram como estavam, $failed não puderam voltar';
  }

  @override
  String get sessionReplayPartial =>
      'Isto é só o que o servidor ainda tinha em memória, não a conversa inteira.';

  @override
  String get sessionMessageActions => 'O que fazer com este prompt';

  @override
  String get sessionMessageEdit => 'Editar e reenviar';

  @override
  String get sessionMessageForkFrom => 'Bifurcar daqui — reenviar sem mudar, numa nova conversa';

  @override
  String get sessionMessageUndo => 'Devolver os arquivos a antes deste prompt';

  @override
  String sessionMessageUndoBusy(String agent) {
    return 'Devolver os arquivos a antes deste prompt — não enquanto o $agent trabalha';
  }

  @override
  String get sessionMessageHold => 'Pressione e segure para o que fazer com este prompt';

  @override
  String get sessionMessageCopy => 'Copiar a mensagem';

  @override
  String get sessionMessageCopied => 'Mensagem copiada';

  @override
  String get sessionMessageAuthorYou => 'Você';

  @override
  String sessionMessageAuthorAgent(String agent) {
    return '$agent';
  }

  @override
  String get sessionEditEditing => 'Editando uma mensagem';

  @override
  String get sessionEditCancel => 'Parar de editar';

  @override
  String get sessionEditExplain =>
      'Você está editando um prompt: enviá-lo abre uma nova conversa a partir de antes dele. A conversa original fica como estava.';

  @override
  String get sessionEditResumeInstead => 'Retomar a conversa em vez disso';

  @override
  String get sessionForkStarting => 'Abrindo a nova conversa…';

  @override
  String sessionErrorForkRejected(String agent) {
    return 'O $agent não conseguiu continuar a conversa a partir dessa mensagem. Retome a conversa e edite a partir dela.';
  }

  @override
  String get sessionErrorForkPointUnknown =>
      'Essa mensagem não é um prompt desta conversa. Recarregue a conversa e tente de novo.';

  @override
  String get connectionTitle => 'Endereço do servidor';

  @override
  String get connectionDescription =>
      'Escolha como este celular chega ao seu servidor: o endereço da sua rede, o da internet ou outro. A API, a conexão ao vivo e o login passam todos por ele.';

  @override
  String get connectionInternal => 'Interno';

  @override
  String get connectionInternalHint => 'Na sua rede local';

  @override
  String get connectionExternal => 'Externo';

  @override
  String get connectionExternalHint => 'Pela internet';

  @override
  String get connectionOther => 'Outro';

  @override
  String get connectionOtherLabel => 'Endereço do servidor';

  @override
  String get connectionOtherHint => 'https://meu-servidor.example';

  @override
  String get connectionUndefined => 'Esta versão do app foi gerada sem este endereço.';

  @override
  String connectionInUse(String origin) {
    return 'Em uso: $origin';
  }

  @override
  String get connectionNone =>
      'Ainda não há endereço para chegar ao servidor: escolha um para entrar.';

  @override
  String get connectionNoticeUnavailable =>
      'O endereço salvo antes não é oferecido por esta versão do app, então o padrão está em uso.';

  @override
  String get connectionTest => 'Testar conexão';

  @override
  String get connectionTesting => 'Testando…';

  @override
  String connectionResultOk(String origin) {
    return 'O servidor e o login responderam em $origin.';
  }

  @override
  String connectionResultServerUnreachable(String origin) {
    return 'Nada respondeu em $origin: o servidor está fora do ar, fora do alcance desta rede, ou este não é o endereço dele.';
  }

  @override
  String connectionResultLoginUnavailable(String origin) {
    return 'O servidor respondeu em $origin, mas o login não.';
  }

  @override
  String get connectionSave => 'Salvar';

  @override
  String get connectionSwitchTitle => 'Trocar o endereço?';

  @override
  String get connectionSwitchBody =>
      'Trocar o endereço encerra o seu login: o próximo é com o servidor do novo endereço.';

  @override
  String get connectionSwitchConfirm => 'Trocar e sair';

  @override
  String get connectionSwitchCancel => 'Manter este endereço';

  @override
  String get connectionProblemEmpty => 'Escreva o endereço do servidor.';

  @override
  String get connectionProblemNotAnAddress => 'Isto não é um endereço: comece com https://';

  @override
  String get connectionProblemScheme => 'Só endereços https:// são aceitos.';

  @override
  String get connectionProblemPlainText =>
      'Aqui só https:// é aceito: http:// é só para o próprio celular (localhost) e, no app de desenvolvimento, para um IP da rede local (10.x, 172.16–31.x, 192.168.x), porque o login viajaria em texto aberto.';

  @override
  String get connectionProblemPath => 'Só o endereço do servidor: nada depois da /.';

  @override
  String get connectionProblemQuery => 'Só o endereço do servidor: sem ? depois dele.';

  @override
  String get connectionProblemFragment => 'Só o endereço do servidor: sem # depois dele.';

  @override
  String get connectionProblemUserInfo => 'O endereço não pode levar usuário nem senha.';

  @override
  String get connectionHelpOpen => 'Ajuda sobre o endereço do servidor';

  @override
  String get connectionHelpBody =>
      'O app chega ao seu servidor por um endereço só, e tudo passa por ele: a API, a conexão ao vivo e o login. Interno é o endereço da sua rede; externo é o da internet, quando o servidor está exposto; outro é qualquer endereço que você digitar. Só https:// é aceito, exceto para localhost. Teste a conexão antes de salvar: ela pergunta ao servidor e ao login, e diz qual não respondeu. A escolha fica neste celular mesmo depois de reiniciar ou sair. Trocá-la encerra o seu login, porque o próximo é com o servidor do novo endereço. Esta tela abre sem login, pela tela de entrada, para que um endereço errado nunca deixe você do lado de fora.';

  @override
  String get foldersTitle => 'Pastas';

  @override
  String get foldersOpenSection => 'Abertas';

  @override
  String get foldersRecentSection => 'Recentes';

  @override
  String get foldersOpenAnother => 'Abrir outra pasta';

  @override
  String get foldersNoneOpenTitle => 'Nenhuma pasta aberta';

  @override
  String get foldersNoneOpenBody =>
      'Abra uma pasta para começar uma sessão nela. As pastas abertas aqui são as mesmas das abas no navegador.';

  @override
  String get foldersNoRecent => 'Nenhuma outra pasta aberta antes.';

  @override
  String get foldersLoading => 'Lendo suas pastas…';

  @override
  String get foldersMissing => 'Esta pasta não existe mais no computador.';

  @override
  String get foldersNotAllowed => 'Esta pasta não está mais dentro de uma raiz liberada para você.';

  @override
  String foldersSessions(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count sessões abertas',
      one: '1 sessão aberta',
      zero: 'Nenhuma sessão aberta',
    );
    return '$_temp0';
  }

  @override
  String foldersPending(int count) {
    return '$count esperando você';
  }

  @override
  String get foldersLoadFailed => 'Não foi possível ler as sessões desta pasta.';

  @override
  String foldersActions(String name) {
    return 'Ações de $name';
  }

  @override
  String get foldersClose => 'Fechar pasta';

  @override
  String get foldersClosed => 'Pasta fechada. Nenhuma sessão foi encerrada.';

  @override
  String get foldersPin => 'Fixar';

  @override
  String get foldersUnpin => 'Desafixar';

  @override
  String get foldersForget => 'Tirar das recentes';

  @override
  String foldersLimitReached(String limit) {
    return 'Você já tem $limit pastas abertas. Feche uma para abrir outra.';
  }

  @override
  String get foldersHelpOpen => 'Ajuda sobre as pastas';

  @override
  String foldersHelpBody(String agent) {
    return 'Abertas: as pastas em que você está trabalhando — as mesmas das abas de pasta no navegador. Cada uma diz quantas sessões estão abertas nela e quantos pedidos esperam você. Toque numa para ver as sessões e o histórico dela, ou para começar uma sessão nova.\n\nRecentes: pastas que você abriu antes. Toque numa para abri-la de novo; fixe as que você volta sempre.\n\nAbrir outra pasta: percorra as raízes em que este computador deixa o $agent rodar, um nível por vez, e abra a pasta que quiser.\n\nFechar uma pasta só a tira da lista: as sessões dela continuam rodando.';
  }

  @override
  String get folderPickerTitle => 'Abrir uma pasta';

  @override
  String folderPickerRoots(String agent) {
    return 'As raízes em que este computador deixa o $agent rodar';
  }

  @override
  String get folderPickerOpenThis => 'Abrir esta pasta';

  @override
  String get folderPickerUp => 'Subir um nível';

  @override
  String get folderPickerEmpty => 'Nenhuma subpasta aqui.';

  @override
  String get folderPickerTruncated => 'Há pastas demais aqui: só as primeiras aparecem.';

  @override
  String get folderPickerLoading => 'Lendo a pasta…';

  @override
  String get folderNewSession => 'Nova sessão';

  @override
  String get folderOpenSessions => 'Sessões abertas';

  @override
  String get folderNoOpenSessions => 'Nenhuma sessão aberta nesta pasta';

  @override
  String get folderNoOpenSessionsBody =>
      'Comece uma com Nova sessão, ou abra uma do histórico abaixo.';

  @override
  String get folderSessionsLoading => 'Lendo as sessões abertas…';

  @override
  String get folderHistory => 'Histórico';

  @override
  String get folderHistorySeeAll => 'Ver todas';

  @override
  String get folderHistoryEmpty => 'Nenhuma conversa nesta pasta ainda.';

  @override
  String folderSessionDetails(String status, String model) {
    return '$status · $model';
  }

  @override
  String folderSessionStarted(String when) {
    return 'Iniciada $when';
  }

  @override
  String folderSessionBelow(String path) {
    return 'Em $path';
  }

  @override
  String get folderOpenedFromWeb => 'Aberta num navegador';

  @override
  String get folderOpenedFromMobile => 'Aberta num celular';

  @override
  String get folderHelpOpen => 'Ajuda sobre esta pasta';

  @override
  String folderHelpBody(String agent) {
    return 'Nova sessão: um rascunho nesta pasta. Nada roda até você mandar o primeiro prompt.\n\nSessões abertas: o que roda agora nesta pasta e abaixo dela, aberto aqui, em outro celular ou num navegador. Toque numa para acompanhá-la; ela entra no menu lateral da tela de sessão, entre as sessões desta pasta.\n\nHistórico: as conversas que o $agent guardou desta pasta. Abra uma para ler ou continuar.';
  }

  @override
  String get liveStatusStarting => 'Iniciando';

  @override
  String get liveStatusIdle => 'Ociosa';

  @override
  String get liveStatusThinking => 'Pensando';

  @override
  String get liveStatusRunning => 'Executando uma ferramenta';

  @override
  String get liveStatusWaiting => 'Esperando você';

  @override
  String get liveStatusClosed => 'Encerrada';

  @override
  String get liveStatusUnknown => 'Status desconhecido';

  @override
  String folderPanelTitle(String folder) {
    return 'Sessões de $folder';
  }

  @override
  String get folderPanelAll => 'Todas as sessões da pasta';

  @override
  String get folderPanelCurrent => 'Na tela';

  @override
  String get folderPanelWaitingElsewhere => 'Outra sessão desta pasta está esperando você';

  @override
  String get sessionCloseInApp => 'Fechar no app';

  @override
  String get sessionCloseInAppNote =>
      'Ela continua rodando; só sai desta lista. Abra de novo pela pasta.';

  @override
  String get workspaceErrorNotFound => 'Essa pasta não existe mais.';

  @override
  String get workspaceErrorNotADirectory => 'Isso é um arquivo, não uma pasta.';

  @override
  String workspaceErrorDirectoryUnreadable(String path) {
    return 'Este computador não consegue ler $path.';
  }

  @override
  String get folderNewSessionOffline => 'Esperando a conexão para começar uma sessão.';

  @override
  String filesErrorNotFound(String path) {
    return '$path não está mais na pasta.';
  }

  @override
  String get filesErrorInvalidPath => 'Esse não é um caminho válido dentro da pasta aberta.';

  @override
  String filesErrorNotAFile(String path) {
    return '$path não é um arquivo.';
  }

  @override
  String filesErrorRangeNotSatisfiable(String path) {
    return 'Esse trecho de $path fica depois do fim — o arquivo mudou, ou é menor.';
  }

  @override
  String filesErrorTooLarge(String path, String limit) {
    return '$path é grande demais para abrir no celular (no máximo $limit).';
  }

  @override
  String filesErrorNotText(String path) {
    return '$path não é um texto que o celular consiga mostrar.';
  }

  @override
  String filesErrorAccessDenied(String path) {
    return 'Esta máquina não deixa o remote-claude ler $path. Verifique as permissões.';
  }

  @override
  String get filesPanelOpen => 'Arquivos da pasta';

  @override
  String get filesPanelTitle => 'Arquivos';

  @override
  String get filesPanelMenu => 'Opções dos arquivos';

  @override
  String get filesPanelShowHidden => 'Mostrar arquivos ocultos';

  @override
  String get filesPanelRefresh => 'Atualizar';

  @override
  String get filesPanelUp => 'Subir um nível';

  @override
  String get filesPanelEmpty => 'Esta pasta está vazia.';

  @override
  String get filesPanelLoading => 'Lendo a pasta…';

  @override
  String filesPanelTruncated(String count) {
    return 'Mostrando os primeiros $count itens desta pasta.';
  }

  @override
  String get filesPanelOutsideLink =>
      'Um link que leva para fora da pasta aberta. Ele nunca é aberto por aqui.';

  @override
  String get filesPanelBrokenLink => 'Um link quebrado: o que ele aponta não existe.';

  @override
  String get filesPanelUnreadableName =>
      'O nome dele não pode ser lido, então ele não é aberto por aqui.';

  @override
  String get filesPanelNotAFile => 'Isto não é um arquivo que se possa abrir.';

  @override
  String get filesPanelDevicePending =>
      'Aprove este celular no navegador para ler os arquivos da pasta, e então atualize.';

  @override
  String get filesPanelDeviceRevoked =>
      'Este celular foi revogado, então ele não lê mais os arquivos da pasta.';

  @override
  String get filesPanelBackToRoot => 'Voltar à pasta';

  @override
  String get filesEntryCopyPath => 'Copiar caminho';

  @override
  String get filesEntryPathCopied => 'Caminho copiado';

  @override
  String get fileViewerMenu => 'Opções do arquivo';

  @override
  String get fileViewerWrap => 'Quebra de linha';

  @override
  String get fileViewerCopyAll => 'Copiar tudo';

  @override
  String get fileViewerCopied => 'Copiado';

  @override
  String get fileViewerLoading => 'Abrindo o arquivo…';

  @override
  String fileViewerLarge(String size) {
    return 'Um arquivo grande ($size): pode demorar um pouco para rolar.';
  }

  @override
  String get fileViewerEmpty => 'Este arquivo está vazio.';

  @override
  String get fileViewerChanged => 'O arquivo mudou no disco — esta é a versão nova.';

  @override
  String fileViewerLineCut(String count) {
    return '… mais $count caracteres — ligue a quebra de linha para ler a linha inteira';
  }

  @override
  String get fileViewerNoPreview => 'Este arquivo não tem prévia no celular.';

  @override
  String get fileViewerEncoding =>
      'A codificação deste arquivo não foi reconhecida, então ele não é mostrado.';

  @override
  String fileViewerTooLarge(String size) {
    return 'Este arquivo é grande demais para abrir no celular ($size).';
  }

  @override
  String get fileViewerNotFound => 'Este arquivo não está mais na pasta.';

  @override
  String get fileViewerDenied => 'O acesso a este arquivo foi negado.';

  @override
  String get fileViewerBack => 'Voltar';

  @override
  String fileViewerAgentWaiting(String agent, int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'O $agent está esperando $count respostas',
      one: 'O $agent está esperando sua resposta',
    );
    return '$_temp0';
  }

  @override
  String get fileViewerBackToSession => 'Voltar à sessão';

  @override
  String get fileViewerBackToSessions => 'Voltar para a lista de sessões';

  @override
  String fileViewerImage(String name) {
    return 'Imagem $name';
  }

  @override
  String get markdownPreview => 'Ver a prévia';

  @override
  String get markdownSource => 'Ver a fonte';

  @override
  String markdownRemoteImage(String name) {
    return 'Imagem remota, não carregada: $name';
  }

  @override
  String get markdownLinkOutside => 'Esse link leva para fora da pasta aberta, então não é aberto.';

  @override
  String get markdownLinkConfirm => 'Abrir este endereço fora do app?';

  @override
  String get markdownLinkOpen => 'Abrir';

  @override
  String get markdownLinkRefused => 'Este tipo de link não é aberto por aqui.';

  @override
  String get codeCopy => 'Copiar o código';

  @override
  String get codeCopied => 'Código copiado';

  @override
  String get diagramLabel => 'Diagrama';

  @override
  String get diagramDrawing => 'Desenhando o diagrama…';

  @override
  String diagramInvalidLine(int line) {
    return 'Este diagrama tem um erro na linha $line, por isso aparece como código.';
  }

  @override
  String get diagramInvalid => 'Este diagrama tem um erro, por isso aparece como código.';

  @override
  String diagramTooLarge(String size, String limit) {
    return 'Este diagrama é grande demais para desenhar — $size caracteres, acima do limite de $limit — por isso aparece como código.';
  }

  @override
  String get diagramUnavailable =>
      'O diagrama não pôde ser desenhado, por isso aparece como código.';

  @override
  String pdfPageOf(int page, int count) {
    return 'Página $page de $count';
  }

  @override
  String get pdfGoTo => 'Ir para a página';

  @override
  String pdfGoToInvalid(int count) {
    return 'Digite uma página de 1 a $count.';
  }

  @override
  String get pdfPasswordTitle => 'Este PDF é protegido por senha';

  @override
  String get pdfPasswordField => 'Senha';

  @override
  String get pdfPasswordWrong => 'Essa senha não abre este PDF. Tente de novo.';

  @override
  String get pdfUnlock => 'Abrir';

  @override
  String get pdfProtected => 'Este PDF é protegido por senha.';

  @override
  String get pdfEnterPassword => 'Digitar a senha';

  @override
  String get pdfCorrupt => 'Este PDF não pôde ser lido — ele pode estar corrompido.';

  @override
  String get filesDownload => 'Baixar';

  @override
  String filesDownloading(String name) {
    return 'Baixando $name';
  }

  @override
  String get filesDownloadCancel => 'Cancelar o download';

  @override
  String filesDownloaded(String name) {
    return '$name baixado.';
  }

  @override
  String filesDownloadTooLarge(String path, String limit) {
    return '$path passa do limite de download de $limit, por isso não foi baixado.';
  }

  @override
  String filesDownloadRefused(String name, String reason) {
    return '$name não foi baixado. $reason';
  }

  @override
  String filesDownloadNotSaved(String name) {
    return 'O celular não conseguiu salvar $name onde você escolheu.';
  }

  @override
  String filesErrorChanged(String path) {
    return '$path mudou enquanto chegava. Tente de novo.';
  }

  @override
  String auditTrailTitle(String kind) {
    return 'Trilha de $kind';
  }

  @override
  String get auditTrailLoading => 'Carregando a trilha…';

  @override
  String get auditTrailEmptyTitle => 'Nada registrado ainda';

  @override
  String get auditTrailEmptyDescription =>
      'Nenhuma chamada desse tipo, nesta sessão, está na trilha.';

  @override
  String get auditTrailLoadMore => 'Carregar entradas mais antigas';

  @override
  String get auditTrailLoadingMore => 'Carregando mais…';

  @override
  String get auditDecisionRecorded => 'Registrado';

  @override
  String get auditDecisionAllowed => 'Permitido';

  @override
  String get auditDecisionDenied => 'Negado';

  @override
  String get auditResolvedAuto => 'Decidido automaticamente';

  @override
  String get auditResolvedByRule => 'Decidido por uma regra';

  @override
  String get auditResolvedByPerson => 'Decidido por alguém';

  @override
  String auditResolvedByNamed(String who) {
    return 'Decidido por $who';
  }

  @override
  String auditResolvedFrom(String place) {
    return 'De $place';
  }

  @override
  String auditResolvedByNamedFrom(String who, String place) {
    return 'Decidido por $who, de $place';
  }

  @override
  String agentScreenOpen(String agent) {
    return '$agent';
  }

  @override
  String agentScreenTitle(String agent) {
    return '$agent';
  }

  @override
  String get agentScreenEmptyTitle => 'Nada aqui ainda';

  @override
  String get agentScreenEmptyBody => 'Esta instalação não tem nada próprio para mostrar aqui.';

  @override
  String get enginesClaudeUsageTitle => 'Uso';

  @override
  String get enginesClaudeUsageLoading => 'Lendo o uso da conta';

  @override
  String get enginesClaudeUsageEmptyTitle => 'Nenhuma leitura ainda';

  @override
  String get enginesClaudeUsageEmptyBody =>
      'Este backend ainda não viu uma leitura de limite de uso desde que começou. Abra uma sessão, e as janelas aparecem aqui assim que o CLI informar uma.';

  @override
  String get enginesClaudeUsageStatusAllowed => 'OK';

  @override
  String get enginesClaudeUsageStatusAllowedWarning => 'Perto do limite';

  @override
  String get enginesClaudeUsageStatusRejected => 'No limite';

  @override
  String get enginesClaudeUsageNoReading => 'sem leitura';

  @override
  String enginesClaudeUsageResetsAt(String when) {
    return 'Reinicia $when';
  }

  @override
  String enginesClaudeUsageSeenAt(String when) {
    return 'Visto $when';
  }

  @override
  String get enginesClaudeUsageWindowFiveHour => 'Sessão (5 h)';

  @override
  String get enginesClaudeUsageWindowSevenDay => 'Semanal (7 dias)';

  @override
  String get enginesClaudeUsageWindowSevenDayOpus => 'Semanal — Opus';

  @override
  String get enginesClaudeUsageWindowSevenDaySonnet => 'Semanal — Sonnet';

  @override
  String get enginesClaudeUsageWindowSevenDayOverageIncluded => 'Semanal — excedente incluído';

  @override
  String get enginesClaudeUsageWindowSevenDayOauthApps => 'Semanal — apps conectados';

  @override
  String get enginesClaudeUsageWindowOverage => 'Excedente';

  @override
  String get commonErrorCopyTrace => 'Copiar o id do rastreio';

  @override
  String get commonErrorSeeInLogs => 'Ver nos logs';

  @override
  String get commonErrorTraceCopied => 'Id do rastreio copiado.';

  @override
  String diagnosticsCheckAllowlist(String roots) {
    return 'A lista de pastas permitidas é legível, e as $roots pastas dela existem.';
  }

  @override
  String get diagnosticsCheckAudit => 'A trilha de auditoria está dentro da janela de retenção.';

  @override
  String get diagnosticsCheckAuditFailed =>
      'A última poda da trilha de auditoria para a janela de retenção falhou.';

  @override
  String get diagnosticsCheckAuditOff =>
      'O job de retenção da trilha de auditoria está desligado: só o pnpm db purge a poda.';

  @override
  String get diagnosticsCheckAuditPending =>
      'A trilha de auditoria ainda não foi podada desde que o backend iniciou. Isso roda um minuto depois do início, e depois no seu intervalo.';

  @override
  String get diagnosticsCheckDatabase => 'O backend alcança o banco de dados.';

  @override
  String diagnosticsCheckDisk(String freeMegabytes) {
    return '$freeMegabytes MB livres onde o backend guarda seus arquivos.';
  }

  @override
  String diagnosticsCheckEngine(String agent, String version) {
    return '$agent $version está instalado e com login.';
  }

  @override
  String diagnosticsCheckEngineLoginUnknown(String agent, String version) {
    return '$agent $version está instalado. Se tem login só se sabe quando uma sessão, ou o teste de conexão, pergunta.';
  }

  @override
  String diagnosticsCheckEngineUnavailable(String agent) {
    return '$agent está indisponível nesta instalação.';
  }

  @override
  String diagnosticsCheckGateway(String connections) {
    return '$connections conexões abertas com o backend.';
  }

  @override
  String get diagnosticsCheckHelpAllowlist =>
      'Se o arquivo de pastas permitidas é legível, e se cada pasta ainda existe. Uma pasta que sumiu não pode ser aberta. Falhando: corrija o arquivo (RC_WORKSPACE_ALLOWLIST_FILE). Aviso: crie a pasta, ou tire-a do arquivo. Só as suas pastas são nomeadas para você.';

  @override
  String get diagnosticsCheckHelpAudit =>
      'Se a trilha de auditoria está sendo podada para a janela de retenção. Uma falha é aviso: quem opera a encontra nos logs.';

  @override
  String get diagnosticsCheckHelpDatabase =>
      'Se o backend alcança o PostgreSQL. Sem ele nada é salvo e ninguém entra num aparelho. Falhando: suba o banco, confira o DATABASE_URL e verifique de novo.';

  @override
  String get diagnosticsCheckHelpDisk =>
      'O espaço livre onde o backend guarda seus arquivos — os snapshots que tornam o desfazer possível. Baixo: salvar um arquivo ou desfazer uma mudança pode falhar; libere espaço nesse disco.';

  @override
  String get diagnosticsCheckHelpEngine =>
      'Para cada agente que esta instalação usa: se está instalado e roda, a versão, e se tem login. Falhando: o item diz como instalá-lo ou fazer login nele, na máquina.';

  @override
  String get diagnosticsCheckHelpGateway =>
      'Quantas conexões ao vivo — navegadores e celulares — o backend tem abertas. Só informativo.';

  @override
  String get diagnosticsCheckHelpIdentity =>
      'Se o backend alcança o provedor de login. Sem ele, um login novo e uma renovação falham. Falhando: confira se o provedor está rodando e é alcançável a partir da máquina (OIDC_ISSUER).';

  @override
  String get diagnosticsCheckHelpLogBuffer =>
      'Quanto do log do backend é guardado em memória para a tela de Logs, e se as linhas antigas saem rápido demais. Aviso: aumente o RC_LOG_BUFFER_BYTES, ou volte o nível do log.';

  @override
  String get diagnosticsCheckHelpLogLevel =>
      'O nível em que o backend loga, contra o configurado. Um nível elevado fica até alguém voltá-lo ou o backend reiniciar; passado o limiar vira aviso — volte-o pela tela de Logs se ninguém está investigando nada.';

  @override
  String get diagnosticsCheckHelpMigrations =>
      'Se o banco tem exatamente as mudanças que este backend conhece. Faltando: reinicie o backend, que as aplica ao iniciar. Mudanças que ele não conhece: o banco é mais novo que o backend — atualize o backend.';

  @override
  String get diagnosticsCheckHelpProcess =>
      'Se o backend roda bem: a versão dele, a do Node, há quanto tempo está no ar, a memória e o atraso do event loop. Importa porque todo o resto depende dele. Aviso: está lento ou quase sem memória — feche sessões que não usa mais, e reinicie-o se continuar assim.';

  @override
  String get diagnosticsCheckHelpMail =>
      'Se o servidor SMTP por onde os workflows mandam email está definido, e o arquivo da senha se lê. Esta verificação nunca conecta ao servidor; o email de teste em Configurações conecta.';

  @override
  String get diagnosticsCheckHelpPush =>
      'Se a credencial que envia notificações aos celulares está configurada. Sem ela, o celular não é avisado de que uma sessão espera uma aprovação; o resto funciona.';

  @override
  String get diagnosticsCheckHelpSessions =>
      'Quantas sessões rodam, contra o máximo que esta máquina comporta — um número que vem da memória dela. No limite, uma sessão nova é recusada: feche uma que não usa mais.';

  @override
  String get diagnosticsCheckHelpTerminals =>
      'Quantos terminais estão abertos, contra o máximo que esta instalação permite. Ausente quando o terminal está desligado.';

  @override
  String get diagnosticsCheckHelpWatchers =>
      'Quantas pastas estão sendo observadas para mudanças no disco, para os exploradores abertos. Só informativo.';

  @override
  String get diagnosticsCheckIdentity => 'O provedor de login responde.';

  @override
  String diagnosticsCheckLogBuffer(String minutes) {
    return 'A memória do log do backend guarda os últimos $minutes minutos.';
  }

  @override
  String diagnosticsCheckLogBufferFailures(String failures) {
    return '$failures linhas não puderam ser guardadas na memória do log. A saída do próprio backend ainda as tem.';
  }

  @override
  String get diagnosticsCheckLogBufferOff =>
      'O backend não guarda log em memória: RC_LOG_BUFFER_BYTES é 0.';

  @override
  String diagnosticsCheckLogLevel(String level) {
    return 'O backend loga no nível configurado, $level.';
  }

  @override
  String diagnosticsCheckLogLevelRaised(String level, String configured, String minutes) {
    return 'O backend loga em $level, acima do $configured configurado, há $minutes minutos.';
  }

  @override
  String diagnosticsCheckMigrations(String count) {
    return 'O banco tem todas as mudanças que este backend conhece ($count).';
  }

  @override
  String diagnosticsCheckProcess(String version, String node) {
    return 'O backend está rodando — versão $version, no Node $node.';
  }

  @override
  String get diagnosticsCheckProcessStrained =>
      'O backend está sob esforço: o event loop responde com atraso, ou a memória está quase cheia.';

  @override
  String get diagnosticsCheckMailOff =>
      'O email não está configurado: os workflows não mandam email. Todo o resto funciona.';

  @override
  String get diagnosticsCheckMail => 'O email está configurado, e o arquivo da senha se lê.';

  @override
  String get diagnosticsCheckPush => 'As notificações para celular estão configuradas.';

  @override
  String diagnosticsCheckSessions(String live, String limit) {
    return '$live de $limit sessões em uso.';
  }

  @override
  String diagnosticsCheckTerminals(String count, String limit) {
    return '$count de $limit terminais abertos.';
  }

  @override
  String diagnosticsCheckTerminalsAtLimit(String limit) {
    return 'Todos os terminais que esta instalação permite estão abertos ($limit).';
  }

  @override
  String get diagnosticsCheckTitleAllowlist => 'Pastas permitidas';

  @override
  String get diagnosticsCheckTitleAudit => 'Retenção da trilha de auditoria';

  @override
  String get diagnosticsCheckTitleDatabase => 'Banco de dados';

  @override
  String get diagnosticsCheckTitleDisk => 'Espaço em disco';

  @override
  String diagnosticsCheckTitleEngine(String agent) {
    return '$agent';
  }

  @override
  String get diagnosticsCheckTitleGateway => 'Conexões ao vivo';

  @override
  String get diagnosticsCheckTitleIdentity => 'Provedor de login';

  @override
  String get diagnosticsCheckTitleLogBuffer => 'Memória do log';

  @override
  String get diagnosticsCheckTitleLogLevel => 'Nível do log';

  @override
  String get diagnosticsCheckTitleMigrations => 'Mudanças do banco';

  @override
  String get diagnosticsCheckTitleProcess => 'O processo do backend';

  @override
  String get diagnosticsCheckTitleMail => 'Email';

  @override
  String get diagnosticsCheckTitlePush => 'Notificações no celular';

  @override
  String get diagnosticsCheckTitleSessions => 'Sessões';

  @override
  String get diagnosticsCheckTitleTerminals => 'Terminais';

  @override
  String diagnosticsCheckTitleUnknown(String id) {
    return 'Verificação $id';
  }

  @override
  String get diagnosticsCheckTitleWatchers => 'Pastas observadas';

  @override
  String diagnosticsCheckWatchers(String count) {
    return '$count pastas observadas para mudanças.';
  }

  @override
  String get diagnosticsDeviceAppVersion => 'Versão do app';

  @override
  String get diagnosticsDeviceBackendVersion => 'Versão do backend';

  @override
  String get diagnosticsDeviceClock => 'Relógio do servidor';

  @override
  String diagnosticsDeviceClockOffset(String ms) {
    return '$ms ms do relógio deste aparelho';
  }

  @override
  String get diagnosticsDeviceConnectedSince => 'Conectado desde';

  @override
  String get diagnosticsDeviceLanguage => 'Idioma';

  @override
  String get diagnosticsDeviceLastGap => 'Último replay com lacuna';

  @override
  String get diagnosticsDeviceLimits => 'Limites anunciados pelo servidor';

  @override
  String diagnosticsDeviceLimitsValue(String frames, String sessions, String bytes, String replay) {
    return '$frames frames por segundo · $sessions sessões · $bytes bytes por frame · replay de $replay';
  }

  @override
  String get diagnosticsDeviceNever => 'nunca';

  @override
  String get diagnosticsDeviceNotAnnounced => 'ainda não anunciados';

  @override
  String get diagnosticsDeviceOpenDiagnostics => 'Diagnóstico deste aparelho — o debug dele';

  @override
  String get diagnosticsDeviceProtocol => 'Protocolo';

  @override
  String get diagnosticsDevicePurpose =>
      'O que este lado sabe de si e da sua conexão — leia para quem estiver ajudando você.';

  @override
  String get diagnosticsDeviceReconnections => 'Reconexões';

  @override
  String get diagnosticsDeviceStatus => 'Estado da conexão';

  @override
  String get diagnosticsDeviceTitle => 'Este aparelho';

  @override
  String get diagnosticsDeviceUnknown => 'ainda não se sabe';

  @override
  String diagnosticsErrorFollowLimit(String limit) {
    return 'O log está sendo acompanhado por telas demais agora (no máximo $limit). A lista continua legível, mas não vai se atualizar sozinha.';
  }

  @override
  String get diagnosticsErrorInvalidCursor =>
      'Esta posição do log não pôde ser lida. Recarregue os logs.';

  @override
  String get diagnosticsErrorOperatorRequired =>
      'Só quem opera esta instalação pode fazer isso. Os operadores são declarados na configuração do backend.';

  @override
  String get diagnosticsErrorTrailUnavailable =>
      'A trilha de auditoria está indisponível, então isto não foi feito. Tente de novo em instantes.';

  @override
  String get diagnosticsFixAllowlistInvalid =>
      'Corrija o arquivo de pastas liberadas (RC_WORKSPACE_ALLOWLIST_FILE) e verifique de novo.';

  @override
  String get diagnosticsFixAllowlistRootMissing =>
      'Crie a pasta, ou tire-a do arquivo de pastas liberadas.';

  @override
  String get diagnosticsFixCheckCrashed =>
      'Verifique de novo. Quem opera a instalação encontra o erro nos logs.';

  @override
  String get diagnosticsFixCheckTimeout =>
      'Verifique de novo. Se continuar estourando o tempo, quem opera a instalação encontra isso nos logs.';

  @override
  String get diagnosticsFixDatabaseUnreachable =>
      'Confira se o PostgreSQL está rodando e se o DATABASE_URL aponta para ele, e verifique de novo.';

  @override
  String get diagnosticsFixDiskLow =>
      'Libere espaço nesse disco. Salvar um arquivo ou desfazer uma mudança pode falhar até lá.';

  @override
  String get diagnosticsFixIdentityUnreachable =>
      'Confira se o provedor de login está rodando e é alcançável a partir desta máquina (OIDC_ISSUER).';

  @override
  String get diagnosticsFixLogBufferEvicting =>
      'Aumente o RC_LOG_BUFFER_BYTES, ou volte o nível do backend ao configurado.';

  @override
  String get diagnosticsFixLogLevelElevated =>
      'Se ninguém está investigando nada, volte o nível pela tela de Logs. Ele também volta quando o backend reinicia.';

  @override
  String get diagnosticsFixMigrationsAhead =>
      'Atualize o backend para a versão que escreveu essas mudanças.';

  @override
  String get diagnosticsFixMigrationsPending =>
      'Reinicie o backend: ele aplica o que falta ao subir.';

  @override
  String get diagnosticsFixMailPasswordUnreadable =>
      'Ponha a senha no arquivo que RC_MAIL_SMTP_PASSWORD_FILE indica, legível pelo backend. Todo email falha até ele se ler.';

  @override
  String get diagnosticsFixPushUnconfigured =>
      'Configure a credencial de push (RC_PUSH_CREDENTIALS_FILE) e reinicie o backend. O resto funciona sem ela.';

  @override
  String get diagnosticsFixSessionsAtLimit =>
      'Feche uma sessão de que não precisa mais. O teto vem da memória da máquina.';

  @override
  String get diagnosticsHealthAllWell => 'Tudo certo';

  @override
  String get diagnosticsHealthCategoryAccess => 'Acesso';

  @override
  String get diagnosticsHealthCategoryDatabase => 'Banco de dados';

  @override
  String get diagnosticsHealthCategoryMobile => 'Celular';

  @override
  String get diagnosticsHealthCategoryResources => 'Recursos';

  @override
  String get diagnosticsHealthCategoryServer => 'Servidor';

  @override
  String get diagnosticsHealthCheckAgain => 'Verificar de novo';

  @override
  String diagnosticsHealthCheckedAt(String time) {
    return 'Verificado às $time';
  }

  @override
  String diagnosticsHealthCheckedAtCached(String time) {
    return 'Verificado às $time — o backend guarda uma verificação por 30 segundos';
  }

  @override
  String get diagnosticsHealthChecking => 'Verificando…';

  @override
  String diagnosticsHealthCheckOne(String name) {
    return 'Verificar só “$name” de novo';
  }

  @override
  String get diagnosticsHealthHelpOpen => 'Ajuda da tela de saúde';

  @override
  String get diagnosticsHealthLoading => 'Verificando a instalação';

  @override
  String get diagnosticsHealthNoText =>
      'Esta versão do app não sabe mostrar o que este item diz. O id e o estado dele estão acima.';

  @override
  String get diagnosticsHealthNotYet => 'Ainda não verificado';

  @override
  String diagnosticsHealthProblems(String count) {
    return 'Problemas encontrados: $count';
  }

  @override
  String get diagnosticsHealthPurpose =>
      'Se a instalação está bem — e se este navegador a alcança, e com que rapidez.';

  @override
  String diagnosticsHealthRateLimited(String seconds) {
    return 'Verificado vezes demais. Tente de novo em $seconds segundos.';
  }

  @override
  String get diagnosticsHealthSeeLogs => 'Ver esta verificação nos logs';

  @override
  String get diagnosticsHealthStatusFail => 'Falhando';

  @override
  String get diagnosticsHealthStatusOk => 'OK';

  @override
  String get diagnosticsHealthStatusSkipped => 'Não verificado';

  @override
  String get diagnosticsHealthStatusTimeout => 'Sem resposta';

  @override
  String get diagnosticsHealthStatusUnknown => 'Desconhecido';

  @override
  String get diagnosticsHealthStatusWarn => 'Aviso';

  @override
  String get diagnosticsHealthSummaryLabel => 'Resumo da saúde';

  @override
  String get diagnosticsHealthTitle => 'Saúde';

  @override
  String get diagnosticsHealthUnreachable =>
      'O backend não responde. Esta tela continua tentando sozinha, esperando um pouco mais a cada vez.';

  @override
  String diagnosticsHealthUnreachableLast(String time) {
    return 'O backend não responde. Abaixo está a última verificação que chegou, às $time; esta tela continua tentando sozinha, esperando um pouco mais a cada vez.';
  }

  @override
  String get diagnosticsHealthWhatToDo => 'O que fazer:';

  @override
  String get diagnosticsHelpAnyAgent => 'Cada agente';

  @override
  String get diagnosticsHelpDeviceBody =>
      'As versões deste app e do backend, o protocolo, desde quando a conexão está de pé e quantas vezes voltou, o último replay que veio com buraco, os limites que o servidor anunciou e a diferença entre o relógio dele e o deste aparelho. Em “Diagnóstico deste aparelho” se liga o debug do próprio app — ele volta ao nível do build quando você sai daquela tela.';

  @override
  String get diagnosticsHelpDeviceHeading => 'Este aparelho';

  @override
  String get diagnosticsHelpDoctorBody =>
      'Esta tela verifica a instalação que está rodando. Para verificar um ambiente de desenvolvimento — Node, pnpm, Docker, as ferramentas — rode pnpm doctor num terminal do repositório.';

  @override
  String get diagnosticsHelpDoctorHeading => 'O ambiente de desenvolvimento';

  @override
  String get diagnosticsHelpNotRecorded =>
      'Nada aqui lê suas conversas ou arquivos. Quem não opera a instalação não vê o que revela a máquina — pastas de outras pessoas, o processo, sessões de outras pessoas, os detalhes do provedor de login. Uma ida e volta é contada no servidor, e nada mais é guardado.';

  @override
  String get diagnosticsHelpNotRecordedHeading => 'O que esta tela não vê';

  @override
  String get diagnosticsHelpOperatorBody =>
      'Quem opera a instalação (RC_OPERATOR_SUBS) vê também os detalhes que revelam a máquina, o “ver esta verificação nos logs” com as linhas da execução, o teste de ponta a ponta de um agente, e os últimos avisos do backend no relatório.';

  @override
  String get diagnosticsHelpOperatorHeading => 'O que quem opera vê a mais';

  @override
  String get diagnosticsHelpPublicBody =>
      'O GET /health público é para os scripts que sobem o backend: diz só se ele está no ar e alcança o banco, para qualquer um, sem login. Esta tela é o relatório detalhado, para quem entrou, filtrado por papel — ela nunca vira pública.';

  @override
  String get diagnosticsHelpPublicHeading => 'Esta tela e o GET /health';

  @override
  String get diagnosticsHelpReportBodyApp =>
      '“Compartilhar como texto” entrega as versões e cada item ao compartilhamento do sistema em markdown; “Compartilhar como JSON” entrega o mesmo como arquivo. Segredos são removidos pela forma antes de qualquer coisa sair do aparelho, uma pasta que não é sua nunca chegou a ele, e as linhas do log do backend só vão no relatório de quem opera a instalação.';

  @override
  String get diagnosticsHelpReportHeading => 'O relatório de diagnóstico';

  @override
  String get diagnosticsHelpStates =>
      'Cada verificação está OK, Aviso (funciona, mas pede atenção), Falhando (não funciona), Sem resposta (não respondeu a tempo), Não verificado ou Desconhecido. O resumo conta avisos e falhas, e os itens com problema vêm primeiro, com a explicação e o que fazer. A tela verifica de novo a cada minuto enquanto está visível; quando o backend não responde, ela diz, mantém a última verificação que chegou, e tenta de novo um pouco mais tarde a cada vez.';

  @override
  String get diagnosticsHelpStatesHeading => 'O que cada estado quer dizer';

  @override
  String get diagnosticsHelpWhat =>
      'Se a instalação está bem agora, item por item — o backend, o banco, cada agente, o acesso, os celulares e os recursos —, e o que fazer quando um item não está. Abaixo das verificações: a ida e volta por todas as camadas, este navegador e sua conexão, e um relatório para anexar a um pedido de ajuda.';

  @override
  String get diagnosticsLogsAllModules => 'Todos os módulos';

  @override
  String get diagnosticsLogsAllOps => 'Todas as operações';

  @override
  String get diagnosticsLogsAnyLevel => 'Qualquer nível';

  @override
  String get diagnosticsLogsApplyFilters => 'Aplicar';

  @override
  String get diagnosticsLogsBackendLevel => 'O nível do backend';

  @override
  String diagnosticsLogsCapped(String count) {
    return 'Esta vista guarda as últimas $count linhas; “Linhas mais antigas” as lê de novo.';
  }

  @override
  String diagnosticsLogsChipSession(String value) {
    return 'Sessão $value';
  }

  @override
  String diagnosticsLogsChipTrace(String value) {
    return 'Rastreio $value';
  }

  @override
  String diagnosticsLogsChipUser(String value) {
    return 'Usuário $value';
  }

  @override
  String get diagnosticsLogsClearFilters => 'Limpar filtros';

  @override
  String diagnosticsLogsCopyValue(String path) {
    return 'Copiar o valor de $path';
  }

  @override
  String get diagnosticsLogsDisabledBody =>
      'Esta instalação não guarda linha nenhuma na memória: RC_LOG_BUFFER_BYTES é 0. A saída do backend continua com todas as linhas; ponha acima de 0 e reinicie para lê-las aqui.';

  @override
  String get diagnosticsLogsDisabledTitle => 'O buffer de linhas está desligado nesta instalação';

  @override
  String diagnosticsLogsDividerDisabled(String at) {
    return '$at — o buffer foi desligado; nada mais chega';
  }

  @override
  String diagnosticsLogsDividerGap(String at, String count) {
    return '$at — linhas que saíram do buffer antes de serem enviadas: $count';
  }

  @override
  String diagnosticsLogsDividerRestarted(String at) {
    return '$at — o backend reiniciou; as linhas de antes estão só na saída dele';
  }

  @override
  String diagnosticsLogsDuration(String ms) {
    return '$ms ms';
  }

  @override
  String get diagnosticsLogsEmptyBody =>
      'Alargue o período, tire um filtro — ou eleve o nível do backend para debug: o que ele não registra nunca está aqui.';

  @override
  String get diagnosticsLogsEmptyTitle => 'Nenhuma linha casa com esta vista';

  @override
  String diagnosticsLogsEngineOps(String agent) {
    return 'Todas as operações de $agent';
  }

  @override
  String diagnosticsLogsEvicted(String count) {
    return 'Linhas que saíram por falta de espaço: $count';
  }

  @override
  String get diagnosticsLogsExport => 'Exportar';

  @override
  String diagnosticsLogsFacetOption(String value, String count) {
    return '$value ($count)';
  }

  @override
  String get diagnosticsLogsFilters => 'Filtros';

  @override
  String get diagnosticsLogsFollow => 'Seguir ao vivo';

  @override
  String get diagnosticsLogsFollowOff => 'Parar de seguir';

  @override
  String get diagnosticsLogsHelpBufferBody =>
      'As linhas daqui ficam na memória do backend desde que ele subiu pela última vez, até um teto: cheio, as mais antigas saem primeiro — um erro fica mais tempo que uma linha de debug. Um reinício o esvazia. O registro durável é a própria saída do backend, onde a instalação a guardar. Uma linha maior que o teto por linha é cortada, e uma que não é JSON fica como texto.';

  @override
  String get diagnosticsLogsHelpBufferHeading => 'O que fica guardado, e por quanto tempo';

  @override
  String get diagnosticsLogsHelpClientsBody =>
      'Esta tela mostra só as linhas do backend. O log deste navegador e o do app ficam em cada um, no console deles. O que liga os dois lados é o id de rastreio: um erro o mostra, e aqui ele encontra o lado do backend do mesmo clique.';

  @override
  String get diagnosticsLogsHelpClientsHeading => 'Por que o web e o app não aparecem aqui';

  @override
  String get diagnosticsLogsHelpDeviceBody =>
      'Esta tela mostra o log do backend, nunca o deste app. O log do app fica neste aparelho; o debug dele se liga em “Diagnóstico deste aparelho”, alcançado por “Este aparelho” na tela de Saúde, e volta ao nível do build quando você sai de lá.';

  @override
  String get diagnosticsLogsHelpDeviceHeading => 'O debug deste aparelho';

  @override
  String get diagnosticsLogsHelpExportBody =>
      '“Exportar” baixa as linhas desta vista como linhas de JSON — o mesmo arquivo, a mesma redação e a mesma entrada na trilha de auditoria do web — e abre o compartilhamento do sistema. Não há link para copiar no app: uma vista do app não tem endereço que outro aparelho abra.';

  @override
  String get diagnosticsLogsHelpExportHeading => 'Exportar';

  @override
  String get diagnosticsLogsHelpLevelsBody =>
      'trace e debug dizem cada passo e cada entrada e saída — o que se eleva para reproduzir um problema, e se volta depois; info diz o que aconteceu; warn, algo que deu errado e foi tratado; error e fatal, o que falhou. O backend só guarda o que o nível dele deixa passar: uma vista vazia em info pode estar cheia em debug.';

  @override
  String get diagnosticsLogsHelpLevelsHeading => 'Os níveis, e quando usar debug';

  @override
  String get diagnosticsLogsHelpNotRecorded =>
      'Segredos são removidos antes de uma linha sair do backend — pelo nome e pela forma —, e o que foi removido nunca volta. Ler o log não escreve no log as linhas que leu.';

  @override
  String get diagnosticsLogsHelpOpen => 'Ajuda da tela de logs';

  @override
  String get diagnosticsLogsHelpOperatorHeading => 'Quem vê o quê';

  @override
  String get diagnosticsLogsHelpRedactionBody =>
      'Antes de uma linha sair do backend, tokens, senhas e chaves viram [REDACTED] — pelo nome do campo e pela forma do texto. O que foi removido nunca volta: não fica guardado em lugar nenhum, e não há como revelá-lo. Buscá-lo não acha nada.';

  @override
  String get diagnosticsLogsHelpRedactionHeading => 'O que a redação remove';

  @override
  String get diagnosticsLogsHelpStates =>
      'Só quem opera esta instalação lê estas linhas, porque elas carregam o que todo usuário mandou; os demais recebem o porquê. As linhas são as guardadas desde que o backend subiu pela última vez, até um teto — as mais antigas estão só na saída do próprio backend. Um filtro do link que não pôde ser lido fica de fora, e a tela diz qual.';

  @override
  String diagnosticsLogsHelpTraceBody(String agent) {
    return 'Um id de rastreio nasce no clique, viaja com a requisição por todas as camadas — a borda, os casos de uso, o banco, $agent — e é escrito em cada linha dela. Abrir um rastreio mostra essa cadeia, com quanto tempo cada passo levou, o passo ainda pendurado e os erros. De um erro em qualquer lugar do app, “Ver nos logs” o abre.';
  }

  @override
  String get diagnosticsLogsHelpTraceHeading => 'Seguir uma falha pelo rastreio';

  @override
  String get diagnosticsLogsHelpWhat =>
      'O log do próprio backend, lido de volta da memória dele: o que recebeu, o que respondeu e o que deu errado, linha a linha. O log deste navegador e o do app ficam em cada um deles — o id de rastreio que um erro mostra é o que leva de um ao outro.';

  @override
  String diagnosticsLogsLevelChanged(String ago, String who) {
    return 'Elevado $ago por $who.';
  }

  @override
  String get diagnosticsLogsLevelNoDeadline =>
      'Não há prazo: o nível fica até alguém voltar ou o backend reiniciar.';

  @override
  String diagnosticsLogsLevelNow(String current, String configured) {
    return 'Agora $current — configurado $configured.';
  }

  @override
  String get diagnosticsLogsListLabel => 'Linhas do log do backend';

  @override
  String get diagnosticsLogsLoading => 'Lendo o log do backend';

  @override
  String get diagnosticsLogsMarkRedacted => '[REDACTED]';

  @override
  String get diagnosticsLogsMarkRedactedTip => 'Removido pela redação — não é recuperável';

  @override
  String get diagnosticsLogsMarkTruncated => 'cortada';

  @override
  String get diagnosticsLogsMarkTruncatedTip =>
      'A linha passava do que o buffer guarda por linha e foi cortada — a saída do backend a tem inteira';

  @override
  String get diagnosticsLogsMarkUnparsed => 'não é JSON';

  @override
  String get diagnosticsLogsMarkUnparsedTip =>
      'A linha não era JSON: fica guardada como texto, com a hora em que chegou';

  @override
  String get diagnosticsLogsMenuCopyLine => 'Copiar a linha';

  @override
  String get diagnosticsLogsMenuOpenTrace => 'Abrir a cadeia do rastreio';

  @override
  String get diagnosticsLogsMinLevel => 'Nível mínimo';

  @override
  String get diagnosticsLogsModule => 'Módulo';

  @override
  String diagnosticsLogsNewLines(String count) {
    return 'Linhas novas: $count';
  }

  @override
  String get diagnosticsLogsNoOperatorDeclared =>
      'Ninguém opera esta instalação ainda: os operadores são declarados na configuração do backend, em RC_OPERATOR_SUBS.';

  @override
  String get diagnosticsLogsNotOperatorAsk =>
      'Peça a quem a opera — e entregue o id de rastreio que um erro mostrar.';

  @override
  String get diagnosticsLogsNotOperatorTitle => 'O log do backend é de quem opera esta instalação';

  @override
  String get diagnosticsLogsNotOperatorWhy =>
      'As linhas dele carregam o que todo usuário mandou — prompts, inputs de ferramentas, caminhos. Mostrá-las a todos faria desta tela o vazamento que a redação existe para impedir.';

  @override
  String get diagnosticsLogsOlder => 'Linhas mais antigas';

  @override
  String get diagnosticsLogsOnlyLevels => 'Só estes níveis';

  @override
  String get diagnosticsLogsOp => 'Operação';

  @override
  String get diagnosticsLogsPeriod => 'Período';

  @override
  String get diagnosticsLogsPeriodLast15m => 'Últimos 15 min';

  @override
  String get diagnosticsLogsPeriodLastHour => 'Última hora';

  @override
  String get diagnosticsLogsPeriodSinceRestart => 'Desde o reinício';

  @override
  String diagnosticsLogsRedactedCount(String count) {
    return 'Valores removidos pela redação: $count';
  }

  @override
  String diagnosticsLogsRemoveChip(String value) {
    return 'Tirar $value do filtro';
  }

  @override
  String diagnosticsLogsRevertLevel(String level) {
    return 'Voltar ao configurado ($level)';
  }

  @override
  String get diagnosticsLogsSetLevel => 'Definir o nível';

  @override
  String diagnosticsLogsSince(String time) {
    return 'Guardadas desde que o backend subiu, às $time';
  }

  @override
  String get diagnosticsLogsTailEnded => 'O seguir acabou: o buffer está desligado.';

  @override
  String get diagnosticsLogsTailInterrupted => 'A conexão caiu — volta a seguir quando ela voltar.';

  @override
  String get diagnosticsLogsTailLive => 'Seguindo ao vivo.';

  @override
  String get diagnosticsLogsTailStarting => 'Começando a seguir…';

  @override
  String get diagnosticsLogsTerms => 'Busca';

  @override
  String get diagnosticsLogsTermsHint =>
      'Palavras separadas por espaço; !palavra tira as linhas que a têm.';

  @override
  String get diagnosticsLogsTitle => 'Logs';

  @override
  String diagnosticsLogsTrimmed(String count) {
    return 'Linhas mais antigas que saíram desta vista: $count';
  }

  @override
  String get diagnosticsNavLabel => 'Logs e diagnóstico';

  @override
  String get diagnosticsNavLogs => 'Logs';

  @override
  String get diagnosticsPingAction => 'Enviar ping';

  @override
  String get diagnosticsPingDescription =>
      'Um comando por todas as camadas — o gateway, o caso de uso, a regra, o banco — e de volta como evento.';

  @override
  String get diagnosticsPingEmpty =>
      'Envie um ping para ver a cadeia inteira responder, e quanto ela demora.';

  @override
  String get diagnosticsPingEmptyTitle => 'Nenhuma ida e volta ainda';

  @override
  String get diagnosticsPingOffline =>
      'A conexão caiu, então um ping não sai. Reconecte abaixo, ou espere que ela volte sozinha.';

  @override
  String get diagnosticsPingPending => 'Esperando a resposta…';

  @override
  String diagnosticsPingResult(String count, String at) {
    return 'Pong $count às $at';
  }

  @override
  String diagnosticsPingRoundTrip(String ms) {
    return '$ms ms de ida e volta';
  }

  @override
  String get diagnosticsPingTitle => 'Ida e volta';

  @override
  String diagnosticsReasonAgentNotAuthenticated(String agent) {
    return '$agent não está com login feito nesta máquina.';
  }

  @override
  String diagnosticsReasonAgentNotInstalled(String agent) {
    return '$agent não está instalado nesta máquina, ou não executa.';
  }

  @override
  String get diagnosticsReasonAllowlistInvalid =>
      'A lista de pastas que o backend pode abrir não pôde ser lida.';

  @override
  String get diagnosticsReasonAllowlistRootMissing =>
      'Uma pasta da lista de pastas liberadas não existe, ou não é uma pasta.';

  @override
  String get diagnosticsReasonCheckCrashed =>
      'Esta verificação falhou sozinha, antes de conseguir dizer qualquer coisa.';

  @override
  String get diagnosticsReasonCheckTimeout => 'Esta verificação não respondeu a tempo.';

  @override
  String get diagnosticsReasonDatabaseUnreachable => 'O backend não alcança o banco de dados.';

  @override
  String get diagnosticsReasonDiskLow =>
      'O disco onde o backend guarda os arquivos dele está quase cheio.';

  @override
  String get diagnosticsReasonIdentityUnreachable =>
      'O provedor de login não é alcançável a partir do backend.';

  @override
  String get diagnosticsReasonLogBufferEvicting =>
      'A memória que guarda o log do backend segura só uma janela curta: as linhas mais antigas saem dela depressa.';

  @override
  String get diagnosticsReasonLogLevelElevated =>
      'O backend está logando acima do nível configurado há muito tempo.';

  @override
  String get diagnosticsReasonMigrationsAhead =>
      'O banco tem mudanças que este backend não conhece: ele é mais novo que o backend.';

  @override
  String get diagnosticsReasonMigrationsPending =>
      'Faltam no banco mudanças de que este backend precisa.';

  @override
  String get diagnosticsReasonMailPasswordUnreadable =>
      'O arquivo da senha do servidor de email não existe ou não pode ser lido.';

  @override
  String get diagnosticsReasonPushUnconfigured =>
      'As notificações para celulares não estão configuradas.';

  @override
  String get diagnosticsReasonSessionsAtLimit =>
      'Todas as sessões que esta máquina comporta estão em uso.';

  @override
  String get diagnosticsReportChecks => 'Verificações';

  @override
  String diagnosticsReportGenerated(String at) {
    return 'Gerado em $at';
  }

  @override
  String get diagnosticsReportHeading => 'Relatório de diagnóstico';

  @override
  String get diagnosticsReportLines => 'Últimos avisos e erros do backend';

  @override
  String get diagnosticsReportNoLines =>
      'As linhas do log do backend só vão no relatório de quem opera a instalação.';

  @override
  String get diagnosticsReportPurpose =>
      'O que anexar a um pedido de ajuda no lugar de uma captura de tela: as versões e cada verificação, sem segredos.';

  @override
  String get diagnosticsReportShareJson => 'Compartilhar como JSON';

  @override
  String get diagnosticsReportShareText => 'Compartilhar como texto';

  @override
  String diagnosticsReportSummary(String status, String at) {
    return 'Saúde: $status, verificada em $at';
  }

  @override
  String get diagnosticsReportTitle => 'Relatório de diagnóstico';

  @override
  String diagnosticsReportVersionsApp(String app, String backend) {
    return 'App $app · backend $backend';
  }

  @override
  String get diagnosticsShareFailed => 'O sistema não conseguiu abrir o compartilhamento.';

  @override
  String diagnosticsStatusBackendLevel(String level) {
    return 'O backend registra em $level, acima do que foi configurado';
  }

  @override
  String get diagnosticsTraceBars => 'Operações da cadeia';

  @override
  String get diagnosticsTraceEmpty =>
      'O buffer não tem linha deste rastreio — ela pode ter saído por falta de espaço, ou ser de antes do último reinício.';

  @override
  String get diagnosticsTraceFilter => 'Filtrar a lista por este rastreio';

  @override
  String get diagnosticsTraceLayerApplication => 'Casos de uso';

  @override
  String get diagnosticsTraceLayerDatabase => 'Banco';

  @override
  String get diagnosticsTraceLayerEdge => 'HTTP e socket';

  @override
  String diagnosticsTraceLayerEngine(String agent) {
    return '$agent';
  }

  @override
  String get diagnosticsTraceLoading => 'Lendo a cadeia';

  @override
  String get diagnosticsTracePending => 'pendurada — ainda sem resposta';

  @override
  String diagnosticsTraceSummary(String ms, String errors, String pending) {
    return '$ms ms da primeira à última linha · erros: $errors · penduradas: $pending';
  }

  @override
  String get diagnosticsTraceTitle => 'A cadeia de um rastreio';

  @override
  String get enginesClaudeDiagnosticsInstallationTitle => 'Instalação do Claude Code';

  @override
  String get enginesClaudeDiagnosticsProbeAction => 'Rodar o teste';

  @override
  String get enginesClaudeDiagnosticsProbeCost =>
      'Envia uma frase fixa ao modelo e espera uma palavra de volta: gasta um pouco da cota da conta desta máquina. Só um roda por vez.';

  @override
  String enginesClaudeDiagnosticsProbeDetails(
    String model,
    String latency,
    String cost,
    String reason,
  ) {
    return 'Modelo: $model · $latency ms · US\$ $cost · $reason';
  }

  @override
  String get enginesClaudeDiagnosticsProbeFailed => 'O modelo não respondeu como esperado.';

  @override
  String get enginesClaudeDiagnosticsProbeHelp =>
      'As verificações desta tela nunca gastam nada. O teste de ponta a ponta do Claude Code gasta: ele envia um prompt mínimo de verdade, sem nenhuma ferramenta permitida, com as mesmas proteções de toda sessão, e gasta um pouco da cota da conta desta máquina. Por isso só quem opera a instalação pode rodá-lo, um por vez, nunca com frequência demais — e toda execução vai para a trilha de auditoria, com resultado e duração, nunca o texto.';

  @override
  String get enginesClaudeDiagnosticsProbeInProgress =>
      'Um teste do Claude Code já está rodando. Espere o resultado dele.';

  @override
  String get enginesClaudeDiagnosticsProbeKeep => 'Agora não';

  @override
  String get enginesClaudeDiagnosticsProbeNotLoggedIn =>
      'O Claude Code não tem login nesta máquina.';

  @override
  String get enginesClaudeDiagnosticsProbeOk => 'O modelo respondeu.';

  @override
  String get enginesClaudeDiagnosticsProbeRateLimited =>
      'O plano desta conta atingiu o limite de uso.';

  @override
  String get enginesClaudeDiagnosticsProbeRunning => 'Testando…';

  @override
  String get enginesClaudeDiagnosticsProbeTitle => 'Testar o Claude Code de ponta a ponta';

  @override
  String get enginesClaudeHealthFixInstall =>
      'Instale o Claude Code nesta máquina, para o usuário com que o backend roda, e verifique de novo.';

  @override
  String get enginesClaudeHealthFixLogin =>
      'Rode claude num terminal desta máquina, com o usuário com que o backend roda, e faça login. Depois verifique de novo.';

  @override
  String enginesClaudeHealthInstallation(String sdk, String cli) {
    return 'Claude Code: SDK $sdk, CLI $cli.';
  }

  @override
  String diagnosticsHealthDetails(String ms) {
    return 'Detalhes ($ms ms)';
  }

  @override
  String get diagnosticsLogsCopied => 'Copiado.';

  @override
  String get diagnosticsStatusBadgeBackend => 'O nível do backend está elevado';

  @override
  String get decisionsTitle => 'Decisões';

  @override
  String get decisionsMenuEntry => 'Decisões';

  @override
  String decisionsBadge(int count) {
    return '$count decisões esperando';
  }

  @override
  String get decisionsHelpOpen => 'O que é isto?';

  @override
  String decisionsHelpBody(String agent) {
    return 'A caixa de decisões reúne tudo o que espera por você: as perguntas, os planos e os pedidos de permissão de todas as sessões vivas, e as decisões que um trabalho abriu para você. Primeiro o que segura uma execução inteira, depois os pedidos das sessões pelo prazo mais curto, depois o que segura um item, depois o resto. Um pedido de uma sessão abre o card dele, na sessão; toda outra decisão se responde aqui, uma pergunta por vez. Uma notificação só diz que algo espera — nunca o que pergunta. O $agent segue quando você responde.';
  }

  @override
  String get decisionsLoading => 'Carregando as decisões…';

  @override
  String get decisionsEmptyTitle => 'Nada espera por você';

  @override
  String get decisionsEmptyBody =>
      'Quando uma sessão perguntar algo, mostrar um plano ou pedir permissão — ou um trabalho precisar da sua escolha — aparece aqui, em qualquer tela em que você estiver.';

  @override
  String get decisionsMissingTitle => 'Esta decisão não está aqui';

  @override
  String get decisionsMissingBody =>
      'Ela pode ter sido respondida ou retirada há muito tempo, ou o link está errado.';

  @override
  String decisionsGroupRun(int count) {
    return 'Segurando uma execução ($count)';
  }

  @override
  String decisionsGroupSession(int count) {
    return 'Sessões esperando você ($count)';
  }

  @override
  String decisionsGroupItem(int count) {
    return 'Segurando um item ($count)';
  }

  @override
  String decisionsGroupOther(int count) {
    return 'Outras decisões ($count)';
  }

  @override
  String get decisionsSourceQuestion => 'Uma pergunta de uma sessão';

  @override
  String get decisionsSourcePlan => 'Um plano de uma sessão';

  @override
  String get decisionsSourcePermission => 'Um pedido de permissão de uma sessão';

  @override
  String get decisionsCardRecommended => 'Recomendada';

  @override
  String decisionsCardWhy(String why, String confidence) {
    return 'Por quê: $why (confiança: $confidence)';
  }

  @override
  String decisionsCardSure(String confidence) {
    return 'Confiança: $confidence';
  }

  @override
  String get decisionsCardConfidenceLow => 'baixa';

  @override
  String get decisionsCardConfidenceMedium => 'média';

  @override
  String get decisionsCardConfidenceHigh => 'alta';

  @override
  String get decisionsCardOther => 'Outra resposta';

  @override
  String get decisionsCardText => 'Seu texto';

  @override
  String get decisionsCardConfirmYes => 'Sim';

  @override
  String get decisionsCardConfirmNo => 'Não';

  @override
  String get decisionsCardUnknownKind =>
      'Esta versão não sabe mostrar este tipo de pergunta. Responda de outra tela.';

  @override
  String get decisionsCardAnswer => 'Responder';

  @override
  String get decisionsCardAnswering => 'Respondendo…';

  @override
  String get decisionsCardOpenSession => 'Abrir a sessão';

  @override
  String decisionsCardProgress(int index, int count) {
    return 'Pergunta $index de $count';
  }

  @override
  String get decisionsCardNext => 'Próxima';

  @override
  String get decisionsCardBack => 'Voltar';

  @override
  String get decisionsCardReadOnly =>
      'Este celular não está aprovado para decidir. Aprove-o no navegador para responder daqui.';

  @override
  String get decisionsOutcomeByYou => 'Respondida por você.';

  @override
  String get decisionsOutcomeByYouOnWeb => 'Respondida por você, no navegador.';

  @override
  String get decisionsOutcomeByDeadline => 'Respondida pelo prazo, com a recomendação.';

  @override
  String get decisionsOutcomeGoneSuperseded => 'Retirada: não espera mais uma resposta.';

  @override
  String get decisionsOutcomeGoneCancelled => 'Cancelada: não espera mais uma resposta.';

  @override
  String get decisionsOutcomeGoneExpired => 'Vencida: o prazo passou sem resposta.';

  @override
  String get decisionErrorNotFound => 'Esta decisão não está mais aqui.';

  @override
  String get decisionErrorNotOwned => 'Esta decisão não é sua para responder.';

  @override
  String get decisionErrorAnswerInvalid =>
      'Essa resposta não serve para a pergunta. Confira cada uma e envie de novo.';

  @override
  String get decisionErrorAlreadyAnswered => 'Esta decisão já foi respondida.';

  @override
  String get decisionErrorGone => 'Esta decisão não espera mais uma resposta.';

  @override
  String get decisionErrorNotAnswerableHere => 'Este pedido se responde na sessão dele.';

  @override
  String get workflowErrorNotFound => 'Este workflow não existe.';

  @override
  String get workflowErrorRunForbidden => 'Essa execução é de outra pessoa.';

  @override
  String get workflowErrorImportMediaType =>
      'Isto não é um arquivo de workflow: envie um .yaml, ou um .zip deles.';

  @override
  String get workflowErrorRunNotFound => 'Esta execução não existe.';

  @override
  String get workflowErrorChanged => 'Outra versão deste workflow foi salva nesse meio-tempo.';

  @override
  String get workflowErrorInvalid => 'Esta versão tem erros e não pode ser ativada.';

  @override
  String get workflowErrorNotActive => 'Este workflow não está ativo.';

  @override
  String get workflowErrorAlreadyRunning =>
      'Este workflow já está rodando o máximo de vezes que ele permite.';

  @override
  String get workflowErrorHeldQueueFull =>
      'Os workflows estão pausados, e este já tem execuções demais esperando.';

  @override
  String get workflowErrorWatchLimit => 'Esta instalação não observa mais pastas.';

  @override
  String get workflowErrorActivationStale => 'Esta não é a versão que você revisou.';

  @override
  String get workflowErrorRunStateConflict =>
      'Esta execução não aceita isso no estado em que está agora.';

  @override
  String get workflowErrorRemediationStale => 'Este erro já foi tratado em outra tela.';

  @override
  String get workflowErrorImportUnsupported => 'Este arquivo não se lê como um workflow.';

  @override
  String diagnosticsCheckWorkflows(String active, String discarded, String parked) {
    return '$active execuções de workflow em curso, $parked delas estacionadas esperando uma pessoa; $discarded disparos recusados desde que o backend subiu.';
  }

  @override
  String get diagnosticsCheckTitleWorkflows => 'Execuções de workflow';

  @override
  String get diagnosticsCheckHelpWorkflows =>
      'Quantas execuções de workflow estão em curso — rodando, esperando, pausadas ou interrompidas — e quantos disparos foram recusados por um limite (a taxa, a profundidade, a concorrência) desde que o backend subiu. Só informativo: uma recusa é um limite fazendo o trabalho dele.';

  @override
  String get workflowsMenuEntry => 'Workflows';

  @override
  String get workflowsTitle => 'Workflows';

  @override
  String get workflowsHelpOpen => 'O que é isto?';

  @override
  String workflowsHelpBody(String agent) {
    return 'Um workflow é um texto que diz o que $agent faz, em que ordem e quando. Só a versão ativa dele executa. Aqui você vê cada workflow e o estado dele: ativo, inativo, inválido, ou com uma versão nova esperando revisão. Do celular você desliga um workflow, religa a versão que já esteve ativa, executa à mão e pausa ou retoma todos. Uma versão que nunca esteve ativa é lida e ativada no web, onde o texto e as mudanças dela podem ser revisados.';
  }

  @override
  String get workflowsLoading => 'Carregando workflows…';

  @override
  String get workflowsEmptyTitle => 'Nenhum workflow ainda';

  @override
  String get workflowsEmptyBody =>
      'Workflows são escritos e importados no web; quando houver um, ele aparece aqui.';

  @override
  String get workflowsRunsAction => 'Execuções';

  @override
  String get workflowsStateActive => 'Ativo';

  @override
  String workflowsStatePending(int version) {
    return 'Versão $version esperando revisão';
  }

  @override
  String get workflowsStateInactive => 'Inativo';

  @override
  String get workflowsStateInvalid => 'Inválido';

  @override
  String workflowsLastRun(String status) {
    return 'Última execução: $status';
  }

  @override
  String get workflowsNeverRan => 'Nunca executou';

  @override
  String get workflowsSwitchOn => 'Os workflows estão ligados';

  @override
  String workflowsSwitchOff(int held) {
    return 'Os workflows estão pausados — $held execuções aguardando';
  }

  @override
  String get workflowsPauseAll => 'Pausar todos';

  @override
  String get workflowsResumeAll => 'Retomar todos';

  @override
  String get workflowsPauseTitle => 'Pausar todos os workflows?';

  @override
  String workflowsPauseBody(int count) {
    return 'As execuções em andamento ($count) param no próximo passo, e as novas esperam numa fila até você retomar.';
  }

  @override
  String get workflowsCancel => 'Cancelar';

  @override
  String get workflowsSheetLoading => 'Lendo o workflow…';

  @override
  String get workflowsRun => 'Executar';

  @override
  String get workflowsDeactivate => 'Desligar';

  @override
  String workflowsDeactivateTitle(String name) {
    return 'Desligar $name?';
  }

  @override
  String get workflowsDeactivateBody =>
      'Os gatilhos dele param de iniciar execuções; as que estão em andamento seguem. A mesma versão pode ser religada daqui.';

  @override
  String workflowsReactivate(int version) {
    return 'Religar a versão $version';
  }

  @override
  String workflowsReactivateTitle(String name) {
    return 'Religar $name?';
  }

  @override
  String workflowsReactivateBody(int version) {
    return 'A versão $version já foi revisada e esteve ativa; os gatilhos dela voltam a iniciar execuções.';
  }

  @override
  String get workflowsReactivateConfirm => 'Ligar';

  @override
  String get workflowsReviewOnWeb =>
      'Revise no web: uma versão que nunca esteve ativa é lida e ativada lá, onde o texto e as mudanças dela podem ser vistos.';

  @override
  String get workflowsOpenLastRun => 'Abrir a última execução';

  @override
  String get workflowRunsTitle => 'Execuções de workflows';

  @override
  String workflowRunsHelpBody(String agent) {
    return 'Uma execução é uma vez em que um workflow foi realizado: cada passo com seu prompt, saída e custo, as decisões que pediu e os erros que encontrou. As em andamento vêm primeiro; abra uma para acompanhá-la passo a passo, pausar, parar ou responder a um erro. Uma execução segue a versão do workflow que estava ativa quando começou, e $agent trabalha nas sessões que ela abre.';
  }

  @override
  String get workflowRunsLoading => 'Carregando execuções…';

  @override
  String get workflowRunsEmptyTitle => 'Nenhuma execução aqui';

  @override
  String get workflowRunsEmptyBody =>
      'As execuções aparecem aqui quando um workflow começa — pelo gatilho ou por Executar.';

  @override
  String get workflowRunsNotStarted => 'Não iniciada';

  @override
  String workflowRunsStarted(String when) {
    return 'Iniciada em $when';
  }

  @override
  String workflowRunCost(String amount, String unit) {
    return '$amount $unit';
  }

  @override
  String workflowRunCostOf(String amount, String budget, String unit) {
    return '$amount de $budget $unit';
  }

  @override
  String workflowDurationHours(String hours, String minutes) {
    return '${hours}h ${minutes}m';
  }

  @override
  String workflowDurationMinutes(String minutes, String seconds) {
    return '${minutes}m ${seconds}s';
  }

  @override
  String workflowDurationSeconds(String seconds) {
    return '${seconds}s';
  }

  @override
  String get workflowRunStatusQueued => 'Na fila';

  @override
  String get workflowRunStatusRunning => 'Executando';

  @override
  String get workflowRunStatusWaiting => 'Aguardando';

  @override
  String get workflowRunStatusPaused => 'Pausada';

  @override
  String get workflowRunStatusSucceeded => 'Concluída';

  @override
  String get workflowRunStatusFailed => 'Falhou';

  @override
  String get workflowRunStatusStopped => 'Parada';

  @override
  String get workflowRunStatusInterrupted => 'Interrompida';

  @override
  String get workflowRunStatusUnknown => 'Desconhecido';

  @override
  String get workflowStepStatusPending => 'Pendente';

  @override
  String get workflowStepStatusRunning => 'Executando';

  @override
  String get workflowStepStatusWaiting => 'Aguardando';

  @override
  String get workflowStepStatusSucceeded => 'Concluído';

  @override
  String get workflowStepStatusFailed => 'Falhou';

  @override
  String get workflowStepStatusSkipped => 'Pulado';

  @override
  String get workflowStepStatusCancelled => 'Cancelado';

  @override
  String get workflowStepStatusUnknown => 'Desconhecido';

  @override
  String get workflowControlPause => 'Pausar';

  @override
  String get workflowControlResume => 'Retomar';

  @override
  String get workflowControlStop => 'Parar';

  @override
  String get workflowControlAbort => 'Abortar';

  @override
  String get workflowControlContinue => 'Continuar';

  @override
  String get workflowAbortTitle => 'Abortar esta execução?';

  @override
  String get workflowAbortBody =>
      'O passo em andamento é interrompido agora, e a execução termina como parada. Isso não pode ser desfeito.';

  @override
  String get workflowStopTitle => 'Parar esta execução?';

  @override
  String get workflowStopBody =>
      'A execução termina no próximo ponto seguro, e nenhum passo novo começa.';

  @override
  String get workflowKeepRunning => 'Continuar executando';

  @override
  String get workflowRemediationRetry => 'Tentar de novo';

  @override
  String get workflowRemediationStop => 'Parar a execução';

  @override
  String get workflowRemediationRaiseLimit => 'Aumentar o limite e continuar';

  @override
  String get workflowRemediationResumeConversation => 'Retomar a conversa';

  @override
  String get workflowRemediationOldVersion => 'Seguir com a versão antiga';

  @override
  String get workflowRemediationUnknown => 'Solução desconhecida';

  @override
  String get workflowRunTitle => 'Execução de workflow';

  @override
  String workflowRunHelpBody(String agent) {
    return 'Cada passo desta execução, conforme acontece. Os controles seguem o estado: pausar só enquanto executa, retomar só enquanto pausada; parar e abortar perguntam antes. Um erro mostra o que oferece como botões; o que você escolher é aplicado uma vez só, mesmo que outra tela escolha ao mesmo tempo — então esta tela avisa e relê a execução. As sessões em que $agent trabalha estão na linha do tempo.';
  }

  @override
  String get workflowRunLoading => 'Carregando a execução…';

  @override
  String get workflowRunStatus => 'Status';

  @override
  String get workflowRunDuration => 'Duração';

  @override
  String get workflowRunSpent => 'Gasto';

  @override
  String workflowRunWaiting(int count) {
    return '$count decisões aguardando';
  }

  @override
  String get workflowRunTimeline => 'Linha do tempo';

  @override
  String get workflowRunNoSteps => 'Nenhum passo começou ainda.';

  @override
  String workflowRunStep(int seq, String step, String status) {
    return '#$seq $step — $status';
  }

  @override
  String get workflowRunPrompt => 'Prompt';

  @override
  String get workflowRunOutput => 'Saída';

  @override
  String get workflowRunErrors => 'Erros';

  @override
  String get workflowRunNoErrors => 'Nenhum erro nesta execução.';

  @override
  String get workflowRunDecisions => 'Decisões';

  @override
  String get workflowRunNoDecisions => 'Esta execução não pediu nenhuma decisão.';

  @override
  String workflowRunDecisionWaiting(String title) {
    return '$title — aguardando resposta';
  }

  @override
  String workflowRunDecisionAnsweredWeb(String title) {
    return '$title — respondida pela web';
  }

  @override
  String workflowRunDecisionAnsweredMobile(String title) {
    return '$title — respondida pelo celular';
  }

  @override
  String workflowRunAppliedWeb(String action) {
    return 'Aplicado pela web: $action';
  }

  @override
  String workflowRunAppliedMobile(String action) {
    return 'Aplicado pelo celular: $action';
  }

  @override
  String get workflowRunErrorSessionFailed => 'A sessão deste passo terminou com falha ou caiu.';

  @override
  String get workflowRunErrorInvalidOutput =>
      'O que o agente respondeu não tinha a forma que este passo pede.';

  @override
  String get workflowRunErrorPermissionDenied =>
      'Uma ferramenta foi negada, e a sessão não conseguiu seguir.';

  @override
  String workflowRunErrorLimitExceeded(String limit, String max) {
    return 'A execução chegou ao limite ($limit: $max).';
  }

  @override
  String get workflowRunErrorTimeout => 'Este passo passou do tempo dele.';

  @override
  String get workflowRunErrorInterrupted => 'O backend reiniciou no meio deste passo.';

  @override
  String get workflowRunErrorNoCapacity => 'Não havia vaga para mais uma sessão nesta máquina.';

  @override
  String get workflowRunErrorDeliveryFailed => 'O que este passo envia não pôde ser entregue.';

  @override
  String workflowRunErrorDefinitionChanged(String action) {
    return 'Este passo não roda nesta instalação como o workflow foi escrito ($action).';
  }

  @override
  String workflowRunErrorVerificationFailed(String exitCode) {
    return 'O comando do projeto não passou (código de saída $exitCode).';
  }

  @override
  String get workflowRunErrorNoProgress =>
      'A mesma falha voltou, e tentar de novo não ensinaria nada.';

  @override
  String get workflowRunErrorInvalidAnswer =>
      'A resposta não serviu para a pergunta feita, e ela foi para você.';

  @override
  String get workflowRunErrorUnknown =>
      'Este passo terminou com um erro que esta versão do app não conhece.';

  @override
  String workflowStartTitle(String name) {
    return 'Executar $name';
  }

  @override
  String workflowStartHelpBody(String agent) {
    return 'Uma execução à mão inicia agora a versão ativa deste workflow, com o que você preencher aqui — nunca uma versão mais nova ainda esperando revisão. Um campo deixado vazio fica com o valor padrão. Se os workflows estiverem pausados, a execução espera na fila até serem retomados. $agent trabalha nas sessões que a execução abre.';
  }

  @override
  String get workflowStartLoading => 'Lendo o que ele pede…';

  @override
  String get workflowStartDescription => 'Preencha o que este workflow pede para começar.';

  @override
  String get workflowStartNoInputs => 'Este workflow não pede nada: começa como está.';

  @override
  String workflowStartRequired(String label) {
    return '$label (obrigatório)';
  }

  @override
  String workflowStartExample(String example) {
    return 'Por exemplo: $example';
  }

  @override
  String get workflowStartChoose => 'Escolha…';

  @override
  String get workflowStartYes => 'Sim';

  @override
  String get workflowStartNo => 'Não';

  @override
  String get workflowStartPathHint => 'O caminho de uma pasta na máquina';

  @override
  String get workflowStartListHint => 'Um por linha';

  @override
  String get workflowStartConfirm => 'Executar';

  @override
  String get workflowStartHeld =>
      'Os workflows estão pausados: esta execução espera na fila até serem retomados.';

  @override
  String get workflowRuleRequired => 'Isto é obrigatório.';

  @override
  String get workflowRuleType => 'Isto não é o tipo de valor que este campo aceita.';

  @override
  String get workflowRuleUnknown => 'Este workflow não pede isto.';

  @override
  String workflowBadgeOpened(String name) {
    return 'Aberta pelo workflow $name';
  }

  @override
  String get workflowBadgeUnnamed => 'Aberta por um workflow';

  @override
  String get workflowRunImportedBadge => 'Importada';

  @override
  String get workflowRunWasInCourse => 'Estava em andamento quando foi exportada.';

  @override
  String workflowRunOpenAtOrigin(String title) {
    return '$title — aberta na origem';
  }

  @override
  String get workflowRunConversationElsewhere =>
      'A conversa está disponível só na máquina de origem.';

  @override
  String get workflowRunRetentionNextRun => 'Esta execução sai na próxima execução deste workflow.';

  @override
  String workflowRunRetentionDays(int count) {
    return 'Esta execução sai em $count dia(s).';
  }

  @override
  String get workflowErrorRunImported =>
      'Esta execução foi importada: é histórico e não aceita controles.';

  @override
  String get workflowRunShareWarning =>
      'O arquivo leva os prompts, os resumos, as saídas e os logs de comandos — que podem ter impresso um segredo — e os nomes de quem decidiu. A exportação fica registrada na trilha.';

  @override
  String get workflowErrorRunExportUnrecorded =>
      'A exportação não pôde ser registrada na trilha, então nada foi exportado. Tente de novo em instantes.';

  @override
  String workflowRunImportedFrom(String file, String at) {
    return 'de $file, em $at';
  }

  @override
  String get workflowRunShareMenu => 'Compartilhar';

  @override
  String get workflowRunShareReport => 'Compartilhar relatório';

  @override
  String get workflowRunSharePackage => 'Compartilhar pacote';

  @override
  String get workflowRunShareTitle => 'Compartilhar esta execução?';

  @override
  String get workflowRunShareConfirm => 'Compartilhar';

  @override
  String get workflowRunShareKeep => 'Cancelar';

  @override
  String get workflowRunSharing => 'Baixando o arquivo da execução…';

  @override
  String get workflowRunShareStop => 'Parar';

  @override
  String get workflowRunShareSaved => 'O arquivo da execução foi salvo.';

  @override
  String get workflowRunShareUnavailable => 'Nada neste aparelho recebe o arquivo.';

  @override
  String get workflowRunRetentionShare => 'Compartilhar pacote';

  @override
  String get workflowAutonomySupervised => 'Supervisionado';

  @override
  String get workflowAutonomySupervisedMeaning => 'Toda decisão e todo erro esperam por você.';

  @override
  String get workflowAutonomyBalanced => 'Equilibrado';

  @override
  String get workflowAutonomyBalancedMeaning =>
      'A execução corrige o que consegue — uma nova tentativa com o diagnóstico — e pergunta o resto a você.';

  @override
  String get workflowAutonomyAutonomous => 'Autônomo';

  @override
  String get workflowAutonomyAutonomousMeaning =>
      'A execução decide como o perfil diz e só para no que não pode decidir; você lê tudo no relatório.';

  @override
  String get workflowCommitPerItem => 'Um commit por lote';

  @override
  String get workflowCommitAtEnd => 'Um commit no fim';

  @override
  String get workflowCommitNever => 'Sem commits';

  @override
  String get workflowBatchesTitle => 'Lotes';

  @override
  String get workflowBatchesParked =>
      'O lote está esperando você: a sessão foi fechada e volta quando você responder.';

  @override
  String get workflowBatchesVerification => 'Verificação';

  @override
  String get workflowNoteDone => 'feito';

  @override
  String get workflowNotePartial => 'parcial';

  @override
  String get workflowNoteBlocked => 'bloqueado';

  @override
  String get workflowNoteFiles => 'Arquivos alterados';

  @override
  String get workflowNoteDecided => 'Decidido sozinho';

  @override
  String get workflowNoteRemaining => 'Falta fazer';

  @override
  String get workflowNoteIssues => 'Pendências';

  @override
  String get workflowNotesTitle => 'Notas';

  @override
  String get workflowNotesNone => 'Nenhum lote deixou nota ainda.';

  @override
  String get workflowEvidenceEmpty => '(vazio)';

  @override
  String get workflowEvidenceLoading => 'Lendo…';

  @override
  String get workflowEvidenceTruncated =>
      'Este log foi cortado: só o começo e o fim foram guardados.';

  @override
  String get decisionSeeInFlow => 'Ver no fluxo';

  @override
  String get workflowEvidenceSeeLog => 'Ver o log';

  @override
  String get workflowEvidenceSeeDiff => 'Ver o diff';

  @override
  String get workflowItemControlSkip => 'Pular o lote';

  @override
  String get workflowItemControlRetry => 'Repetir o lote';

  @override
  String get workflowItemControlTakeover => 'Assumir';

  @override
  String get workflowItemControlHandback => 'Devolver';

  @override
  String get workflowItemKeep => 'Cancelar';

  @override
  String get workflowItemSkipBody => 'Os lotes que esperam por este também são pulados.';

  @override
  String get workflowItemRetryBody =>
      'O lote roda de novo desde o começo quando a execução seguir.';

  @override
  String get workflowRemediationRetryWithGuidance => 'Tentar de novo com orientação';

  @override
  String get workflowRemediationSkipItem => 'Pular o lote';

  @override
  String get workflowRemediationResumeFrom => 'Retomar de um passo';

  @override
  String get workflowRemediationGrantRule => 'Permitir e tentar de novo';

  @override
  String get workflowRemediationTakeOver => 'Assumir';

  @override
  String get workflowRemediationEditAndResume => 'Editar o workflow e retomar';

  @override
  String get workflowConsequenceRetry => 'Mais uma sessão para o passo que falhou.';

  @override
  String get workflowConsequenceStop => 'A execução para aqui; o que foi feito fica.';

  @override
  String get workflowConsequenceRaiseLimit => 'O limite sobe e a execução segue.';

  @override
  String get workflowConsequenceResumeConversation => 'A mesma conversa segue, com o que já sabia.';

  @override
  String get workflowConsequenceOldVersion => 'A execução segue na versão em que começou.';

  @override
  String get workflowConsequenceRetryWithGuidance =>
      'Mais uma sessão, com a sua orientação no prompt.';

  @override
  String get workflowConsequenceSkipItem =>
      'O lote é pulado, e os que esperam por ele; o próximo começa.';

  @override
  String get workflowConsequenceResumeFrom =>
      'A execução volta ao passo e ao lote que você escolher.';

  @override
  String get workflowConsequenceGrantRule => 'Uma regra é concedida, e o passo roda de novo.';

  @override
  String get workflowConsequenceTakeOver =>
      'A execução espera, pausada, enquanto você trabalha no lote.';

  @override
  String get workflowConsequenceEditAndResume =>
      'A execução segue numa versão mais nova do workflow.';

  @override
  String get workflowConsequenceIgnoreAndContinue =>
      'O passo termina como pulado, nada é enviado, e a execução segue para o próximo passo.';

  @override
  String get workflowDecisionAuthorizeDuringRun => 'Permitir durante esta execução';

  @override
  String get workflowDecisionAuthorizeAlways => 'Permitir sempre neste projeto';

  @override
  String get workflowDecisionAuthorizeNo => 'Não permitir';

  @override
  String get workflowDecisionEscalatedPrompt => 'O que a execução deve fazer?';

  @override
  String get workflowParkedApprove => 'Aprovar';

  @override
  String get workflowParkedReject => 'Recusar';

  @override
  String get workflowParkedPlanPrompt => 'O lote propõe este plano. Seguir com ele?';

  @override
  String get workflowPreflightOptionContinue => 'Seguir assim';

  @override
  String get workflowPreflightOptionWorktree => 'Trabalhar numa worktree própria';

  @override
  String get workflowPreflightOptionCancel => 'Cancelar a execução';

  @override
  String get workflowPreflightOptionReuse => 'Usar o branch que existe';

  @override
  String get workflowPreflightOptionSuffix => 'Criar outro branch';

  @override
  String get workflowPreflightOptionRaise => 'Aumentar o orçamento';

  @override
  String get workflowRemedyApply => 'Aplicar';

  @override
  String get workflowRemedyCancel => 'Cancelar';

  @override
  String get workflowRemedyGuidance => 'Orientação para a próxima tentativa';

  @override
  String get workflowRemedyPattern => 'Regra';

  @override
  String get workflowRuleMaxItems => 'Há mais itens do que uma execução aceita.';

  @override
  String get workflowRunFormAutonomy => 'Autonomia';

  @override
  String get workflowRunFormBudget => 'Orçamento (US\$)';

  @override
  String get workflowRunFormChooseFolderFirst =>
      'Escolha a pasta primeiro: a spec é um arquivo ou uma pasta dentro dela.';

  @override
  String get workflowRunFormCommit => 'Commits';

  @override
  String get workflowRunFormFolder => 'Pasta';

  @override
  String get workflowRunFormRun => 'Executar';

  @override
  String get workflowRunFormStarting => 'Começando…';

  @override
  String get workflowRunFormTimeout => 'Tempo máximo';

  @override
  String get workflowRunFormBudgetHint => 'Vazio, sem limite';

  @override
  String get workflowRunFormTimeoutHint => 'Por exemplo 2h ou 90m — vazio, sem limite';

  @override
  String get workflowTemplatesTitle => 'Executar um modelo';

  @override
  String get workflowTemplatesLoading => 'Carregando os modelos…';

  @override
  String get workflowTemplatesUnavailable =>
      'O agente desta instalação não roda este modelo: ele não tem saída estruturada.';

  @override
  String get workflowListAdd => 'Adicionar';

  @override
  String get workflowListAddHint => 'Um item novo';

  @override
  String get decisionsListApprove => 'Aprovar a lista como está';

  @override
  String get decisionsListReject => 'Recusar';

  @override
  String get decisionsListEmpty =>
      'A lista proposta está vazia: acrescente o que deve rodar, ou recuse.';

  @override
  String get workflowErrorEvidenceNotFound =>
      'Não há o que mostrar aqui: a execução não guardou esse log, trabalha fora do git, ou não deixou commit.';

  @override
  String get workflowTemplateBatchesTitle => 'Implementar em lotes';

  @override
  String get workflowTemplateBatchesDescription =>
      'Uma sessão por lote que você listar, cada um verificado pelo comando do projeto, corrigido até três vezes e diagnosticado antes de você ser perguntado.';

  @override
  String get workflowTemplateUntilDoneTitle => 'Implementar até concluir';

  @override
  String get workflowTemplateUntilDoneDescription =>
      'Uma sessão por vez pega o próximo trecho da spec, até as notas dizerem que nada falta.';

  @override
  String get workflowTemplateWorkItemTitle => 'Executar work item';

  @override
  String get workflowTemplateWorkItemDescription =>
      'Uma sessão quebra o item em lotes; você aprova a lista, e cada lote roda como em \"Implementar em lotes\".';

  @override
  String get workflowTemplateInputSpec => 'Spec ou plano';

  @override
  String get workflowTemplateInputBatches => 'Lotes';

  @override
  String get workflowTemplateInputVerify => 'Comando de verificação';

  @override
  String get workflowTemplateInputSize => 'Tamanho do lote';

  @override
  String get workflowTemplateInputItem => 'Work item';

  @override
  String get workflowTemplateWorkItemApproveTitle => 'Aprovar os lotes do work item';

  @override
  String get workflowTemplateWorkItemApprovePrompt => 'Rodar estes lotes, nesta ordem?';

  @override
  String workflowDecisionAuthorizeTitle(String command) {
    return 'Rodar a verificação “$command”?';
  }

  @override
  String workflowDecisionAuthorizePrompt(String command, String folder) {
    return 'A execução quer rodar “$command” em $folder. Nenhuma regra permite ainda.';
  }

  @override
  String workflowDecisionEscalatedTitle(String item, String step) {
    return '$item falhou em $step';
  }

  @override
  String workflowDecisionParkedTitle(String step) {
    return 'Um lote está esperando você em $step';
  }

  @override
  String workflowDecisionPreflightTitle(String count) {
    return 'Antes da execução: $count pergunta(s)';
  }

  @override
  String workflowParkedPermissionPrompt(String kind, String subject) {
    return 'O lote pediu para usar $kind: $subject';
  }

  @override
  String workflowPreflightDirtyPrompt(String count) {
    return 'A pasta tem $count mudança(s) sem commit.';
  }

  @override
  String workflowPreflightBranchPrompt(String branch) {
    return 'O branch $branch já existe.';
  }

  @override
  String workflowPreflightIdentityPrompt(String folder) {
    return 'O git em $folder não tem nome ou e-mail para assinar os commits.';
  }

  @override
  String workflowPreflightBudgetPrompt(String estimate, String batches, String budget) {
    return 'A estimativa é $estimate para $batches lote(s), acima do orçamento de $budget.';
  }

  @override
  String workflowBatchesProgress(int done, int total) {
    return '$done de $total lotes feitos';
  }

  @override
  String workflowBatchesAttempts(int count) {
    return '$count correção(ões)';
  }

  @override
  String workflowBatchesCost(String amount, String unit) {
    return '$amount $unit';
  }

  @override
  String workflowNoteTitle(String status) {
    return 'Nota de passagem · $status';
  }

  @override
  String workflowEvidenceLogTitle(String name) {
    return 'Log $name';
  }

  @override
  String workflowEvidenceDiffTitle(String batch) {
    return 'Diff de $batch';
  }

  @override
  String get workflowEvidenceWrap => 'Quebrar as linhas';

  @override
  String get workflowEvidenceNoWrap => 'Rolar as linhas para o lado';

  @override
  String workflowItemSkipTitle(String name) {
    return 'Pular “$name”?';
  }

  @override
  String workflowItemRetryTitle(String name) {
    return 'Repetir “$name”?';
  }

  @override
  String get workflowItemRevertTitle => 'Reverter o commit dele antes?';

  @override
  String get workflowItemRevertBody =>
      'O lote deixou um commit no branch da execução. Reverter desfaz o trabalho dele antes de rodar de novo.';

  @override
  String get workflowItemRevertKeep => 'Manter o commit';

  @override
  String get workflowItemRevertConfirm => 'Reverter';

  @override
  String get workflowItemStatusPending => 'Esperando';

  @override
  String get workflowItemStatusRunning => 'Trabalhando';

  @override
  String get workflowItemStatusVerifying => 'Verificando';

  @override
  String get workflowItemStatusFixing => 'Corrigindo';

  @override
  String get workflowItemStatusBlocked => 'Bloqueado';

  @override
  String get workflowItemStatusDone => 'Feito';

  @override
  String get workflowItemStatusSkipped => 'Pulado';

  @override
  String get workflowItemStatusFailed => 'Falhou';

  @override
  String get workflowItemStatusUnknown => 'Estado desconhecido';

  @override
  String workflowListItemNumbered(int number, String item) {
    return '$number. $item';
  }

  @override
  String workflowListUp(int number) {
    return 'Subir o item $number';
  }

  @override
  String workflowListDown(int number) {
    return 'Descer o item $number';
  }

  @override
  String workflowListRemove(int number) {
    return 'Tirar o item $number';
  }

  @override
  String workflowListRename(int number) {
    return 'Renomear o item $number';
  }

  @override
  String get workflowListRenameConfirm => 'Renomear';

  @override
  String workflowRemedyOnWeb(String action) {
    return '$action: abra esta execução no web — isto se faz lá.';
  }

  @override
  String workflowRunDiagnosis(String cause) {
    return 'Causa provável: $cause';
  }

  @override
  String get workflowRunFormNoFolder => 'Escolha uma pasta';

  @override
  String get workflowRunFormPickSpec => 'Escolher a spec';

  @override
  String get workflowTemplatesBack => 'Os modelos';

  @override
  String get workflowTemplatesEmpty => 'Não há modelo para executar.';

  @override
  String get workflowTemplatesMenuEntry => 'Executar um modelo';

  @override
  String workflowTemplatesHelpBody(String agent) {
    return 'Cada modelo é um workflow do produto: você preenche o formulário e ele roda na pasta escolhida, lote a lote, cada um verificado e commitado num branch próprio. O mesmo formulário enviado duas vezes começa uma execução só. Nada é enviado com push — o push é seu. $agent trabalha nas sessões que a execução abre.';
  }

  @override
  String decisionsCardConsequence(String consequence) {
    return 'O que faz: $consequence';
  }

  @override
  String decisionsListTooMany(String max) {
    return 'A lista proposta tem mais de $max itens: corte para rodar.';
  }

  @override
  String decisionsListCount(int count) {
    return '$count item(ns)';
  }

  @override
  String decisionsListCountOf(int count, int max) {
    return '$count de no máximo $max item(ns)';
  }

  @override
  String get workflowAnsweredFixed => 'Respondida pelo workflow, com a resposta escrita nele.';

  @override
  String get workflowAnsweredResponder => 'Respondida pelo respondedor do workflow.';

  @override
  String get workflowAnsweredPerson =>
      'A pessoa respondeu antes: o passo não teve mais o que fazer.';

  @override
  String workflowAnsweredHandedOver(String reason) {
    return 'Devolvida à pessoa: $reason';
  }

  @override
  String workflowConflictBadge(String workflows) {
    return 'Em conflito com $workflows — estreite um gatilho na web.';
  }

  @override
  String get workflowFlowTitle => 'Fluxo';

  @override
  String get workflowFlowOpen => 'Fluxo';

  @override
  String get workflowFlowView => 'Ver o fluxo';

  @override
  String get workflowFlowHelpBody =>
      'As etapas desta execução desenhadas como um fluxo, nos mesmos lugares em que a web as desenha. Cada passo diz o que é e em que pé a execução está nele — em cor, ícone e palavras; a legenda explica. Pince e arraste para andar pelo desenho, e “Enquadrar” volta ao fluxo inteiro. Toque num passo para ver as execuções dele e, quando falhou, o que dá para fazer. O desenho acompanha a execução enquanto ela anda.';

  @override
  String get workflowFlowWorkflowHelpBody =>
      'Os passos deste workflow desenhados como um fluxo — a versão ativa, ou a mais recente quando nenhuma está ativa. Somente leitura: o fluxo é editado na web. Pince e arraste para andar pelo desenho, e “Enquadrar” volta ao fluxo inteiro; a legenda explica o que cada forma e cada linha quer dizer.';

  @override
  String get workflowFlowReadOnly => 'Somente leitura — o fluxo é editado na web.';

  @override
  String get workflowFlowLoading => 'Carregando o desenho…';

  @override
  String get workflowFlowEmpty => 'Ainda não há o que desenhar.';

  @override
  String get workflowFlowEmptyBody =>
      'Esta versão não tem fluxo para desenhar — o texto dela não se lê como um workflow. Abra na web para corrigir.';

  @override
  String get workflowFlowOffline =>
      'Sem conexão — este é o último desenho. Ele é lido de novo quando a conexão voltar.';

  @override
  String get workflowFlowFit => 'Enquadrar o fluxo inteiro';

  @override
  String get workflowFlowLegend => 'Legenda';

  @override
  String get workflowFlowLegendKinds => 'Tipos de passo';

  @override
  String get workflowFlowLegendEdges => 'Tipos de ligação';

  @override
  String get workflowFlowLegendStates => 'Estados numa execução';

  @override
  String get workflowFlowLegendNext => 'o passo que vem depois';

  @override
  String get workflowFlowLegendBranch => 'seguida quando a condição vale';

  @override
  String get workflowFlowLegendElse => 'seguida quando nenhuma condição antes dela vale';

  @override
  String get workflowFlowLegendLoopBack => 'volta, no máximo o número de visitas indicado';

  @override
  String get workflowFlowLegendError => 'seguida quando o passo falha';

  @override
  String get workflowFlowLegendExhausted => 'seguida quando o passo esgotou as visitas';

  @override
  String get workflowFlowKindTrigger => 'Gatilho';

  @override
  String get workflowFlowKindSession => 'Sessão';

  @override
  String get workflowFlowKindHuman => 'Decisão';

  @override
  String get workflowFlowKindNotify => 'Aviso';

  @override
  String get workflowFlowKindWait => 'Espera';

  @override
  String get workflowFlowKindCheck => 'Verificação';

  @override
  String get workflowFlowKindRun => 'Execução filha';

  @override
  String get workflowFlowKindAnswer => 'Resposta';

  @override
  String get workflowFlowKindGroup => 'Grupo';

  @override
  String get workflowFlowKindEnd => 'Fim';

  @override
  String get workflowFlowKindFail => 'Falha';

  @override
  String get workflowFlowKindMissing => 'Passo inexistente';

  @override
  String get workflowFlowKindStep => 'Passo';

  @override
  String get workflowFlowStateDone => 'Concluído';

  @override
  String get workflowFlowStateRunning => 'Em andamento';

  @override
  String get workflowFlowStateWaiting => 'Esperando você';

  @override
  String get workflowFlowStateFailed => 'Falhou';

  @override
  String get workflowFlowStateSkipped => 'Pulado';

  @override
  String get workflowFlowStateNotRun => 'Não executado';

  @override
  String get workflowFlowEdgeNext => 'segue';

  @override
  String get workflowFlowEdgeBranch => 'se';

  @override
  String get workflowFlowEdgeElse => 'senão';

  @override
  String get workflowFlowEdgeLoopBack => 'volta';

  @override
  String get workflowFlowEdgeError => 'no erro';

  @override
  String get workflowFlowEdgeExhausted => 'ao esgotar';

  @override
  String workflowFlowNodeLabel(String name, String kind) {
    return '$name — $kind';
  }

  @override
  String workflowFlowNodeLabelState(String name, String kind, String state) {
    return '$name — $kind, $state';
  }

  @override
  String workflowFlowNodeErrors(int count) {
    return 'Erros: $count';
  }

  @override
  String workflowFlowNodeSteps(int count) {
    return '$count passos dentro';
  }

  @override
  String get workflowFlowNodeUnreachable => 'Nenhuma execução chega a este passo';

  @override
  String get workflowFlowNodeHere => 'Está aqui';

  @override
  String workflowFlowNodeVisits(int count) {
    return '×$count';
  }

  @override
  String get workflowFlowBatch => 'Lote';

  @override
  String workflowFlowBatchItem(String label, String status) {
    return '$label — $status';
  }

  @override
  String workflowFlowBatchIteration(int index) {
    return 'Iteração $index';
  }

  @override
  String get workflowFlowExecutions => 'Execuções';

  @override
  String get workflowFlowNoExecutions => 'Este passo não executou.';

  @override
  String get workflowFlowRemediations => 'O que dá para fazer';

  @override
  String workflowFlowConfirmTitle(String action) {
    return '$action?';
  }

  @override
  String get workflowFlowImported =>
      'Uma execução importada: só o histórico — nada a remediar aqui.';

  @override
  String workflowFlowStaleApplied(String action, String from, String ago) {
    return 'Já aplicada: $action, por você, $from, há $ago. A execução foi lida de novo.';
  }

  @override
  String get workflowFlowStaleFromWeb => 'na web';

  @override
  String get workflowFlowStaleFromMobile => 'no celular';

  @override
  String get workflowFlowStaleFromProfile => 'pelo perfil da execução';

  @override
  String get workflowFlowStaleFromElsewhere => 'em outra tela';

  @override
  String get folderSessionAssistant => 'Assistente de workflow';

  @override
  String get workflowRunOpenOnWeb => 'Abrir no web';

  @override
  String get openOnWebFailed => 'Nenhum app deste telefone abre este endereço.';

  @override
  String get workflowScheduleHeading => 'Agenda';

  @override
  String workflowScheduleNext(String time) {
    return 'Próxima: $time';
  }

  @override
  String get workflowSchedulePaused => 'Nada é agendado enquanto os seus workflows estão pausados.';

  @override
  String workflowScheduleLast(String time) {
    return 'Última: $time';
  }

  @override
  String get workflowScheduleNeverFired => 'Ainda não rodou pela agenda';

  @override
  String workflowScheduleMissed(int count) {
    return 'Perdidos: $count';
  }

  @override
  String get workflowScheduleMissedTitle => 'Horários que não rodaram';

  @override
  String get workflowScheduleMissedHelp =>
      'Um horário que não pôde rodar é pulado, nunca recuperado. Os mais novos primeiro; os 20 mais recentes ficam aqui, todos na trilha de auditoria.';

  @override
  String workflowScheduleAndMore(int count) {
    return 'e mais $count';
  }

  @override
  String workflowScheduleZoneTip(String zone) {
    return 'O fuso do workflow é $zone; os horários aparecem no seu.';
  }

  @override
  String get workflowMissReasonBackendDown => 'O servidor estava desligado';

  @override
  String get workflowMissReasonConcurrency => 'Uma execução ainda estava em curso';

  @override
  String get workflowMissReasonPaused => 'Os workflows estavam pausados';

  @override
  String get workflowMissReasonRate => 'As execuções da hora acabaram';

  @override
  String get workflowMissReasonWorkspaceBusy => 'Outra execução segurava a pasta';

  @override
  String get workflowMissReasonUnknown => 'Outro motivo';

  @override
  String get workflowRemediationIgnoreAndContinue => 'Ignorar e continuar';

  @override
  String workflowDeliveryVia(String channel, String outcome) {
    return '$channel: $outcome';
  }

  @override
  String get workflowDeliveryMail => 'Email';

  @override
  String get workflowDeliveryWebhook => 'Webhook';

  @override
  String get workflowDeliveryChannel => 'Entrega';

  @override
  String get workflowDeliveryOutcomeRefused => 'o servidor recusou';

  @override
  String get workflowDeliveryOutcomeUnreachable => 'o servidor não pôde ser alcançado';

  @override
  String get workflowDeliveryOutcomeTimeout => 'sem resposta a tempo';

  @override
  String workflowDeliveryOutcomeStatus(String status) {
    return 'o servidor respondeu $status';
  }

  @override
  String get workflowDeliveryOutcomeUnknown => 'não se sabe se chegou';

  @override
  String get workflowDeliveryOutcomeRefusedByPolicy =>
      'recusado antes de enviar — o endereço, a configuração de email ou a allowlist mudou';

  @override
  String get workflowDeliveryOutcomeResponseTooLarge =>
      'a resposta passou do tamanho que esta instalação aceita';

  @override
  String workflowDeliveryOutcomeOther(String outcome) {
    return 'outra falha ($outcome)';
  }

  @override
  String get mailErrorNotConfigured =>
      'O email não está configurado neste servidor, então nada pode ser enviado. Quem administra o servidor define o servidor de email em Configurações → Variáveis de ambiente.';

  @override
  String get mailErrorNoAddress =>
      'O servidor ainda não viu o seu endereço de email verificado. Saia e entre de novo, depois tente outra vez.';

  @override
  String mailErrorSendFailed(String outcome) {
    return 'O servidor de email não aceitou o email ($outcome). Confira a configuração do servidor de email e tente de novo daqui a pouco.';
  }

  @override
  String get mailSettingsTitle => 'Email';

  @override
  String get mailSettingsPurpose =>
      'Para onde vão os emails dos seus workflows, e um teste para vê-los chegar.';

  @override
  String get mailSettingsLoading => 'Lendo a configuração de email…';

  @override
  String get mailSettingsStateLabel => 'Email neste servidor';

  @override
  String get mailSettingsStateTip =>
      'Se este servidor tem um servidor de email por onde enviar. Sem ele o backend roda, e todo workflow que manda email fica inválido.';

  @override
  String get mailSettingsOn => 'Ligado';

  @override
  String get mailSettingsOff => 'Desligado';

  @override
  String get mailSettingsOnHelp =>
      'Este servidor tem um servidor de email: seus workflows podem mandar email para você.';

  @override
  String get mailSettingsMissingServer =>
      'Nenhum servidor de email está configurado. Quem cuida desta máquina o configura em Variáveis de ambiente, no grupo “Email e webhooks”; até lá, todo workflow que manda email fica inválido.';

  @override
  String get mailSettingsAddressLabel => 'Seu endereço';

  @override
  String get mailSettingsAddressTip =>
      'O endereço que o seu provedor de identidade verificou para você, do seu login mais recente.';

  @override
  String get mailSettingsOnlyDestination =>
      'É o único destino possível: um workflow manda email para você e para mais ninguém.';

  @override
  String get mailSettingsNoAddress => 'Ainda não conhecido';

  @override
  String get mailSettingsMissingAddress =>
      'O servidor ainda não viu um endereço de email verificado seu. Saia e entre de novo; se continuar vazio, o seu provedor de identidade não diz que o seu endereço é verificado.';

  @override
  String get mailSettingsLastTestLabel => 'Último teste';

  @override
  String get mailSettingsLastTestTip =>
      'Quando você mandou para si mesmo o último email de teste, desta tela ou do app.';

  @override
  String get mailSettingsNeverTested => 'Nunca enviado';

  @override
  String get mailSettingsTestSend => 'Enviar email de teste';

  @override
  String get mailSettingsTestSending => 'Enviando…';

  @override
  String mailSettingsTestWait(String seconds) {
    return 'De novo em $seconds s';
  }

  @override
  String get mailSettingsTestTip =>
      'Manda um email curto para o seu endereço, no idioma da tela — um a cada 30 segundos.';

  @override
  String mailSettingsTestSent(String address) {
    return 'O servidor aceitou o email de teste para $address. Ele deve chegar em instantes — olhe também a caixa de spam.';
  }

  @override
  String mailSettingsTestRateLimited(String seconds) {
    return 'Um teste a cada 30 segundos. De novo em $seconds s.';
  }

  @override
  String get mailSettingsHelpWhat =>
      'Um passo de workflow “Enviar um email” manda email para o dono do workflow, e para mais ninguém: o endereço é o que o seu provedor de identidade verificou, nunca um escrito no workflow. O corpo é Markdown, enviado como HTML seguro com uma cópia em texto puro.';

  @override
  String get mailSettingsHelpStates =>
      'Ligado: este servidor tem um servidor de email. Desligado: não tem — o servidor de email se configura em Variáveis de ambiente, grupo “Email e webhooks”, por quem cuida da máquina. O seu endereço aparece depois de um login que trouxe um email verificado.';

  @override
  String get mailSettingsHelpNotRecorded =>
      'Todo email enviado e todo teste vão para a trilha de auditoria com um resumo do endereço, nunca o endereço. A senha do servidor de email fica num arquivo no servidor.';

  @override
  String get mailSettingsHelpOpen => 'Ajuda';

  @override
  String get webhookSettingsTitle => 'Webhooks';

  @override
  String get webhookSettingsPurpose =>
      'Os endereços que os seus workflows podem chamar com o passo “Chamar um webhook”.';

  @override
  String get webhookSettingsSource =>
      'A lista vem do arquivo de allowlist da instalação: só quem cuida desta máquina a muda.';

  @override
  String get webhookSettingsReadOnly => 'Somente leitura';

  @override
  String get webhookSettingsReadOnlyTip =>
      'Mudar um webhook é editar a seção webhooks: do arquivo de allowlist na máquina; o servidor o relê no SIGHUP.';

  @override
  String get webhookSettingsLoading => 'Lendo os webhooks…';

  @override
  String get webhookSettingsCaption => 'Webhooks que você pode chamar';

  @override
  String webhookSettingsCount(int count) {
    return '$count webhooks';
  }

  @override
  String get webhookSettingsLabel => 'Nome';

  @override
  String get webhookSettingsLabelTip => 'O nome que a instalação deu ao webhook.';

  @override
  String get webhookSettingsOrigin => 'Origem';

  @override
  String get webhookSettingsOriginTip =>
      'Esquema, host e porta: um endereço deste webhook começa exatamente com isto.';

  @override
  String get webhookSettingsPathPrefix => 'Prefixo do caminho';

  @override
  String get webhookSettingsPathPrefixTip =>
      'O caminho de um endereço deste webhook tem de estar sob este prefixo.';

  @override
  String get webhookSettingsHeaders => 'Cabeçalhos fixos';

  @override
  String get webhookSettingsHeadersTip =>
      'Cabeçalhos que o servidor acrescenta a toda chamada. Só os nomes aparecem: os valores, segredos inclusive, nunca saem do servidor.';

  @override
  String get webhookSettingsNoHeaders => 'Nenhum';

  @override
  String get webhookSettingsEmpty => 'Nenhum webhook para você';

  @override
  String get webhookSettingsEmptyHelp =>
      'Quem cuida desta máquina lista os webhooks na seção webhooks: do arquivo de allowlist, dizendo quem pode usar cada um. Enquanto nenhum citar você, um workflow não pode chamar endereço algum.';

  @override
  String get webhookSettingsHelpWhat =>
      'Um passo de workflow “Chamar um webhook” manda um POST ou um PUT para um endereço dentro de uma destas entradas — a origem exata, o caminho sob o prefixo. Qualquer outro endereço deixa o workflow inválido.';

  @override
  String get webhookSettingsHelpStates =>
      'A lista mostra só as entradas que citam você. Um redirecionamento só é seguido para outro endereço da lista, e os cabeçalhos fixos não vão depois dele.';

  @override
  String get webhookSettingsHelpNotRecorded =>
      'Toda chamada vai para a trilha de auditoria com a entrada, o status e o tamanho da resposta — nunca o corpo nem o valor de um cabeçalho.';

  @override
  String get mailScreenTitle => 'Email e webhooks';
}

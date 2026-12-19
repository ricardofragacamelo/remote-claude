// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get appTitle => 'remote-claude';

  @override
  String get commonActionRetry => 'Try again';

  @override
  String get commonActionSignOut => 'Sign out';

  @override
  String get appMenuOpen => 'Open the menu';

  @override
  String get commonErrorUnexpected => 'Something went wrong on our side.';

  @override
  String get commonErrorOffline => 'The backend could not be reached.';

  @override
  String get commonErrorInvalidInput => 'The request was not valid.';

  @override
  String get commonErrorNotFound => 'That does not exist.';

  @override
  String get commonErrorForbidden => 'You are not allowed to do that.';

  @override
  String get commonErrorPayloadTooLarge => 'That is larger than the server accepts.';

  @override
  String get commonErrorRateLimited => 'Too many requests. Try again in a moment.';

  @override
  String commonErrorTraceLabel(String traceId) {
    return 'Trace $traceId';
  }

  @override
  String get authErrorUnauthenticated => 'Please sign in again.';

  @override
  String get authErrorTokenExpired => 'Your session expired.';

  @override
  String get authErrorInvalidState => 'The sign-in reply did not match the request.';

  @override
  String get authSignInTitle => 'Sign in to continue';

  @override
  String authSignInDescription(String agent) {
    return 'remote-claude runs $agent on your own machine, so it asks who you are first.';
  }

  @override
  String get authSignInAction => 'Sign in';

  @override
  String get authSignInPending => 'Finishing sign-in…';

  @override
  String get connectionErrorUnsupportedVersion =>
      'This build speaks an older protocol. Update the app.';

  @override
  String get connectionStatusIdle => 'Not connected';

  @override
  String get connectionStatusConnecting => 'Connecting…';

  @override
  String get connectionStatusReady => 'Connected';

  @override
  String get connectionStatusReconnecting => 'Reconnecting…';

  @override
  String get connectionStatusThrottled => 'Sent too fast — waiting as long as the server asked';

  @override
  String get connectionStatusClosed => 'Disconnected';

  @override
  String get sessionPingTitle => 'Round trip';

  @override
  String get sessionPingDescription =>
      'One command across every layer: the gateway, the use case, the rule, the database and back as an event.';

  @override
  String get sessionPingAction => 'Send ping';

  @override
  String get sessionPingPending => 'Waiting for the pong…';

  @override
  String get sessionPingEmpty => 'No round trip yet. Send one to see the whole chain work.';

  @override
  String sessionPingResult(int count, String at) {
    return 'Pong $count at $at';
  }

  @override
  String sessionPingSequence(int seq) {
    return 'Sequence $seq';
  }

  @override
  String sessionPingSessionLabel(String sessionId) {
    return 'Session $sessionId';
  }

  @override
  String get sessionErrorNotFound => 'That session no longer exists.';

  @override
  String sessionErrorInvalidSessionId(String sessionId) {
    return '$sessionId is not a session identifier.';
  }

  @override
  String get deviceStatusRegisteringTitle => 'Registering this device';

  @override
  String get deviceStatusRegisteringBody => 'Telling the backend which device this is.';

  @override
  String get deviceStatusPendingTitle => 'Waiting for approval';

  @override
  String get deviceStatusPendingBody =>
      'You can watch sessions from here. Approving a tool needs this device approved first, and that is done from the browser on your machine.';

  @override
  String deviceStatusPendingCode(String code) {
    return 'Verification code: $code. The browser shows the same code beside this device — check that they match before approving it. The code only helps you recognise this phone; it is not a password.';
  }

  @override
  String get deviceStatusRevokedTitle => 'This device was revoked';

  @override
  String get deviceStatusRevokedBody =>
      'It can no longer answer permission requests. Approve it again from the browser on your machine, or sign out.';

  @override
  String get deviceStatusUnknownTitle => 'This device is not registered';

  @override
  String get deviceStatusUnknownBody =>
      'You can watch sessions. Approving a tool is off until the registration goes through.';

  @override
  String get authErrorDeviceNotRegistered => 'This device is not approved yet.';

  @override
  String get authErrorDeviceRevoked => 'This device has been revoked.';

  @override
  String get authErrorDeviceNotFound => 'That device does not exist.';

  @override
  String get authErrorDeviceApprovalForbidden =>
      'A device cannot approve a device. Use the browser.';

  @override
  String get pushDeniedTitle => 'Notifications are off';

  @override
  String get pushDeniedBody =>
      'Without notifications, you will only see an approval request while this app is open. You can turn them on in the system settings.';

  @override
  String get pushDeniedAction => 'Open settings';

  @override
  String get pushUnavailableTitle => 'Notifications are not available';

  @override
  String get pushUnavailableBody =>
      'This build cannot receive notifications. Approval works while the app is open, and there is nothing to change in the system settings.';

  @override
  String get pushRotationFailedTitle => 'Notifications may not arrive';

  @override
  String get pushRotationFailedBody =>
      'This device got a new notification address and it could not be registered. Approval from away may not reach you until it is.';

  @override
  String get workspaceListTitle => 'Workspaces';

  @override
  String get workspaceListLoading => 'Loading folders';

  @override
  String get workspaceListEmptyTitle => 'No folders yet';

  @override
  String get workspaceListEmptyBody =>
      'Nothing is on the allowlist. It is set on the machine running the backend, not from here.';

  @override
  String get sessionTitle => 'Session';

  @override
  String get sessionEmptyTitle => 'Nothing yet';

  @override
  String get sessionEmptyBody => 'Send a prompt to start.';

  @override
  String get sessionPromptAction => 'Send';

  @override
  String get sessionPromptRefused => 'Not sent: this device is not connected.';

  @override
  String get sessionToolStatusRunning => 'Running';

  @override
  String get sessionToolStatusSucceeded => 'Done';

  @override
  String get sessionToolStatusFailed => 'Failed';

  @override
  String get sessionToolStatusDenied => 'Refused';

  @override
  String sessionToolRowDenied(String reason) {
    return 'Refused: $reason';
  }

  @override
  String get sessionToolRowAttachmentLink => 'Link';

  @override
  String sessionToolTitled(String name, String title) {
    return '$name · $title';
  }

  @override
  String sessionToolFileRead(String path) {
    return 'Read $path';
  }

  @override
  String sessionToolFileEdit(String path, String added, String removed) {
    return 'Edit $path (+$added −$removed)';
  }

  @override
  String sessionToolFileEditMany(String path) {
    return 'Edit $path (several changes)';
  }

  @override
  String sessionToolFileEditCell(String path) {
    return 'Edit the notebook $path';
  }

  @override
  String sessionToolFileWrite(String path, String lines) {
    return 'Write $path ($lines lines)';
  }

  @override
  String sessionToolShell(String command) {
    return 'Shell: $command';
  }

  @override
  String get sessionToolShellOutput => 'Read the output of a command';

  @override
  String sessionToolSearch(String pattern) {
    return 'Search for “$pattern”';
  }

  @override
  String sessionToolSearchIn(String pattern, String path) {
    return 'Search for “$pattern” in $path';
  }

  @override
  String sessionToolSearchFiles(String pattern) {
    return 'Find files $pattern';
  }

  @override
  String sessionToolWebFetch(String host) {
    return 'Fetch $host';
  }

  @override
  String sessionToolWebSearch(String query) {
    return 'Search the web for “$query”';
  }

  @override
  String sessionToolAgent(String type, String description) {
    return 'Subagent ($type): $description';
  }

  @override
  String sessionToolQuestion(String header) {
    return 'Asked: $header';
  }

  @override
  String sessionToolQuestions(String count) {
    return 'Asked $count questions';
  }

  @override
  String get sessionToolPlan => 'Present the plan';

  @override
  String sessionToolTasksWrite(String count) {
    return 'Updated the task list ($count tasks)';
  }

  @override
  String sessionToolTaskCreate(String subject) {
    return 'Added a task: $subject';
  }

  @override
  String sessionToolTaskUpdate(String id) {
    return 'Changed task #$id';
  }

  @override
  String sessionToolTaskGet(String id) {
    return 'Read task #$id';
  }

  @override
  String get sessionToolTaskList => 'Read the task list';

  @override
  String get sessionToolAnswer => 'Gave its answer';

  @override
  String sessionToolMcp(String server, String tool) {
    return '$server · $tool';
  }

  @override
  String sessionToolOther(String name) {
    return '$name';
  }

  @override
  String get sessionKindFileRead => 'Read file';

  @override
  String get sessionKindFileEdit => 'Edit file';

  @override
  String get sessionKindFileWrite => 'Write file';

  @override
  String get sessionKindFileDelete => 'Delete';

  @override
  String get sessionKindFileMove => 'Move';

  @override
  String get sessionKindSearch => 'Search';

  @override
  String get sessionKindShell => 'Shell';

  @override
  String get sessionKindShellOutput => 'Output';

  @override
  String get sessionKindWebFetch => 'Fetch';

  @override
  String get sessionKindWebSearch => 'Web search';

  @override
  String get sessionKindMcp => 'MCP';

  @override
  String get sessionKindAgent => 'Subagent';

  @override
  String get sessionKindQuestion => 'Question';

  @override
  String get sessionKindPlan => 'Plan';

  @override
  String get sessionKindTasks => 'Tasks';

  @override
  String get sessionKindAnswer => 'Answer';

  @override
  String get sessionKindOther => 'Tool';

  @override
  String sessionToolRowLabel(String tool, String status) {
    return '$tool — $status. Show the exact input';
  }

  @override
  String get sessionToolRowIn => 'IN';

  @override
  String get sessionToolRowOut => 'OUT';

  @override
  String get sessionToolRowInput => 'The exact input';

  @override
  String get sessionToolRowOutput => 'What it said';

  @override
  String get sessionToolRowOutputLoading => 'Loading the whole output…';

  @override
  String get sessionToolRowOutputFailed => 'The whole output did not load — this is only its end.';

  @override
  String sessionToolRowOutputTruncated(String size) {
    return 'The output had $size: only its start and its end are here, cut where it is marked.';
  }

  @override
  String get sessionToolRowOutputCut => '[… the middle of the output was left out here …]';

  @override
  String sessionDiffLabel(String name) {
    return 'Changes to $name';
  }

  @override
  String get sessionDiffLoading => 'Loading the diff…';

  @override
  String get sessionDiffUnchanged => 'The file already holds exactly this: nothing would change.';

  @override
  String get sessionErrorDiffNotApplicable =>
      'This call changes no file, so there is no change to show.';

  @override
  String diffHunksShowAll(int count) {
    return 'Show all $count lines';
  }

  @override
  String get sessionImageAttached => 'Attached image';

  @override
  String sessionImageAttachedWith(String details) {
    return 'Attached image ($details)';
  }

  @override
  String get sessionImageOpen => 'Open the image';

  @override
  String get sessionImageClose => 'Close';

  @override
  String sessionImageDescription(String agent) {
    return 'The image this prompt carried, as $agent received it.';
  }

  @override
  String get sessionImageLoading => 'Loading the image…';

  @override
  String get sessionImageAlt => 'The image attached to the prompt';

  @override
  String get sessionClosedByUser => 'Ended by whoever opened it.';

  @override
  String get sessionClosedCompleted => 'Finished on its own.';

  @override
  String get sessionClosedFailed => 'Ended after a failure.';

  @override
  String get sessionClosedAuditUnavailable => 'Ended because the audit trail could not be written.';

  @override
  String get sessionClosedShutdown => 'Ended because the backend stopped.';

  @override
  String get sessionClosedIdleTimeout =>
      'Ended after sitting idle too long. Resume it from the history.';

  @override
  String get permissionPageTitle => 'Permission';

  @override
  String permissionCardLabel(String tool) {
    return 'Permission for $tool';
  }

  @override
  String get permissionToolFileRead => 'Read a file';

  @override
  String get permissionToolFileEdit => 'Edit a file';

  @override
  String get permissionToolFileWrite => 'Write a file';

  @override
  String get permissionToolFileDelete => 'Delete a file';

  @override
  String get permissionToolFileMove => 'Move a file';

  @override
  String get permissionToolSearch => 'Search the files';

  @override
  String get permissionToolShell => 'Run a shell command';

  @override
  String get permissionToolShellOutput => 'Read a command\'s output';

  @override
  String get permissionToolWebFetch => 'Fetch a page';

  @override
  String get permissionToolWebSearch => 'Search the web';

  @override
  String get permissionToolMcp => 'Use an MCP tool';

  @override
  String get permissionToolAgent => 'Start a subagent';

  @override
  String permissionToolQuestion(String agent) {
    return 'Answer $agent\'s question';
  }

  @override
  String get permissionToolPlan => 'Approve the plan';

  @override
  String get permissionToolTasks => 'Change the task list';

  @override
  String get permissionToolOther => 'Use a tool';

  @override
  String permissionSubagentTitle(String subagent, String title) {
    return 'Subagent $subagent — $title';
  }

  @override
  String get permissionRiskRead => 'Reads something';

  @override
  String get permissionRiskWrite => 'Changes a file';

  @override
  String get permissionRiskDestructive => 'Could destroy something';

  @override
  String get permissionCommandLabel => 'Exactly what will run';

  @override
  String permissionRemaining(int seconds) {
    return '$seconds s left — then it is refused';
  }

  @override
  String get permissionScopeOnce => 'Allow once';

  @override
  String get permissionScopeOnceHint => 'Only this command, only now.';

  @override
  String get permissionScopeSession => 'Allow for this session';

  @override
  String get permissionScopeSessionHint => 'Every identical request, until this session ends.';

  @override
  String get permissionDeny => 'Refuse';

  @override
  String get permissionExtend => 'Give me more time';

  @override
  String get permissionExtendExhausted => 'This request cannot be extended again.';

  @override
  String get permissionSending => 'Sending your answer…';

  @override
  String get permissionConfirmTitle => 'This could destroy something. Allow it anyway?';

  @override
  String get permissionConfirmAction => 'Yes, allow it';

  @override
  String get permissionConfirmCancel => 'Go back';

  @override
  String get permissionLockReason => 'Confirm it is you to allow this command on your computer';

  @override
  String get permissionLockRefused =>
      'It was not confirmed that this is your phone. Nothing was sent.';

  @override
  String get permissionNoLockTitle => 'This phone has no screen lock';

  @override
  String get permissionNoLockBody =>
      'A phone without a fingerprint, PIN, pattern or password cannot approve commands. Set a screen lock in the system settings. You can still refuse and watch.';

  @override
  String get permissionNotSent =>
      'Your answer did not leave: the connection is down. Try again when it is back.';

  @override
  String get permissionOffline => 'No connection: answering waits for it to come back.';

  @override
  String get permissionConnecting => 'Connecting to the session before you can answer…';

  @override
  String get permissionDeviceBlocked =>
      'This phone cannot answer until it is approved in the browser.';

  @override
  String get permissionCheckingTitle => 'Checking this request with the server…';

  @override
  String get permissionGoneTitle => 'This request no longer exists';

  @override
  String get permissionGoneBody =>
      'The session it belonged to has ended, or the server restarted. There is nothing left to answer.';

  @override
  String get permissionOpenSession => 'Open the session';

  @override
  String get permissionOutcomeAllowedWeb => 'Allowed in the browser.';

  @override
  String get permissionOutcomeRefusedWeb => 'Refused in the browser.';

  @override
  String get permissionOutcomeAllowedPhone => 'Allowed from a phone.';

  @override
  String get permissionOutcomeRefusedPhone => 'Refused from a phone.';

  @override
  String get permissionOutcomeAllowed => 'Allowed.';

  @override
  String get permissionOutcomeRefused => 'Refused.';

  @override
  String get permissionOutcomeAllowedByRule =>
      'Allowed by one of your rules, without asking anybody.';

  @override
  String get permissionOutcomeRefusedByRule =>
      'Refused by one of your rules, without asking anybody.';

  @override
  String get permissionRefusedReadOnly => 'Refused: the session is read-only';

  @override
  String get permissionOutcomeAllowedBySessionPolicy =>
      'Allowed automatically — approved in advance by the workflow.';

  @override
  String get permissionRefusedRulesOnly =>
      'Refused: the session runs on your rules alone, with nobody to ask';

  @override
  String get permissionOutcomeAllowedByAllowAll =>
      'Allowed by Allow everything, without asking anybody.';

  @override
  String get permissionReachLabel => 'How far';

  @override
  String get permissionReachExact => 'Exactly this';

  @override
  String get permissionReachPrefix => 'Commands that start the same way';

  @override
  String get permissionReachTool => 'Any use of this tool';

  @override
  String get permissionOutcomeExpired => 'Refused automatically: nobody answered in time.';

  @override
  String get approvalLockTitle => 'Ask for fingerprint or PIN before approving';

  @override
  String get approvalLockBody => 'On by default. Refusing never asks.';

  @override
  String get permissionErrorRequestNotFound => 'That request is no longer open.';

  @override
  String get permissionErrorRequestExpired => 'That request ran out of time.';

  @override
  String get permissionErrorNotOwned => 'That request is not yours to answer.';

  @override
  String get permissionScopeProject => 'Don\'t ask again in this project';

  @override
  String permissionScopeProjectHint(String duration) {
    return 'Matching requests in this project run without asking, for $duration.';
  }

  @override
  String get permissionScopeAlways => 'Don\'t ask again anywhere';

  @override
  String permissionScopeAlwaysHint(String duration) {
    return 'Matching requests in any of your projects run without asking, for $duration.';
  }

  @override
  String permissionRuleDays(int days) {
    return '$days days';
  }

  @override
  String permissionRuleHours(int hours) {
    return '$hours hours';
  }

  @override
  String get permissionPersistTitle => 'Stop asking about this?';

  @override
  String permissionPersistProject(String agent, String duration) {
    return '$agent will run what matches the rule below in this project without asking you, for $duration.';
  }

  @override
  String permissionPersistAlways(String agent, String duration) {
    return '$agent will run what matches the rule below in any of your projects without asking you, for $duration.';
  }

  @override
  String get permissionPersistRevocable =>
      'You can take it back at any time from your rules. Revoking takes effect on the next request, in every open session.';

  @override
  String get permissionPersistOpenRules => 'See your rules';

  @override
  String get permissionPersistConfirm => 'Allow and stop asking';

  @override
  String get permissionErrorRuleNotFound => 'That rule does not exist.';

  @override
  String permissionQuestionLabel(String agent) {
    return '$agent\'s question';
  }

  @override
  String permissionQuestionProgress(int n, int total) {
    return 'Question $n of $total';
  }

  @override
  String get permissionQuestionAnswered => 'answered';

  @override
  String get permissionQuestionOther => 'Other';

  @override
  String get permissionQuestionOtherPlaceholder => 'Type your answer…';

  @override
  String get permissionQuestionRecommended => 'Recommended';

  @override
  String get permissionQuestionPreview => 'Preview';

  @override
  String get permissionQuestionSeePreview => 'See preview';

  @override
  String get permissionQuestionBack => 'Back';

  @override
  String get permissionQuestionNext => 'Next';

  @override
  String get permissionQuestionSubmit => 'Send answers';

  @override
  String get permissionQuestionDecline => 'Don\'t answer';

  @override
  String permissionQuestionDeclineReason(String agent) {
    return 'Why not? $agent reads this (optional)';
  }

  @override
  String get permissionQuestionDeclineConfirm => 'Send without answering';

  @override
  String get permissionQuestionDeclineBack => 'Back to the questions';

  @override
  String get permissionQuestionExpired => 'This question ran out of time. Nothing was sent.';

  @override
  String permissionQuestionMalformed(String agent) {
    return '$agent\'s question could not be read, so it cannot be answered here. Declining tells $agent so.';
  }

  @override
  String get permissionQuestionWaiting => 'Waiting for your answer to a question';

  @override
  String permissionQuestionPill(String agent, String count) {
    return '$agent asked you something ($count)';
  }

  @override
  String get permissionQuestionPending => 'Waiting for an answer';

  @override
  String permissionQuestionDeclined(String reason) {
    return 'Not answered: $reason';
  }

  @override
  String get permissionQuestionAnsweredElsewhere => 'Answered elsewhere';

  @override
  String get permissionErrorAnswersInvalid =>
      'Those answers do not fit the question. Check each one and send again.';

  @override
  String permissionQuestionOtherAnswer(String text) {
    return 'Other: $text';
  }

  @override
  String get rulesTitle => 'Your rules';

  @override
  String get rulesOpen => 'Rules you granted';

  @override
  String get rulesReload => 'Read the list again';

  @override
  String rulesDescription(String agent) {
    return 'What $agent may do on this machine without asking you first. Revoking takes effect on the next request, in every open session.';
  }

  @override
  String get rulesLoading => 'Loading your rules…';

  @override
  String get rulesEmptyTitle => 'No rules yet';

  @override
  String rulesEmptyBody(String agent) {
    return 'A rule is created when you answer a request with “don\'t ask again”. Until then, $agent asks you every time.';
  }

  @override
  String get rulesScopeProject => 'In one project';

  @override
  String get rulesScopeAlways => 'In every project';

  @override
  String get rulesDecisionAllow => 'runs without asking';

  @override
  String get rulesDecisionDeny => 'refused without asking';

  @override
  String get rulesStatusActive => 'Active';

  @override
  String get rulesStatusExpired => 'Expired';

  @override
  String get rulesStatusUnknown => 'Unknown state';

  @override
  String get rulesStatusDisabled => 'Disabled';

  @override
  String rulesDisabledExplanation(String agent) {
    return 'Written for $agent in a form this version cannot translate: it no longer applies. Create it again if you still want it.';
  }

  @override
  String rulesRowLabel(String pattern) {
    return 'Rule $pattern';
  }

  @override
  String rulesToolDecision(String tool, String decision) {
    return '$tool · $decision';
  }

  @override
  String rulesProject(String path) {
    return 'Project: $path';
  }

  @override
  String rulesGranted(String who, String at) {
    return 'Granted by $who on $at';
  }

  @override
  String rulesValidUntil(String at) {
    return 'Valid until $at';
  }

  @override
  String rulesExpiredOn(String agent, String at) {
    return 'Expired on $at. $agent asks you again.';
  }

  @override
  String rulesExpiringSoon(String agent, String at) {
    return 'Expires soon: after $at, $agent will ask you again.';
  }

  @override
  String get rulesRevoke => 'Revoke';

  @override
  String get rulesRevoking => 'Revoking…';

  @override
  String workspaceErrorNotAllowed(String path) {
    return 'This installation does not allow $path.';
  }

  @override
  String get workspaceErrorForbidden => 'That folder is not yours to open.';

  @override
  String sessionErrorLimitReached(String limit) {
    return 'This machine is already running $limit sessions, which is as many as it allows. End one and try again.';
  }

  @override
  String usageErrorBudgetExceeded(String spent, String limit) {
    return 'A usage budget is used up: $spent of $limit spent in this period. New prompts are refused until it turns.';
  }

  @override
  String sessionErrorAgentUnavailable(String agent) {
    return '$agent stopped responding on this machine.';
  }

  @override
  String get transcriptErrorNotFound =>
      'That conversation does not exist, or it is not yours to read.';

  @override
  String transcriptErrorInvalidSessionId(String sessionId) {
    return '$sessionId is not a conversation identifier.';
  }

  @override
  String transcriptErrorAgentUnavailable(String agent) {
    return '$agent could not read its history on this machine.';
  }

  @override
  String transcriptErrorAgentTimeout(String agent) {
    return '$agent took too long to read its history. Try again.';
  }

  @override
  String get transcriptErrorCursorStale =>
      'This conversation changed while you were reading it. Reload it from the latest messages.';

  @override
  String transcriptErrorFollowLimit(String limit) {
    return 'Too many conversations are being followed right now ($limit at most). This one stays readable, but it will not update by itself.';
  }

  @override
  String get transcriptErrorFollowLiveHere =>
      'This conversation is open in a live session here. Open that session to see it as it goes.';

  @override
  String transcriptErrorImageTypeUnsupported(String mediaType) {
    return 'This image cannot be shown here: $mediaType is not a type the server serves.';
  }

  @override
  String get transcriptErrorImageTooLarge => 'This image is too large to show here.';

  @override
  String get historyListTitle => 'History';

  @override
  String get historyListLoading => 'Loading conversations';

  @override
  String get historyListEmptyTitle => 'No conversations in this folder';

  @override
  String get historyListEmptyBody =>
      'Nothing has been said here yet — from this app, the editor or the terminal. Open a session on this folder from the folder list to start one.';

  @override
  String get historyOriginOurs => 'Opened from this app';

  @override
  String get historyOriginExternal => 'Began outside this app';

  @override
  String historyLastActive(String at) {
    return 'Last active $at';
  }

  @override
  String historyBranch(String branch) {
    return 'Branch $branch';
  }

  @override
  String get historyUntitled => 'Untitled conversation';

  @override
  String get historyLoadMore => 'Load more';

  @override
  String get historyLoadingMore => 'Loading…';

  @override
  String get historyConversationTitle => 'Conversation';

  @override
  String get historyConversationLoading => 'Loading the conversation';

  @override
  String get historyConversationEmptyTitle => 'Nothing said in this conversation';

  @override
  String get historyConversationEmptyBody =>
      'It has no messages to show. Resume it to say something.';

  @override
  String get historyLoadEarlier => 'Load earlier messages';

  @override
  String get historyResumeAction => 'Continue this conversation';

  @override
  String get historyResumePending => 'Resuming…';

  @override
  String get historyResumeOffline =>
      'Resuming needs the connection to the backend, and this device is not connected.';

  @override
  String get historyResumeNotSent =>
      'The conversation was not resumed: this device is not connected.';

  @override
  String get historyExternalNote =>
      'This conversation began outside this app. Resuming it here continues it under a new id: the editor or terminal it came from will not see the answers given here.';

  @override
  String get historyExternalNoteTitle => 'Started outside this app';

  @override
  String get historyActiveElsewhereNote =>
      'Something else wrote this conversation a moment ago — the editor or a terminal may have it open. Continuing it here makes a copy, and the two will diverge.';

  @override
  String get historyActiveElsewhereNoteTitle => 'Written elsewhere a moment ago';

  @override
  String get historyFollowWorking => 'Working in another client…';

  @override
  String historyFollowWorkingHelp(String agent) {
    return 'This is an inference, not something $agent reported: the conversation\'s last entry leaves the turn open — a tool without its result, a thought, or a prompt without an answer — and something wrote it a moment ago. The history does not record the state of a turn, and nothing here says which client it is.';
  }

  @override
  String get historyFollowNewerOne => '1 new';

  @override
  String historyFollowNewer(int count) {
    return '$count new';
  }

  @override
  String historyFollowNewerLabel(String newer) {
    return 'Go to the end — $newer';
  }

  @override
  String get sessionForkTitle => 'Continue a conversation that is being written now?';

  @override
  String get sessionForkDescription =>
      'Something else — the editor or a terminal — wrote this conversation a moment ago. Continuing it here makes a copy under a new id; the other one keeps going on its own, and the two will diverge.';

  @override
  String get sessionForkCancel => 'Cancel';

  @override
  String get sessionForkConfirm => 'Continue as a copy';

  @override
  String get sessionHistoryLoading => 'Loading what was said before';

  @override
  String sessionErrorUnknownCommand(String agent, String command) {
    return '$command is not a command $agent offers on this machine.';
  }

  @override
  String sessionErrorAgentTimeout(String agent) {
    return '$agent took too long to answer. Try again.';
  }

  @override
  String engineErrorCapabilityUnavailable(String agent) {
    return '$agent cannot do this.';
  }

  @override
  String get engineNameFallback => 'The agent';

  @override
  String get sessionErrorResumeTimeout =>
      'The backend did not answer the resume. Check the connection and try again.';

  @override
  String get sessionErrorLocked =>
      'The session is busy: a turn is running or another undo is in progress. Try again once it is idle.';

  @override
  String get sessionErrorRewindTargetUnknown => 'That undo point does not belong to this session.';

  @override
  String sessionErrorRewindIncomplete(String failed) {
    return 'Some files could not be put back ($failed). Each of them was left exactly as it was.';
  }

  @override
  String get sessionCommandsTitle => 'Commands';

  @override
  String sessionCommandsDescription(String agent) {
    return 'What $agent offers on this machine. The prompt box accepts any command, listed here or not.';
  }

  @override
  String get sessionCommandsSearch => 'Search commands';

  @override
  String get sessionCommandsSuggested => 'Suggested';

  @override
  String get sessionCommandsAll => 'All commands';

  @override
  String get sessionCommandsLoading => 'Loading commands';

  @override
  String get sessionCommandsEmptyTitle => 'No commands on this machine';

  @override
  String sessionCommandsEmptyBody(String agent) {
    return '$agent here offers no commands. You can still type anything in the prompt box.';
  }

  @override
  String sessionCommandsNoMatch(String query) {
    return 'No command matches “$query”.';
  }

  @override
  String get sessionUndoTitle => 'Undo file changes';

  @override
  String get sessionUndoDescription =>
      'Put the files this session wrote back to how they were before one of its turns. A file changed outside the session stays as it is.';

  @override
  String get sessionUndoLoading => 'Loading undo points';

  @override
  String get sessionUndoEmptyTitle => 'Nothing to undo yet';

  @override
  String get sessionUndoEmptyBody =>
      'Every turn that writes files becomes a point this session can go back to.';

  @override
  String get sessionUndoUntitled => 'Untitled turn';

  @override
  String sessionUndoPointAt(String date, String time) {
    return '$date at $time';
  }

  @override
  String sessionUndoFileCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count files',
      one: '1 file',
      zero: 'No files',
    );
    return '$_temp0';
  }

  @override
  String sessionUndoConfirmTitle(String label) {
    return 'Go back to before “$label”';
  }

  @override
  String get sessionUndoGoesBack => 'Goes back';

  @override
  String get sessionUndoStays => 'Stays as it is';

  @override
  String get sessionUndoAlready => 'Already as it was';

  @override
  String get sessionUndoRestore => 'Its content before the turn is put back';

  @override
  String get sessionUndoDelete => 'Deleted: this turn created it';

  @override
  String get sessionUndoReasonModifiedOutside => 'Changed outside the session after it wrote it';

  @override
  String get sessionUndoReasonNotRestorable => 'Too large or unreadable to have been saved';

  @override
  String get sessionUndoReasonUnsafePath =>
      'No longer a regular file, or its folder no longer resolves';

  @override
  String get sessionUndoReasonNoBaseline => 'Nothing records how the session left it';

  @override
  String get sessionUndoReasonOther => 'Kept for a reason this app does not know';

  @override
  String get sessionUndoNothingToRevert =>
      'Nothing would change: no file of this point can go back.';

  @override
  String get sessionUndoConfirm => 'Undo';

  @override
  String get sessionUndoPending => 'Undoing…';

  @override
  String get sessionUndoBack => 'Back to the undo points';

  @override
  String get sessionUndoBusy =>
      'Undo is available only while the session is idle. Wait for the turn to finish.';

  @override
  String get sessionUndoClosed =>
      'This session is closed, so its files can no longer be undone from here.';

  @override
  String get sessionUndoOffline =>
      'Undoing needs the connection to the backend, and this device is not connected.';

  @override
  String get sessionUndoNotSent => 'Nothing was undone: this device is not connected.';

  @override
  String get sessionUndoDoneTitle => 'The undo is done';

  @override
  String get sessionUndoReverted => 'Put back';

  @override
  String get sessionUndoRestored => 'Restored to how it was before the turn';

  @override
  String get sessionUndoDeleted => 'Deleted: the turn had created it';

  @override
  String get sessionUndoFailed => 'Could not be put back';

  @override
  String get diagnosticsTitle => 'Diagnostics';

  @override
  String get diagnosticsConnectionLabel => 'Connection';

  @override
  String get diagnosticsCredentialLabel => 'Sign-in';

  @override
  String get diagnosticsCredentialPresent => 'Signed in';

  @override
  String get diagnosticsCredentialAbsent => 'Not signed in';

  @override
  String get diagnosticsVersionLabel => 'Version';

  @override
  String get diagnosticsDebugLabel => 'Detailed logging';

  @override
  String get diagnosticsDebugDescription =>
      'Records every exchange with the server while this screen is open. It switches itself off when you leave.';

  @override
  String get diagnosticsDebugAlwaysOn => 'Always on in a development build.';

  @override
  String sessionEndedResumes(String agent) {
    return 'Sending a prompt resumes it, in a new process of $agent on this machine.';
  }

  @override
  String get sessionEndedResumeAndSend => 'Resume and send';

  @override
  String get sessionEndedResuming => 'Resuming the conversation…';

  @override
  String get commonActionShowAll => 'Show all of it';

  @override
  String sessionTurnLine(String costUsd, String seconds) {
    return 'Turn ended: $costUsd USD · $seconds s';
  }

  @override
  String sessionTurnLineNoCost(String seconds) {
    return 'Turn ended: $seconds s';
  }

  @override
  String get sessionToolRowTrail => 'See it in the audit trail';

  @override
  String get sessionSubagentLoading => 'Loading what the subagent said…';

  @override
  String get sessionSubagentNothing => 'The history keeps nothing the subagent said.';

  @override
  String get sessionSubagentLabel => 'What the subagent said';

  @override
  String sessionTurnTokensIn(String count) {
    return '$count in';
  }

  @override
  String sessionTurnTokensOut(String count) {
    return '$count out';
  }

  @override
  String sessionTurnTokensCache(String count) {
    return '$count cache';
  }

  @override
  String get sessionTurnNoTokens => 'no token count';

  @override
  String get sessionTurnOutcomeLimitReached => 'The turn did not finish: turn limit reached';

  @override
  String get sessionTurnOutcomeBudgetExceeded =>
      'The turn did not finish: the session\'s budget ran out';

  @override
  String get sessionTurnOutcomeFailed => 'The turn failed, with no answer';

  @override
  String get sessionTurnOutcomeCancelled => 'The turn was cancelled';

  @override
  String get sessionCompactedManual => 'Compacted on request: what came before is a summary now';

  @override
  String get sessionCompactedAuto =>
      'Compacted on its own, the context was full: what came before is a summary now';

  @override
  String sessionCompactedManualTokens(String tokens) {
    return 'Compacted on request: $tokens tokens before are a summary now';
  }

  @override
  String sessionCompactedAutoTokens(String tokens) {
    return 'Compacted on its own, the context was full: $tokens tokens before are a summary now';
  }

  @override
  String get sessionCompactedSummary => 'See summary';

  @override
  String sessionInjectedInstructions(String name) {
    return '$name loaded';
  }

  @override
  String get sessionInjectedOther => 'The agent added content here';

  @override
  String sessionNoticeModelSwitched(String to, String from) {
    return 'Answered by $to instead of $from';
  }

  @override
  String sessionNoticeRequestRetrying(String attempt, String maxAttempts) {
    return 'Trying again — attempt $attempt of $maxAttempts';
  }

  @override
  String get sessionNoticeUsageLimited =>
      'Close to the usage limit of this account. Sessions go on; the Usage screen shows each window and when it resets.';

  @override
  String get sessionNoticeUsageNear =>
      'Close to the usage limit of this account. Sessions go on; the Usage screen shows each window and when it resets.';

  @override
  String get sessionNoticeUsageReached =>
      'The usage limit of this account was reached. New turns wait until it resets; the Usage screen says when.';

  @override
  String sessionNoticeAgentStopping(String reason) {
    return 'The agent is stopping ($reason)';
  }

  @override
  String get sessionNoticeMemoryRecalled => 'The agent read saved memories';

  @override
  String get sessionNoticeConversationReset => 'The agent started a new conversation';

  @override
  String sessionNoticeRepeated(int count) {
    return '×$count';
  }

  @override
  String get sessionNoticeTruncated => 'Cut — the full text is longer than this build keeps';

  @override
  String get sessionNoticeKindCommandOutput => 'Command output';

  @override
  String get sessionNoticeKindAgentInfo => 'A message from the agent';

  @override
  String get sessionNoticeKindAgentNotification => 'A notification from the agent';

  @override
  String get sessionNoticeKindAgentStopping => 'The agent is stopping';

  @override
  String get sessionNoticeKindModelSwitched => 'The model changed';

  @override
  String get sessionNoticeKindModelRefused => 'The model refused to answer';

  @override
  String get sessionNoticeKindRequestRetrying => 'Trying the request again';

  @override
  String get sessionNoticeKindUsageLimited => 'Usage limit';

  @override
  String get sessionNoticeKindTurnFailed => 'The turn ended in error';

  @override
  String get sessionNoticeKindCompactionFailed => 'Compaction failed';

  @override
  String get sessionNoticeKindAuthFailed => 'Authentication failed';

  @override
  String sessionNoticeKindUnknown(String detail) {
    return 'The agent sent something this build does not show ($detail)';
  }

  @override
  String sessionNoticeReasonUnknownEvent(String detail) {
    return 'This build does not show a kind of content from the session ($detail). Update the app.';
  }

  @override
  String sessionNoticeReasonUnknownValue(String detail) {
    return 'A value this build does not recognise arrived ($detail)';
  }

  @override
  String sessionNoticeReasonMalformed(String detail) {
    return 'The session sent something this build could not read ($detail)';
  }

  @override
  String sessionMessageUnknownBlock(String blockType) {
    return 'Content of a kind this build does not show ($blockType)';
  }

  @override
  String get thinkingLive => 'Thinking…';

  @override
  String get thinkingDone => 'Thought';

  @override
  String thinkingTook(String seconds) {
    return 'Thought for $seconds s';
  }

  @override
  String thinkingTookMinutes(String minutes, String seconds) {
    return 'Thought for $minutes min $seconds s';
  }

  @override
  String thinkingTookUpTo(String seconds) {
    return 'Thought for up to $seconds s';
  }

  @override
  String thinkingTookUpToMinutes(String minutes, String seconds) {
    return 'Thought for up to $minutes min $seconds s';
  }

  @override
  String get thinkingHidden => 'Thought — the model did not show it';

  @override
  String get thinkingNothingShown => 'The model thought here and did not show what it thought.';

  @override
  String get draftTitle => 'A new conversation';

  @override
  String draftDescription(String agent) {
    return 'Nothing runs until you send the first prompt: then a session of $agent opens in this folder, with what you chose below.';
  }

  @override
  String get draftCommands => 'Type / for the commands and skills of this installation.';

  @override
  String get draftDefaultModel =>
      'The models of this installation appear once a session of this folder has run; until then, the installation\'s default is used.';

  @override
  String get draftStarting => 'Opening the session…';

  @override
  String draftCatalogFailed(String reason) {
    return 'The choices of this installation could not be read, so the conversation starts with its defaults: $reason';
  }

  @override
  String get composerBoxLabel => 'Prompt';

  @override
  String composerPlaceholder(String agent) {
    return 'Ask $agent to do something in this folder…';
  }

  @override
  String get composerPlaceholderUnnamed => 'Ask the agent to do something in this folder…';

  @override
  String get composerQueue => 'Add to queue';

  @override
  String composerQueued(String agent) {
    return '$agent is working: what you send now waits in the queue and runs next.';
  }

  @override
  String get composerStop => 'Stop';

  @override
  String get composerEmpty => 'Write a prompt to send.';

  @override
  String get composerSlash => 'Commands and skills (/)';

  @override
  String get composerMore => 'More choices: the model, the effort and the context';

  @override
  String get composerRefusalClose => 'Close this message';

  @override
  String composerBlocked(String reason) {
    return 'Nothing can be sent right now: $reason';
  }

  @override
  String composerChoice(String label, String value) {
    return '$label: $value';
  }

  @override
  String get composerChoicePending => 'Changing…';

  @override
  String get engineLabel => 'Agent';

  @override
  String get engineDefault => 'Installation default';

  @override
  String get modeLabel => 'Mode';

  @override
  String get modeAsk => 'Ask me';

  @override
  String modeAskDescription(String agent) {
    return '$agent asks before every tool that needs your word.';
  }

  @override
  String get modeAcceptEdits => 'Accept edits';

  @override
  String modeAcceptEditsDescription(String agent) {
    return '$agent edits and writes files without asking; it still asks before anything else.';
  }

  @override
  String modeAcceptEditsWarning(String agent) {
    return '$agent will edit and write files without asking you — and without the preview of the change.';
  }

  @override
  String get modeReadOnly => 'Read only';

  @override
  String modeReadOnlyDescription(String agent) {
    return '$agent reads and plans without changing anything: nothing that writes files or runs commands is allowed.';
  }

  @override
  String get modeAllowAll => 'Allow everything';

  @override
  String modeAllowAllDescription(String agent) {
    return '$agent runs every tool without asking, except what one of your rules refuses. Its questions to you still come.';
  }

  @override
  String modeAllowAllWarning(String agent) {
    return '$agent will run any command on this machine without asking you, until you change the mode.';
  }

  @override
  String get modelLabel => 'Model';

  @override
  String get modelDefault => 'Installation default';

  @override
  String modelsFailed(String reason) {
    return 'The models of this installation could not be read: $reason';
  }

  @override
  String get modelsLoading => 'Loading the models';

  @override
  String get effortLabel => 'Effort';

  @override
  String get effortDefault => 'Default effort';

  @override
  String get effortLow => 'Low';

  @override
  String get effortMedium => 'Medium';

  @override
  String get effortHigh => 'High';

  @override
  String get effortXhigh => 'Extra high';

  @override
  String get effortMax => 'Maximum';

  @override
  String effortReadOnly(String agent) {
    return 'The effort is chosen when a conversation starts. Changing it in a running one would stop $agent from asking before each tool.';
  }

  @override
  String get effortUnknown => 'As it started';

  @override
  String get queueTitle => 'Waiting prompts';

  @override
  String get queueDescription =>
      'These run one after the other, as their own turns, when the turn running ends.';

  @override
  String queueCancel(String position) {
    return 'Take prompt $position out of the queue';
  }

  @override
  String queuePosition(String position) {
    return '#$position';
  }

  @override
  String get queueFromWeb => 'from a browser';

  @override
  String get queueFromMobile => 'from the phone';

  @override
  String get queueFromOther => 'from another client';

  @override
  String contextLabel(String percentage) {
    return 'Context window $percentage% used';
  }

  @override
  String contextPercentage(String percentage) {
    return '$percentage%';
  }

  @override
  String contextWindow(String total, String max) {
    return '$total of $max tokens';
  }

  @override
  String contextTokens(String tokens) {
    return '$tokens tokens';
  }

  @override
  String get contextNear =>
      'The conversation is near the limit of its context. Compacting it keeps it going.';

  @override
  String get contextCompact => 'Compact the conversation';

  @override
  String get contextCompacting => 'Compacting…';

  @override
  String get contextUnavailable => 'The use of the context could not be read.';

  @override
  String get contextLoading => 'Reading the context';

  @override
  String get contextSystem => 'System prompt';

  @override
  String get contextTools => 'Tools';

  @override
  String get contextMessages => 'Messages';

  @override
  String get contextMemory => 'Memory files';

  @override
  String get contextFree => 'Free space';

  @override
  String get contextReserved => 'Reserved for compaction';

  @override
  String get sessionErrorQueuedPromptStarted =>
      'That prompt has already started. Interrupt the turn to stop it.';

  @override
  String get sessionErrorQueuedPromptNotFound => 'That prompt is no longer in the queue.';

  @override
  String sessionErrorEffortUnsupported(String model, String level) {
    return '$model does not take the effort level $level.';
  }

  @override
  String get sessionStandingConnected => 'Connected';

  @override
  String get sessionStandingReconnecting => 'Reconnecting';

  @override
  String get sessionStandingRunning => 'Running';

  @override
  String get sessionStandingWaiting => 'Waiting for you';

  @override
  String get sessionStandingEnded => 'Ended';

  @override
  String sessionStandingOpen(String standing) {
    return 'Status: $standing. Open the details of the session';
  }

  @override
  String get sessionDotConnected => 'Connected — nothing running';

  @override
  String get sessionDotReconnecting => 'Reconnecting…';

  @override
  String sessionDotRunning(String agent) {
    return '$agent is working';
  }

  @override
  String sessionDotWaiting(String agent) {
    return '$agent is waiting for your answer';
  }

  @override
  String get sessionDotEnded => 'The session ended';

  @override
  String sessionDotSession(String sessionId) {
    return 'Session $sessionId';
  }

  @override
  String get sessionStatusTitle => 'The session';

  @override
  String get sessionStatusDescription =>
      'How it stands, which session it is, and what it has cost since it opened.';

  @override
  String sessionStatusCost(String cost, String turns) {
    return 'This session has cost $cost since it opened, over $turns turn(s)';
  }

  @override
  String get sessionStatusNoCost => 'No turn has ended yet, so there is no cost to say.';

  @override
  String sessionStatusCostNotReported(String agent) {
    return '$agent does not report what its turns cost.';
  }

  @override
  String sessionMcpSummary(int fine, int count) {
    return '$fine of $count MCP server(s) connected';
  }

  @override
  String get sessionMcpTitle => 'MCP servers';

  @override
  String get sessionMcpConnected => 'Connected';

  @override
  String get sessionMcpFailed => 'Failed';

  @override
  String get sessionMcpNeedsAuth => 'Needs sign-in';

  @override
  String get sessionMcpPending => 'Connecting';

  @override
  String get sessionMcpDisabled => 'Turned off';

  @override
  String get sessionMenuRules => 'Permission rules';

  @override
  String get sessionMenuUndo => 'Undo file changes…';

  @override
  String get sessionMenuCopyId => 'Copy the session id';

  @override
  String get sessionMenuCopied => 'The session id was copied.';

  @override
  String sessionMenuCopyConversationId(String agent) {
    return 'Copy the $agent conversation id';
  }

  @override
  String sessionMenuConversationIdCopied(String agent) {
    return 'The $agent conversation id was copied.';
  }

  @override
  String sessionMenuCopyFailed(String sessionId) {
    return 'The id could not be copied. Select it and copy it by hand: $sessionId';
  }

  @override
  String get sessionMenuHelp => 'Help about this screen';

  @override
  String get sessionMenuEnd => 'End session';

  @override
  String get sessionMenuEndEnded => 'The session has already ended.';

  @override
  String get sessionCloseTitle => 'End this session?';

  @override
  String sessionCloseDescription(String agent) {
    return '$agent stops on this machine. What it wrote stays on disk, but the undo of its file changes goes with the session. The conversation stays in the history, and can be resumed.';
  }

  @override
  String get sessionCloseKeep => 'Keep it running';

  @override
  String get sessionCloseConfirm => 'End the session';

  @override
  String get sessionHistoryOpen => 'Conversations of this folder';

  @override
  String get sessionHistoryUnknown => 'The folder of this session is not known yet';

  @override
  String get sessionHelpTitle => 'The session screen';

  @override
  String get sessionHelpIntro =>
      'Only the conversation scrolls. The box stays at the bottom, over the keyboard, with what holds for the next prompt under it; what the session is doing is said in the conversation itself, in the order it happened.';

  @override
  String get sessionHelpBarHeading => 'The bar under the box';

  @override
  String sessionHelpBar(String agent) {
    return 'In this order: / lists the commands and skills; then the mode, the model, the effort and the share of the context window used — with Compact inside it — and send. While $agent works, send puts what you wrote in the queue, and Stop stands beside it; with the box empty, the button itself is Stop. The effort is chosen in a new conversation only. On a narrow screen, the model, the effort and the context move into the … of the bar.';
  }

  @override
  String get sessionHelpMenuHeading => 'The menu of the session';

  @override
  String get sessionHelpMenu =>
      'The ☰ at the start of the top bar opens the side menu: the sessions of this folder open in the app, with a new one and the screen of the folder; then what is done to the whole session, and seldom: end it — it asks first —, undo its file changes, copy its id, the conversations of this folder; and the permission rules and this help. The ☰ lights up when another session of this folder waits for you. The tree on the right of the bar opens the files of the folder.';

  @override
  String get sessionHelpStatusHeading => 'The status';

  @override
  String get sessionHelpStatus =>
      'The chip of the top bar says how the session stands, by colour and by word: connected, reconnecting, running, waiting for you, or ended. Tap it for the id of the session, with the way to copy it, and what it has cost since it opened.';

  @override
  String sessionHelpWorkingHeading(String agent) {
    return 'While $agent works';
  }

  @override
  String sessionHelpWorking(String agent) {
    return 'While a turn runs, its last line moves: an asterisk, what $agent is doing — the tool it runs, that it waits for you, or a word for the turn — and for how long. Its thinking is a line of its own, in order: \"Thinking…\" while it arrives, \"Thought for n s\" once it is over — what it thought in view, quieter than the answer, when the model showed it; folded when it did not. A tool is one line, folded: tap it for what went in and what came out. When the turn ends, the line gives way to what the turn cost.';
  }

  @override
  String get sessionHelpInlineHeading => 'Questions in the conversation';

  @override
  String sessionHelpInline(String agent) {
    return 'When $agent asks before running a tool, the question is in the conversation, in the place of that tool: the exact command, how risky it is, the time left and how far a yes reaches. Once answered, the tool line says how — by you, in the browser, by one of your rules, or refused because nobody answered in time. A question never closes the keyboard nor takes the box from you: send still sends your prompt, and only a tap on the card answers it.';
  }

  @override
  String get sessionHelpPillHeading => 'Waiting for your answer';

  @override
  String sessionHelpPill(String agent) {
    return 'With a question out of view — the conversation scrolled up — a pill over the box says $agent is waiting, and how many questions. Tapping it takes you to the oldest.';
  }

  @override
  String get sessionHelpTasksHeading => 'The task list';

  @override
  String sessionHelpTasks(String agent) {
    return 'When $agent keeps a task list, it stands over the box, folded into one line — how many are done and what is being done now. Tap it for the whole list; it changes as $agent works, without moving what you are reading.';
  }

  @override
  String get sessionHelpActionsHeading => 'From a prompt';

  @override
  String sessionHelpActions(String agent) {
    return 'Press and hold a prompt of yours for what can be done from it: edit it and send it again, fork from before it, and put the files back to before its turn — with the reach shown file by file first. A screen reader offers the same three as actions of the message. While $agent works the undo waits for the turn to end; once the session has ended there is no undo.';
  }

  @override
  String permissionPlanLabel(String agent) {
    return 'The plan $agent proposes';
  }

  @override
  String permissionWorkflowHandling(String workflow) {
    return 'Being answered by the workflow $workflow — you can still answer it first.';
  }

  @override
  String permissionWorkflowAnsweredAllowed(String workflow) {
    return 'Answered by the workflow $workflow';
  }

  @override
  String permissionWorkflowAnsweredRefused(String workflow) {
    return 'Refused by the workflow $workflow';
  }

  @override
  String get permissionWorkflowRecommended => 'Recommended by the workflow';

  @override
  String get permissionWorkflowApprove => 'approve the plan';

  @override
  String get permissionWorkflowReject => 'reject the plan';

  @override
  String get permissionHandedOverUnsure => 'The workflow did not know what to answer.';

  @override
  String get permissionHandedOverLowConfidence =>
      'The workflow was not sure enough to answer for you.';

  @override
  String get permissionHandedOverInvalidAnswer =>
      'The answer of the workflow did not fit this question.';

  @override
  String get permissionHandedOverInvalidOutput => 'The workflow answered in a form it cannot read.';

  @override
  String get permissionHandedOverTimeout => 'The workflow did not answer in time.';

  @override
  String get permissionHandedOverFailed => 'The workflow failed to answer.';

  @override
  String permissionHandedOverConflict(String workflows) {
    return 'Two workflows wanted this question — $workflows — and none answers.';
  }

  @override
  String get permissionConfidenceLow => 'low confidence';

  @override
  String get permissionConfidenceMedium => 'medium confidence';

  @override
  String get permissionConfidenceHigh => 'high confidence';

  @override
  String get permissionPlanTitle => 'Approve the plan?';

  @override
  String get permissionPlanModeLegend => 'Once approved, go on';

  @override
  String get permissionPlanApprove => 'Approve the plan';

  @override
  String get permissionPlanCommentLabel => 'Or say what to change, and keep planning';

  @override
  String get permissionPlanKeepPlanning => 'Keep planning';

  @override
  String get permissionPlanModeAsk => 'asking before each edit';

  @override
  String get permissionPlanModeAcceptEdits => 'accepting edits without asking';

  @override
  String get sessionWorkingWaiting => 'Waiting for your answer';

  @override
  String sessionWorkingRunningTool(String tool) {
    return 'Running $tool…';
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
  String get sessionWorkingVerbPondering => 'Pondering…';

  @override
  String get sessionWorkingVerbDeciphering => 'Deciphering…';

  @override
  String get sessionWorkingVerbMulling => 'Mulling it over…';

  @override
  String get sessionWorkingVerbReasoning => 'Reasoning…';

  @override
  String get sessionWorkingVerbWeighing => 'Weighing the options…';

  @override
  String get sessionWorkingVerbSketching => 'Sketching…';

  @override
  String get sessionWorkingVerbUntangling => 'Untangling…';

  @override
  String get sessionWorkingVerbAssembling => 'Assembling…';

  @override
  String get sessionWorkingVerbTinkering => 'Tinkering…';

  @override
  String get sessionWorkingVerbExploring => 'Exploring…';

  @override
  String get sessionWorkingVerbConnecting => 'Connecting the dots…';

  @override
  String get sessionWorkingVerbDistilling => 'Distilling…';

  @override
  String get sessionWorkingVerbBrewing => 'Brewing…';

  @override
  String get sessionWorkingVerbCrafting => 'Crafting…';

  @override
  String get sessionWorkingVerbInvestigating => 'Investigating…';

  @override
  String get sessionWorkingVerbPuzzling => 'Puzzling it out…';

  @override
  String get sessionWorkingVerbConsidering => 'Considering…';

  @override
  String get sessionWorkingVerbComputing => 'Computing…';

  @override
  String get sessionWorkingVerbWorking => 'Working…';

  @override
  String get sessionWorkingVerbMusing => 'Musing…';

  @override
  String sessionPendingPill(String agent, String count) {
    return '$agent is waiting for your answer ($count)';
  }

  @override
  String get sessionInlineTail => 'Questions waiting for you';

  @override
  String sessionTasksLabel(String agent) {
    return 'The task list $agent keeps for this conversation';
  }

  @override
  String sessionTasksHeadline(String done, String total, String task) {
    return '$done/$total · $task';
  }

  @override
  String sessionTasksAllDone(String done, String total) {
    return '$done/$total · All done';
  }

  @override
  String get sessionTaskPending => 'Pending';

  @override
  String get sessionTaskInProgress => 'In progress';

  @override
  String get sessionTaskCompleted => 'Completed';

  @override
  String sessionRewoundSummary(String restored, String kept) {
    return 'Files put back: $restored back, $kept kept as they were';
  }

  @override
  String sessionRewoundFailed(String restored, String kept, String failed) {
    return 'Files put back: $restored back, $kept kept as they were, $failed could not go back';
  }

  @override
  String get sessionReplayPartial =>
      'This is only what the server still had in memory, not the whole conversation.';

  @override
  String get sessionMessageActions => 'What to do with this prompt';

  @override
  String get sessionMessageEdit => 'Edit and send again';

  @override
  String get sessionMessageForkFrom =>
      'Fork from here — send it again, unchanged, in a new conversation';

  @override
  String get sessionMessageUndo => 'Put the files back to before this prompt';

  @override
  String sessionMessageUndoBusy(String agent) {
    return 'Put the files back to before this prompt — not while $agent is working';
  }

  @override
  String get sessionMessageHold => 'Press and hold for what to do with this prompt';

  @override
  String get sessionMessageCopy => 'Copy the message';

  @override
  String get sessionMessageCopied => 'Message copied';

  @override
  String get sessionMessageAuthorYou => 'You';

  @override
  String sessionMessageAuthorAgent(String agent) {
    return '$agent';
  }

  @override
  String get sessionEditEditing => 'Editing a message';

  @override
  String get sessionEditCancel => 'Stop editing';

  @override
  String get sessionEditExplain =>
      'You are editing a prompt: sending it starts a new conversation from before it. The original conversation stays as it was.';

  @override
  String get sessionEditResumeInstead => 'Resume the conversation instead';

  @override
  String get sessionForkStarting => 'Opening the new conversation…';

  @override
  String sessionErrorForkRejected(String agent) {
    return '$agent could not continue the conversation from that message. Resume the conversation instead, and edit from there.';
  }

  @override
  String get sessionErrorForkPointUnknown =>
      'That message is not a prompt of this conversation. Reload the conversation and try again.';

  @override
  String get connectionTitle => 'Server address';

  @override
  String get connectionDescription =>
      'Choose how this phone reaches your server: the address on your network, the one on the internet, or another one. The API, the live connection and the login all go through it.';

  @override
  String get connectionInternal => 'Internal';

  @override
  String get connectionInternalHint => 'On your local network';

  @override
  String get connectionExternal => 'External';

  @override
  String get connectionExternalHint => 'Over the internet';

  @override
  String get connectionOther => 'Other';

  @override
  String get connectionOtherLabel => 'Address of the server';

  @override
  String get connectionOtherHint => 'https://my-server.example';

  @override
  String get connectionUndefined => 'This version of the app was built without this address.';

  @override
  String connectionInUse(String origin) {
    return 'In use: $origin';
  }

  @override
  String get connectionNone =>
      'There is no address to reach the server through yet: choose one to sign in.';

  @override
  String get connectionNoticeUnavailable =>
      'The address saved before is not offered by this version of the app, so the default is in use.';

  @override
  String get connectionTest => 'Test the connection';

  @override
  String get connectionTesting => 'Testing…';

  @override
  String connectionResultOk(String origin) {
    return 'The server and its login answered at $origin.';
  }

  @override
  String connectionResultServerUnreachable(String origin) {
    return 'Nothing answered at $origin: the server is down, not reachable from this network, or this is not its address.';
  }

  @override
  String connectionResultLoginUnavailable(String origin) {
    return 'The server answered at $origin, but its login did not.';
  }

  @override
  String get connectionSave => 'Save';

  @override
  String get connectionSwitchTitle => 'Change the address?';

  @override
  String get connectionSwitchBody =>
      'Changing the address ends your login: the next one is with the server at the new address.';

  @override
  String get connectionSwitchConfirm => 'Change and sign out';

  @override
  String get connectionSwitchCancel => 'Keep this address';

  @override
  String get connectionProblemEmpty => 'Write the address of the server.';

  @override
  String get connectionProblemNotAnAddress => 'This is not an address: start it with https://';

  @override
  String get connectionProblemScheme => 'Only https:// addresses are accepted.';

  @override
  String get connectionProblemPlainText =>
      'Only https:// is accepted here: http:// is for this phone itself (localhost) and, in the development app, for an IP of the local network (10.x, 172.16–31.x, 192.168.x), because the login would travel in clear text.';

  @override
  String get connectionProblemPath => 'Only the address of the server: nothing after the /.';

  @override
  String get connectionProblemQuery => 'Only the address of the server: no ? after it.';

  @override
  String get connectionProblemFragment => 'Only the address of the server: no # after it.';

  @override
  String get connectionProblemUserInfo => 'The address must not carry a user or a password.';

  @override
  String get connectionHelpOpen => 'Help about the server address';

  @override
  String get connectionHelpBody =>
      'The app reaches your server through one address, and everything goes through it: the API, the live connection and the login. Internal is the address on your network; external is the one on the internet, when your server is exposed; other is any address you type. Only https:// is accepted, except for localhost. Test the connection before saving: it asks the server and its login, and says which one did not answer. Your choice stays on this phone through restarts and sign-outs. Changing it ends your login, because the next one is with the server at the new address. This screen opens without signing in, from the sign-in screen, so a wrong address never locks you out.';

  @override
  String get foldersTitle => 'Folders';

  @override
  String get foldersOpenSection => 'Open';

  @override
  String get foldersRecentSection => 'Recent';

  @override
  String get foldersOpenAnother => 'Open another folder';

  @override
  String get foldersNoneOpenTitle => 'No folder open';

  @override
  String get foldersNoneOpenBody =>
      'Open a folder to start a session in it. The folders open here are the same as the tabs in the browser.';

  @override
  String get foldersNoRecent => 'No other folder opened before.';

  @override
  String get foldersLoading => 'Reading your folders…';

  @override
  String get foldersMissing => 'This folder is no longer on the computer.';

  @override
  String get foldersNotAllowed => 'This folder is no longer inside a root you may use.';

  @override
  String foldersSessions(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count sessions open',
      one: '1 session open',
      zero: 'No session open',
    );
    return '$_temp0';
  }

  @override
  String foldersPending(int count) {
    return '$count waiting for you';
  }

  @override
  String get foldersLoadFailed => 'The sessions of this folder could not be read.';

  @override
  String foldersActions(String name) {
    return 'Actions for $name';
  }

  @override
  String get foldersClose => 'Close folder';

  @override
  String get foldersClosed => 'Folder closed. No session was ended.';

  @override
  String get foldersPin => 'Pin';

  @override
  String get foldersUnpin => 'Unpin';

  @override
  String get foldersForget => 'Remove from recent';

  @override
  String foldersLimitReached(String limit) {
    return 'You already have $limit folders open. Close one to open another.';
  }

  @override
  String get foldersHelpOpen => 'Help about folders';

  @override
  String foldersHelpBody(String agent) {
    return 'Open: the folders you are working in — the same as the folder tabs in the browser. Each one says how many sessions are open in it and how many questions wait for you. Tap one to see its sessions and its history, or to start a new session.\n\nRecent: folders you opened before. Tap one to open it again; pin the ones you come back to.\n\nOpen another folder: walk the roots this computer lets $agent run in, one level at a time, and open the folder you want.\n\nClosing a folder only takes it off the list: the sessions in it keep running.';
  }

  @override
  String get folderPickerTitle => 'Open a folder';

  @override
  String folderPickerRoots(String agent) {
    return 'The roots this computer lets $agent run in';
  }

  @override
  String get folderPickerOpenThis => 'Open this folder';

  @override
  String get folderPickerUp => 'Up one level';

  @override
  String get folderPickerEmpty => 'No subfolder here.';

  @override
  String get folderPickerTruncated =>
      'There are too many folders here: only the first ones are listed.';

  @override
  String get folderPickerLoading => 'Reading the folder…';

  @override
  String get folderNewSession => 'New session';

  @override
  String get folderOpenSessions => 'Open sessions';

  @override
  String get folderNoOpenSessions => 'No session open in this folder';

  @override
  String get folderNoOpenSessionsBody =>
      'Start one with New session, or open one from the history below.';

  @override
  String get folderSessionsLoading => 'Reading the open sessions…';

  @override
  String get folderHistory => 'History';

  @override
  String get folderHistorySeeAll => 'See all';

  @override
  String get folderHistoryEmpty => 'No conversation in this folder yet.';

  @override
  String folderSessionDetails(String status, String model) {
    return '$status · $model';
  }

  @override
  String folderSessionStarted(String when) {
    return 'Started $when';
  }

  @override
  String folderSessionBelow(String path) {
    return 'In $path';
  }

  @override
  String get folderOpenedFromWeb => 'Opened in a browser';

  @override
  String get folderOpenedFromMobile => 'Opened on a phone';

  @override
  String get folderHelpOpen => 'Help about this folder';

  @override
  String folderHelpBody(String agent) {
    return 'New session: a draft in this folder. Nothing runs until you send the first prompt.\n\nOpen sessions: what runs in this folder and below it right now, opened here, on another phone or in a browser. Tap one to follow it; it joins the side menu of the session screen, among the sessions of this folder.\n\nHistory: the conversations $agent kept for this folder. Open one to read it or to continue it.';
  }

  @override
  String get liveStatusStarting => 'Starting';

  @override
  String get liveStatusIdle => 'Idle';

  @override
  String get liveStatusThinking => 'Thinking';

  @override
  String get liveStatusRunning => 'Running a tool';

  @override
  String get liveStatusWaiting => 'Waiting for you';

  @override
  String get liveStatusClosed => 'Ended';

  @override
  String get liveStatusUnknown => 'Unknown status';

  @override
  String folderPanelTitle(String folder) {
    return 'Sessions of $folder';
  }

  @override
  String get folderPanelAll => 'All sessions of the folder';

  @override
  String get folderPanelCurrent => 'On screen';

  @override
  String get folderPanelWaitingElsewhere => 'Another session of this folder is waiting for you';

  @override
  String get sessionCloseInApp => 'Close in the app';

  @override
  String get sessionCloseInAppNote =>
      'It keeps running; it only leaves this list. Open it again from the folder.';

  @override
  String get workspaceErrorNotFound => 'That folder is no longer there.';

  @override
  String get workspaceErrorNotADirectory => 'That is a file, not a folder.';

  @override
  String workspaceErrorDirectoryUnreadable(String path) {
    return 'This computer cannot read $path.';
  }

  @override
  String get folderNewSessionOffline => 'Waiting for the connection to start a session.';

  @override
  String filesErrorNotFound(String path) {
    return '$path is not in the folder any more.';
  }

  @override
  String get filesErrorInvalidPath => 'That is not a usable path inside the open folder.';

  @override
  String filesErrorNotAFile(String path) {
    return '$path is not a file.';
  }

  @override
  String filesErrorRangeNotSatisfiable(String path) {
    return 'That part of $path is past its end — the file changed, or is shorter.';
  }

  @override
  String filesErrorTooLarge(String path, String limit) {
    return '$path is too large to open on the phone ($limit at most).';
  }

  @override
  String filesErrorNotText(String path) {
    return '$path is not text the phone can show.';
  }

  @override
  String filesErrorAccessDenied(String path) {
    return 'This machine does not let remote-claude read $path. Check its permissions.';
  }

  @override
  String get filesPanelOpen => 'Files of the folder';

  @override
  String get filesPanelTitle => 'Files';

  @override
  String get filesPanelMenu => 'File options';

  @override
  String get filesPanelShowHidden => 'Show hidden files';

  @override
  String get filesPanelRefresh => 'Refresh';

  @override
  String get filesPanelUp => 'Up one level';

  @override
  String get filesPanelEmpty => 'This folder is empty.';

  @override
  String get filesPanelLoading => 'Reading the folder…';

  @override
  String filesPanelTruncated(String count) {
    return 'Showing the first $count items of this folder.';
  }

  @override
  String get filesPanelOutsideLink =>
      'A link that leads outside the open folder. It is never opened from here.';

  @override
  String get filesPanelBrokenLink => 'A broken link: what it leads to is not there.';

  @override
  String get filesPanelUnreadableName => 'Its name cannot be read, so it is not opened from here.';

  @override
  String get filesPanelNotAFile => 'This is not a file that can be opened.';

  @override
  String get filesPanelDevicePending =>
      'Approve this phone in the browser to read the folder\'s files, then refresh.';

  @override
  String get filesPanelDeviceRevoked =>
      'This phone was revoked, so it no longer reads the folder\'s files.';

  @override
  String get filesPanelBackToRoot => 'Back to the folder';

  @override
  String get filesEntryCopyPath => 'Copy path';

  @override
  String get filesEntryPathCopied => 'Path copied';

  @override
  String get fileViewerMenu => 'File options';

  @override
  String get fileViewerWrap => 'Word wrap';

  @override
  String get fileViewerCopyAll => 'Copy all';

  @override
  String get fileViewerCopied => 'Copied';

  @override
  String get fileViewerLoading => 'Opening the file…';

  @override
  String fileViewerLarge(String size) {
    return 'A large file ($size): it may take a moment to scroll.';
  }

  @override
  String get fileViewerEmpty => 'This file is empty.';

  @override
  String get fileViewerChanged => 'The file changed on disk — this is the new version.';

  @override
  String fileViewerLineCut(String count) {
    return '… $count more characters — turn on word wrap to read the whole line';
  }

  @override
  String get fileViewerNoPreview => 'This file has no preview on the phone.';

  @override
  String get fileViewerEncoding =>
      'The encoding of this file was not recognized, so it is not shown.';

  @override
  String fileViewerTooLarge(String size) {
    return 'This file is too large to open on the phone ($size).';
  }

  @override
  String get fileViewerNotFound => 'This file is not in the folder any more.';

  @override
  String get fileViewerDenied => 'Access to this file was denied.';

  @override
  String get fileViewerBack => 'Back';

  @override
  String fileViewerAgentWaiting(String agent, int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$agent is waiting for $count answers',
      one: '$agent is waiting for your answer',
    );
    return '$_temp0';
  }

  @override
  String get fileViewerBackToSession => 'Back to the session';

  @override
  String get fileViewerBackToSessions => 'Back to the sessions list';

  @override
  String fileViewerImage(String name) {
    return 'Image $name';
  }

  @override
  String get markdownPreview => 'Show the preview';

  @override
  String get markdownSource => 'Show the source';

  @override
  String markdownRemoteImage(String name) {
    return 'Remote image, not loaded: $name';
  }

  @override
  String get markdownLinkOutside => 'That link leads outside the open folder, so it is not opened.';

  @override
  String get markdownLinkConfirm => 'Open this address outside the app?';

  @override
  String get markdownLinkOpen => 'Open';

  @override
  String get markdownLinkRefused => 'This kind of link is not opened from here.';

  @override
  String get codeCopy => 'Copy the code';

  @override
  String get codeCopied => 'Code copied';

  @override
  String get diagramLabel => 'Diagram';

  @override
  String get diagramDrawing => 'Drawing the diagram…';

  @override
  String diagramInvalidLine(int line) {
    return 'This diagram has an error on line $line, so it is shown as code.';
  }

  @override
  String get diagramInvalid => 'This diagram has an error, so it is shown as code.';

  @override
  String diagramTooLarge(String size, String limit) {
    return 'This diagram is too large to draw — $size characters, past the limit of $limit — so it is shown as code.';
  }

  @override
  String get diagramUnavailable => 'The diagram could not be drawn, so it is shown as code.';

  @override
  String pdfPageOf(int page, int count) {
    return 'Page $page of $count';
  }

  @override
  String get pdfGoTo => 'Go to page';

  @override
  String pdfGoToInvalid(int count) {
    return 'Type a page from 1 to $count.';
  }

  @override
  String get pdfPasswordTitle => 'This PDF is protected by a password';

  @override
  String get pdfPasswordField => 'Password';

  @override
  String get pdfPasswordWrong => 'That password does not open this PDF. Try again.';

  @override
  String get pdfUnlock => 'Open';

  @override
  String get pdfProtected => 'This PDF is protected by a password.';

  @override
  String get pdfEnterPassword => 'Enter the password';

  @override
  String get pdfCorrupt => 'This PDF could not be read — it may be damaged.';

  @override
  String get filesDownload => 'Download';

  @override
  String filesDownloading(String name) {
    return 'Downloading $name';
  }

  @override
  String get filesDownloadCancel => 'Cancel the download';

  @override
  String filesDownloaded(String name) {
    return '$name downloaded.';
  }

  @override
  String filesDownloadTooLarge(String path, String limit) {
    return '$path passes the download limit of $limit, so it was not downloaded.';
  }

  @override
  String filesDownloadRefused(String name, String reason) {
    return '$name was not downloaded. $reason';
  }

  @override
  String filesDownloadNotSaved(String name) {
    return 'The phone could not save $name where you chose.';
  }

  @override
  String filesErrorChanged(String path) {
    return '$path changed while it was coming. Try again.';
  }

  @override
  String auditTrailTitle(String kind) {
    return 'Trail of $kind';
  }

  @override
  String get auditTrailLoading => 'Loading the trail…';

  @override
  String get auditTrailEmptyTitle => 'Nothing recorded yet';

  @override
  String get auditTrailEmptyDescription =>
      'No call of this kind, in this session, is in the trail.';

  @override
  String get auditTrailLoadMore => 'Load older entries';

  @override
  String get auditTrailLoadingMore => 'Loading more…';

  @override
  String get auditDecisionRecorded => 'Recorded';

  @override
  String get auditDecisionAllowed => 'Allowed';

  @override
  String get auditDecisionDenied => 'Denied';

  @override
  String get auditResolvedAuto => 'Decided automatically';

  @override
  String get auditResolvedByRule => 'Decided by a rule';

  @override
  String get auditResolvedByPerson => 'Decided by someone';

  @override
  String auditResolvedByNamed(String who) {
    return 'Decided by $who';
  }

  @override
  String auditResolvedFrom(String place) {
    return 'From $place';
  }

  @override
  String auditResolvedByNamedFrom(String who, String place) {
    return 'Decided by $who, from $place';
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
  String get agentScreenEmptyTitle => 'Nothing here yet';

  @override
  String get agentScreenEmptyBody => 'This installation has nothing of its own to show here.';

  @override
  String get enginesClaudeUsageTitle => 'Usage';

  @override
  String get enginesClaudeUsageLoading => 'Reading the account\'s usage';

  @override
  String get enginesClaudeUsageEmptyTitle => 'No reading yet';

  @override
  String get enginesClaudeUsageEmptyBody =>
      'This backend has not seen a rate-limit reading since it started. Open a session, and the windows appear here once the CLI reports one.';

  @override
  String get enginesClaudeUsageStatusAllowed => 'OK';

  @override
  String get enginesClaudeUsageStatusAllowedWarning => 'Near the limit';

  @override
  String get enginesClaudeUsageStatusRejected => 'At the limit';

  @override
  String get enginesClaudeUsageNoReading => 'no reading';

  @override
  String enginesClaudeUsageResetsAt(String when) {
    return 'Resets $when';
  }

  @override
  String enginesClaudeUsageSeenAt(String when) {
    return 'Seen $when';
  }

  @override
  String get enginesClaudeUsageWindowFiveHour => 'Session (5 h)';

  @override
  String get enginesClaudeUsageWindowSevenDay => 'Weekly (7 days)';

  @override
  String get enginesClaudeUsageWindowSevenDayOpus => 'Weekly — Opus';

  @override
  String get enginesClaudeUsageWindowSevenDaySonnet => 'Weekly — Sonnet';

  @override
  String get enginesClaudeUsageWindowSevenDayOverageIncluded => 'Weekly — overage included';

  @override
  String get enginesClaudeUsageWindowSevenDayOauthApps => 'Weekly — connected apps';

  @override
  String get enginesClaudeUsageWindowOverage => 'Overage';

  @override
  String get commonErrorCopyTrace => 'Copy the trace id';

  @override
  String get commonErrorSeeInLogs => 'See in the logs';

  @override
  String get commonErrorTraceCopied => 'Trace id copied.';

  @override
  String diagnosticsCheckAllowlist(String roots) {
    return 'The list of allowed folders reads, and its $roots folders exist.';
  }

  @override
  String get diagnosticsCheckAudit => 'The audit trail is kept within its retention window.';

  @override
  String get diagnosticsCheckAuditFailed =>
      'The last cut of the audit trail to its retention window failed.';

  @override
  String get diagnosticsCheckAuditOff =>
      'The retention job of the audit trail is off: only pnpm db purge cuts it back.';

  @override
  String get diagnosticsCheckAuditPending =>
      'The audit trail has not been cut back since the backend started. That runs a minute after the start, then on its schedule.';

  @override
  String get diagnosticsCheckDatabase => 'The backend reaches its database.';

  @override
  String diagnosticsCheckDisk(String freeMegabytes) {
    return '$freeMegabytes MB free where the backend keeps its files.';
  }

  @override
  String diagnosticsCheckEngine(String agent, String version) {
    return '$agent $version is installed and signed in.';
  }

  @override
  String diagnosticsCheckEngineLoginUnknown(String agent, String version) {
    return '$agent $version is installed. Whether it is signed in is known once a session, or the connection test, asks it.';
  }

  @override
  String diagnosticsCheckEngineUnavailable(String agent) {
    return '$agent is unavailable on this installation.';
  }

  @override
  String diagnosticsCheckGateway(String connections) {
    return '$connections connections open to the backend.';
  }

  @override
  String get diagnosticsCheckHelpAllowlist =>
      'Whether the file of allowed folders reads, and whether each folder still exists. A folder that disappeared cannot be opened. Failing: fix the file (RC_WORKSPACE_ALLOWLIST_FILE). Warning: create the folder, or take it out of the file. Only your own folders are named to you.';

  @override
  String get diagnosticsCheckHelpAudit =>
      'Whether the audit trail is being cut back to its retention window. A failure is a warning: whoever operates finds it in the logs.';

  @override
  String get diagnosticsCheckHelpDatabase =>
      'Whether the backend reaches PostgreSQL. Without it nothing is saved and nobody signs in to a device. Failing: start the database, check DATABASE_URL, then check again.';

  @override
  String get diagnosticsCheckHelpDisk =>
      'The free space where the backend keeps its files — the snapshots that make an undo possible. Low: saving a file or undoing a change may fail; free space on that disk.';

  @override
  String get diagnosticsCheckHelpEngine =>
      'For each agent this installation drives: whether it is installed and runs, its version, and whether it is signed in. Failing: the item says how to install it or sign in to it, on the machine.';

  @override
  String get diagnosticsCheckHelpGateway =>
      'How many live connections — browsers and phones — the backend has open. Only informative.';

  @override
  String get diagnosticsCheckHelpIdentity =>
      'Whether the backend reaches the sign-in provider. Without it, a new sign-in and a renewal fail. Failing: make sure the provider runs and is reachable from the machine (OIDC_ISSUER).';

  @override
  String get diagnosticsCheckHelpLogBuffer =>
      'How much of the backend’s log is kept in memory for the Logs screen, and whether old lines leave too fast. Warning: raise RC_LOG_BUFFER_BYTES, or put the level of the log back.';

  @override
  String get diagnosticsCheckHelpLogLevel =>
      'The level the backend logs at, against the configured one. A raised level stays until somebody puts it back or the backend restarts; past the threshold it becomes a warning — put it back from the Logs screen if nobody is investigating.';

  @override
  String get diagnosticsCheckHelpMigrations =>
      'Whether the database has exactly the changes this backend knows. Missing ones: restart the backend, which applies them as it starts. Changes it does not know: the database is newer than the backend — update the backend.';

  @override
  String get diagnosticsCheckHelpProcess =>
      'Whether the backend runs well: its version, Node’s, how long it has been up, its memory and how late its event loop answers. It matters because everything else waits on it. Warning: it is slow or nearly out of memory — close sessions you no longer need, and restart it if it stays that way.';

  @override
  String get diagnosticsCheckHelpMail =>
      'Whether the SMTP server workflows mail through is set, and its password file reads. This check never connects to the server; the test mail in Settings does.';

  @override
  String get diagnosticsCheckHelpPush =>
      'Whether the credential that sends notifications to phones is configured. Without it, a phone is not told that a session waits for an approval; everything else works.';

  @override
  String get diagnosticsCheckHelpSessions =>
      'How many sessions run, against the most this machine holds — a number that comes from its memory. At the limit, a new session is refused: close one you no longer need.';

  @override
  String get diagnosticsCheckHelpTerminals =>
      'How many terminals are open, against the most this installation allows. Absent when the terminal is off.';

  @override
  String get diagnosticsCheckHelpWatchers =>
      'How many folders are being watched for changes on disk, for the explorers that are open. Only informative.';

  @override
  String get diagnosticsCheckIdentity => 'The sign-in provider answers.';

  @override
  String diagnosticsCheckLogBuffer(String minutes) {
    return 'The memory of the backend’s log holds the last $minutes minutes.';
  }

  @override
  String diagnosticsCheckLogBufferFailures(String failures) {
    return '$failures lines could not be kept in the memory of the log. The backend’s own output still has them.';
  }

  @override
  String get diagnosticsCheckLogBufferOff =>
      'The backend keeps no log in memory: RC_LOG_BUFFER_BYTES is 0.';

  @override
  String diagnosticsCheckLogLevel(String level) {
    return 'The backend logs at its configured level, $level.';
  }

  @override
  String diagnosticsCheckLogLevelRaised(String level, String configured, String minutes) {
    return 'The backend logs at $level, above its configured $configured, for $minutes minutes.';
  }

  @override
  String diagnosticsCheckMigrations(String count) {
    return 'The database has every change this backend knows ($count).';
  }

  @override
  String diagnosticsCheckProcess(String version, String node) {
    return 'The backend is running — version $version, on Node $node.';
  }

  @override
  String get diagnosticsCheckProcessStrained =>
      'The backend is under strain: its event loop answers late, or its memory is nearly full.';

  @override
  String get diagnosticsCheckMailOff =>
      'Mail is not set up: workflows cannot send mail. Everything else works.';

  @override
  String get diagnosticsCheckMail => 'Mail is configured, and its password file reads.';

  @override
  String get diagnosticsCheckPush => 'Notifications to phones are configured.';

  @override
  String diagnosticsCheckSessions(String live, String limit) {
    return '$live of $limit sessions in use.';
  }

  @override
  String diagnosticsCheckTerminals(String count, String limit) {
    return '$count of $limit terminals open.';
  }

  @override
  String diagnosticsCheckTerminalsAtLimit(String limit) {
    return 'Every terminal this installation allows is open ($limit).';
  }

  @override
  String get diagnosticsCheckTitleAllowlist => 'Allowed folders';

  @override
  String get diagnosticsCheckTitleAudit => 'Audit trail retention';

  @override
  String get diagnosticsCheckTitleDatabase => 'Database';

  @override
  String get diagnosticsCheckTitleDisk => 'Disk space';

  @override
  String diagnosticsCheckTitleEngine(String agent) {
    return '$agent';
  }

  @override
  String get diagnosticsCheckTitleGateway => 'Live connections';

  @override
  String get diagnosticsCheckTitleIdentity => 'Sign-in provider';

  @override
  String get diagnosticsCheckTitleLogBuffer => 'Memory of the log';

  @override
  String get diagnosticsCheckTitleLogLevel => 'Level of the log';

  @override
  String get diagnosticsCheckTitleMigrations => 'Database changes';

  @override
  String get diagnosticsCheckTitleProcess => 'The backend process';

  @override
  String get diagnosticsCheckTitleMail => 'Mail';

  @override
  String get diagnosticsCheckTitlePush => 'Phone notifications';

  @override
  String get diagnosticsCheckTitleSessions => 'Sessions';

  @override
  String get diagnosticsCheckTitleTerminals => 'Terminals';

  @override
  String diagnosticsCheckTitleUnknown(String id) {
    return 'Check $id';
  }

  @override
  String get diagnosticsCheckTitleWatchers => 'Watched folders';

  @override
  String diagnosticsCheckWatchers(String count) {
    return '$count folders watched for changes.';
  }

  @override
  String get diagnosticsDeviceAppVersion => 'App version';

  @override
  String get diagnosticsDeviceBackendVersion => 'Backend version';

  @override
  String get diagnosticsDeviceClock => 'Server clock';

  @override
  String diagnosticsDeviceClockOffset(String ms) {
    return '$ms ms from this phone’s';
  }

  @override
  String get diagnosticsDeviceConnectedSince => 'Connected since';

  @override
  String get diagnosticsDeviceLanguage => 'Language';

  @override
  String get diagnosticsDeviceLastGap => 'Last replay with a hole';

  @override
  String get diagnosticsDeviceLimits => 'Limits the server announced';

  @override
  String diagnosticsDeviceLimitsValue(String frames, String sessions, String bytes, String replay) {
    return '$frames frames a second · $sessions sessions · $bytes bytes a frame · replay of $replay';
  }

  @override
  String get diagnosticsDeviceNever => 'never';

  @override
  String get diagnosticsDeviceNotAnnounced => 'not announced yet';

  @override
  String get diagnosticsDeviceOpenDiagnostics => 'Diagnostics of this phone — its own debug';

  @override
  String get diagnosticsDeviceProtocol => 'Protocol';

  @override
  String get diagnosticsDevicePurpose =>
      'What this side knows of itself and of its connection — read it to whoever helps you.';

  @override
  String get diagnosticsDeviceReconnections => 'Reconnections';

  @override
  String get diagnosticsDeviceStatus => 'Connection state';

  @override
  String get diagnosticsDeviceTitle => 'This phone';

  @override
  String get diagnosticsDeviceUnknown => 'not known yet';

  @override
  String diagnosticsErrorFollowLimit(String limit) {
    return 'The log is being followed by too many screens right now ($limit at most). The list stays readable, but it will not update by itself.';
  }

  @override
  String get diagnosticsErrorInvalidCursor =>
      'This position in the log could not be read. Reload the logs.';

  @override
  String get diagnosticsErrorOperatorRequired =>
      'Only whoever operates this installation can do this. Operators are declared in the backend’s configuration.';

  @override
  String get diagnosticsErrorTrailUnavailable =>
      'The audit trail is unavailable, so this was not done. Try again in a moment.';

  @override
  String get diagnosticsFixAllowlistInvalid =>
      'Fix the file of allowed folders (RC_WORKSPACE_ALLOWLIST_FILE), then check again.';

  @override
  String get diagnosticsFixAllowlistRootMissing =>
      'Create the folder, or take it out of the file of allowed folders.';

  @override
  String get diagnosticsFixCheckCrashed =>
      'Check again. Whoever operates the installation finds the error in the logs.';

  @override
  String get diagnosticsFixCheckTimeout =>
      'Check again. If it keeps running out of time, whoever operates the installation finds it in the logs.';

  @override
  String get diagnosticsFixDatabaseUnreachable =>
      'Make sure PostgreSQL is running and that DATABASE_URL points to it, then check again.';

  @override
  String get diagnosticsFixDiskLow =>
      'Free space on that disk. Saving a file or undoing a change may fail until then.';

  @override
  String get diagnosticsFixIdentityUnreachable =>
      'Make sure the sign-in provider is running and reachable from this machine (OIDC_ISSUER).';

  @override
  String get diagnosticsFixLogBufferEvicting =>
      'Raise RC_LOG_BUFFER_BYTES, or put the backend’s level back to the configured one.';

  @override
  String get diagnosticsFixLogLevelElevated =>
      'If nobody is investigating anything, put the level back from the Logs screen. It also goes back when the backend restarts.';

  @override
  String get diagnosticsFixMigrationsAhead =>
      'Update the backend to the version that wrote those changes.';

  @override
  String get diagnosticsFixMigrationsPending =>
      'Restart the backend: it applies what is missing as it starts.';

  @override
  String get diagnosticsFixMailPasswordUnreadable =>
      'Put the password in the file RC_MAIL_SMTP_PASSWORD_FILE names, readable by the backend. Every mail fails until it reads.';

  @override
  String get diagnosticsFixPushUnconfigured =>
      'Set the push credential (RC_PUSH_CREDENTIALS_FILE) and restart the backend. Everything else works without it.';

  @override
  String get diagnosticsFixSessionsAtLimit =>
      'Close a session you no longer need. The ceiling comes from the memory of the machine.';

  @override
  String get diagnosticsHealthAllWell => 'All is well';

  @override
  String get diagnosticsHealthCategoryAccess => 'Access';

  @override
  String get diagnosticsHealthCategoryDatabase => 'Database';

  @override
  String get diagnosticsHealthCategoryMobile => 'Phone';

  @override
  String get diagnosticsHealthCategoryResources => 'Resources';

  @override
  String get diagnosticsHealthCategoryServer => 'Server';

  @override
  String get diagnosticsHealthCheckAgain => 'Check again';

  @override
  String diagnosticsHealthCheckedAt(String time) {
    return 'Checked at $time';
  }

  @override
  String diagnosticsHealthCheckedAtCached(String time) {
    return 'Checked at $time — the backend keeps a check for 30 seconds';
  }

  @override
  String get diagnosticsHealthChecking => 'Checking…';

  @override
  String diagnosticsHealthCheckOne(String name) {
    return 'Check only “$name” again';
  }

  @override
  String get diagnosticsHealthHelpOpen => 'Help of the health screen';

  @override
  String get diagnosticsHealthLoading => 'Checking the installation';

  @override
  String get diagnosticsHealthNoText =>
      'This version of the app cannot show what this check says. Its id and its state are above.';

  @override
  String get diagnosticsHealthNotYet => 'Not checked yet';

  @override
  String diagnosticsHealthProblems(String count) {
    return 'Problems found: $count';
  }

  @override
  String get diagnosticsHealthPurpose =>
      'Whether the installation is well — and whether this browser reaches it, and how fast.';

  @override
  String diagnosticsHealthRateLimited(String seconds) {
    return 'Checked too often. Try again in $seconds seconds.';
  }

  @override
  String get diagnosticsHealthSeeLogs => 'See this check in the logs';

  @override
  String get diagnosticsHealthStatusFail => 'Failing';

  @override
  String get diagnosticsHealthStatusOk => 'OK';

  @override
  String get diagnosticsHealthStatusSkipped => 'Not checked';

  @override
  String get diagnosticsHealthStatusTimeout => 'No answer';

  @override
  String get diagnosticsHealthStatusUnknown => 'Unknown';

  @override
  String get diagnosticsHealthStatusWarn => 'Warning';

  @override
  String get diagnosticsHealthSummaryLabel => 'Summary of the health';

  @override
  String get diagnosticsHealthTitle => 'Health';

  @override
  String get diagnosticsHealthUnreachable =>
      'The backend does not answer. This screen keeps trying on its own, waiting a little longer each time.';

  @override
  String diagnosticsHealthUnreachableLast(String time) {
    return 'The backend does not answer. Below is the last check that came, at $time; this screen keeps trying on its own, waiting a little longer each time.';
  }

  @override
  String get diagnosticsHealthWhatToDo => 'What to do:';

  @override
  String get diagnosticsHelpAnyAgent => 'Each agent';

  @override
  String get diagnosticsHelpDeviceBody =>
      'The versions of this app and of the backend, the protocol, since when the connection is up and how many times it came back, the last replay that came with a hole, the limits the server announced and how far its clock is from this phone’s. “Diagnostics of this phone” is where this app’s own debug is switched on — it goes back to the build’s level when you leave that screen.';

  @override
  String get diagnosticsHelpDeviceHeading => 'This phone';

  @override
  String get diagnosticsHelpDoctorBody =>
      'This screen checks the installation that is running. To check a development environment — Node, pnpm, Docker, the tools — run pnpm doctor in a terminal of the repository.';

  @override
  String get diagnosticsHelpDoctorHeading => 'The development environment';

  @override
  String get diagnosticsHelpNotRecorded =>
      'Nothing here reads your conversations or files. Somebody who does not operate the installation does not see what reveals the machine — other people’s folders, the process, other people’s sessions, the sign-in provider’s details. A round trip is counted on the server, and nothing else is kept.';

  @override
  String get diagnosticsHelpNotRecordedHeading => 'What this screen does not see';

  @override
  String get diagnosticsHelpOperatorBody =>
      'Whoever operates the installation (RC_OPERATOR_SUBS) also sees the details that reveal the machine, “see this check in the logs” with the lines of the run, the end-to-end test of an agent, and the backend’s last warnings in the report.';

  @override
  String get diagnosticsHelpOperatorHeading => 'What whoever operates sees more';

  @override
  String get diagnosticsHelpPublicBody =>
      'The public GET /health is for the scripts that start the backend: it says only whether it is up and reaches its database, to anybody, with no sign-in. This screen is the detailed report, for whoever is signed in, filtered by role — it never becomes public.';

  @override
  String get diagnosticsHelpPublicHeading => 'This screen and GET /health';

  @override
  String get diagnosticsHelpReportBodyApp =>
      '“Share as text” hands the versions and every check to the system’s share sheet as markdown; “Share as JSON” hands the same as a file. Secrets are removed by their shape before anything leaves the phone, a folder that is not yours never reached it, and the backend’s log lines go only in the report of whoever operates the installation.';

  @override
  String get diagnosticsHelpReportHeading => 'The diagnostic report';

  @override
  String get diagnosticsHelpStates =>
      'Each check is OK, Warning (works, but asks for attention), Failing (does not work), No answer (did not answer in time), Not checked or Unknown. The summary counts warnings and failures, and the items with a problem come first, with the explanation and what to do. The screen checks again every minute while it is on screen; when the backend does not answer, it says so, keeps the last check that came, and tries again a little later each time.';

  @override
  String get diagnosticsHelpStatesHeading => 'What each state means';

  @override
  String get diagnosticsHelpWhat =>
      'Whether the installation is well now, item by item — the backend, the database, each agent, access, phones and resources —, and what to do when an item is not. Below the checks: the round trip through every layer, this browser and its connection, and a report to attach to a request for help.';

  @override
  String get diagnosticsLogsAllModules => 'Every module';

  @override
  String get diagnosticsLogsAllOps => 'Every operation';

  @override
  String get diagnosticsLogsAnyLevel => 'Any level';

  @override
  String get diagnosticsLogsApplyFilters => 'Apply';

  @override
  String get diagnosticsLogsBackendLevel => 'The backend’s level';

  @override
  String diagnosticsLogsCapped(String count) {
    return 'This view keeps the last $count lines; “Older lines” reads them back.';
  }

  @override
  String diagnosticsLogsChipSession(String value) {
    return 'Session $value';
  }

  @override
  String diagnosticsLogsChipTrace(String value) {
    return 'Trace $value';
  }

  @override
  String diagnosticsLogsChipUser(String value) {
    return 'User $value';
  }

  @override
  String get diagnosticsLogsClearFilters => 'Clear filters';

  @override
  String diagnosticsLogsCopyValue(String path) {
    return 'Copy the value of $path';
  }

  @override
  String get diagnosticsLogsDisabledBody =>
      'This installation keeps no line in memory: RC_LOG_BUFFER_BYTES is 0. The backend’s output still has every line; set it above 0 and restart to read them here.';

  @override
  String get diagnosticsLogsDisabledTitle => 'The buffer of lines is off in this installation';

  @override
  String diagnosticsLogsDividerDisabled(String at) {
    return '$at — the buffer was switched off; nothing more arrives';
  }

  @override
  String diagnosticsLogsDividerGap(String at, String count) {
    return '$at — lines that left the buffer before they could be sent: $count';
  }

  @override
  String diagnosticsLogsDividerRestarted(String at) {
    return '$at — the backend started again; the lines before it are only in its own output';
  }

  @override
  String diagnosticsLogsDuration(String ms) {
    return '$ms ms';
  }

  @override
  String get diagnosticsLogsEmptyBody =>
      'Widen the period, take a filter out — or raise the backend’s level to debug: what it does not log is never here.';

  @override
  String get diagnosticsLogsEmptyTitle => 'No line matches this view';

  @override
  String diagnosticsLogsEngineOps(String agent) {
    return 'Every operation of $agent';
  }

  @override
  String diagnosticsLogsEvicted(String count) {
    return 'Lines that left for lack of room: $count';
  }

  @override
  String get diagnosticsLogsExport => 'Export';

  @override
  String diagnosticsLogsFacetOption(String value, String count) {
    return '$value ($count)';
  }

  @override
  String get diagnosticsLogsFilters => 'Filters';

  @override
  String get diagnosticsLogsFollow => 'Follow live';

  @override
  String get diagnosticsLogsFollowOff => 'Stop following';

  @override
  String get diagnosticsLogsHelpBufferBody =>
      'The lines here are kept in the backend’s memory since it last started, up to a ceiling: when it is full, the oldest leave first — an error is kept longer than a debug line. A restart empties it. The durable record is the backend’s own output, wherever the installation keeps it. A line longer than the ceiling per line is cut, and one that is not JSON is kept as text.';

  @override
  String get diagnosticsLogsHelpBufferHeading => 'What is kept, and for how long';

  @override
  String get diagnosticsLogsHelpClientsBody =>
      'This screen shows only the backend’s lines. The log of this browser and of the app stays in each of them, in their own console. What ties the two sides together is the trace id: an error shows it, and here it finds the backend’s side of the same click.';

  @override
  String get diagnosticsLogsHelpClientsHeading => 'Why the web and the app are not here';

  @override
  String get diagnosticsLogsHelpDeviceBody =>
      'This screen shows the backend’s log, never this app’s. The log of this app stays on this phone; its debug is switched on in “Diagnostics of this phone”, reached from “This phone” on the Health screen, and goes back to the build’s level when you leave it.';

  @override
  String get diagnosticsLogsHelpDeviceHeading => 'This phone’s debug';

  @override
  String get diagnosticsLogsHelpExportBody =>
      '“Export” downloads the lines of this view as JSON lines — the same file, the same redaction and the same entry in the audit trail as on the web — and opens the system’s share sheet. There is no link to copy in the app: a view of the app has no address another device could open.';

  @override
  String get diagnosticsLogsHelpExportHeading => 'Exporting';

  @override
  String get diagnosticsLogsHelpLevelsBody =>
      'trace and debug say every step and every input and output — what you raise to reproduce a problem, and put back afterwards; info says what happened; warn, something that went wrong and was handled; error and fatal, what failed. The backend keeps only what its level lets through, so a view empty at info may be full at debug.';

  @override
  String get diagnosticsLogsHelpLevelsHeading => 'The levels, and when to use debug';

  @override
  String get diagnosticsLogsHelpNotRecorded =>
      'Secrets are removed before a line leaves the backend — by name and by shape — and what was removed never comes back. Reading the log does not write the lines it read into the log.';

  @override
  String get diagnosticsLogsHelpOpen => 'Help of the logs screen';

  @override
  String get diagnosticsLogsHelpOperatorHeading => 'Who sees what';

  @override
  String get diagnosticsLogsHelpRedactionBody =>
      'Before a line leaves the backend, tokens, passwords and keys are replaced by [REDACTED] — by the name of the field, and by the shape of the text. What was removed never comes back: it is not kept anywhere, and there is no way to reveal it. Searching for it finds nothing.';

  @override
  String get diagnosticsLogsHelpRedactionHeading => 'What the redaction removes';

  @override
  String get diagnosticsLogsHelpStates =>
      'Only whoever operates this installation reads these lines, because they carry what every user sent; anybody else is told why. The lines are the ones kept since the backend last started, up to a ceiling — older ones are only in the backend’s own output. A filter in the link that cannot be read is left out, and the screen says which.';

  @override
  String diagnosticsLogsHelpTraceBody(String agent) {
    return 'A trace id is born at the click, travels with the request through every layer — the edge, the use cases, the database, $agent — and is written in every line of it. Opening a trace shows that chain, with how long each step took, the step still hanging and the errors. From an error anywhere in the app, “See in the logs” opens it.';
  }

  @override
  String get diagnosticsLogsHelpTraceHeading => 'Following a failure by its trace';

  @override
  String get diagnosticsLogsHelpWhat =>
      'The backend’s own log, read back from its memory: what it received, what it answered and what went wrong, line by line. The log of this browser and of the app stays in each of them — the trace id an error shows is what leads from one to the other.';

  @override
  String diagnosticsLogsLevelChanged(String ago, String who) {
    return 'Raised $ago by $who.';
  }

  @override
  String get diagnosticsLogsLevelNoDeadline =>
      'There is no deadline: the level stays until somebody puts it back or the backend restarts.';

  @override
  String diagnosticsLogsLevelNow(String current, String configured) {
    return 'Now $current — configured $configured.';
  }

  @override
  String get diagnosticsLogsListLabel => 'Lines of the backend’s log';

  @override
  String get diagnosticsLogsLoading => 'Reading the backend’s log';

  @override
  String get diagnosticsLogsMarkRedacted => '[REDACTED]';

  @override
  String get diagnosticsLogsMarkRedactedTip => 'Removed by the redaction — it cannot be recovered';

  @override
  String get diagnosticsLogsMarkTruncated => 'cut';

  @override
  String get diagnosticsLogsMarkTruncatedTip =>
      'The line was longer than the buffer keeps per line, and was cut — the backend’s output has it whole';

  @override
  String get diagnosticsLogsMarkUnparsed => 'not JSON';

  @override
  String get diagnosticsLogsMarkUnparsedTip =>
      'The line was not JSON: it is kept as text, with the time it arrived';

  @override
  String get diagnosticsLogsMenuCopyLine => 'Copy the line';

  @override
  String get diagnosticsLogsMenuOpenTrace => 'Open the chain of the trace';

  @override
  String get diagnosticsLogsMinLevel => 'Lowest level';

  @override
  String get diagnosticsLogsModule => 'Module';

  @override
  String diagnosticsLogsNewLines(String count) {
    return 'New lines: $count';
  }

  @override
  String get diagnosticsLogsNoOperatorDeclared =>
      'Nobody operates this installation yet: operators are declared in the backend’s configuration, in RC_OPERATOR_SUBS.';

  @override
  String get diagnosticsLogsNotOperatorAsk =>
      'Ask whoever operates it — and hand them the trace id an error shows you.';

  @override
  String get diagnosticsLogsNotOperatorTitle =>
      'The backend’s log is for whoever operates this installation';

  @override
  String get diagnosticsLogsNotOperatorWhy =>
      'Its lines carry what every user sent — prompts, inputs of tools, paths. Showing them to everybody would make this screen the leak the redaction exists to prevent.';

  @override
  String get diagnosticsLogsOlder => 'Older lines';

  @override
  String get diagnosticsLogsOnlyLevels => 'Only these levels';

  @override
  String get diagnosticsLogsOp => 'Operation';

  @override
  String get diagnosticsLogsPeriod => 'Period';

  @override
  String get diagnosticsLogsPeriodLast15m => 'Last 15 min';

  @override
  String get diagnosticsLogsPeriodLastHour => 'Last hour';

  @override
  String get diagnosticsLogsPeriodSinceRestart => 'Since the restart';

  @override
  String diagnosticsLogsRedactedCount(String count) {
    return 'Values removed by the redaction: $count';
  }

  @override
  String diagnosticsLogsRemoveChip(String value) {
    return 'Take $value out of the filter';
  }

  @override
  String diagnosticsLogsRevertLevel(String level) {
    return 'Back to configured ($level)';
  }

  @override
  String get diagnosticsLogsSetLevel => 'Set the level';

  @override
  String diagnosticsLogsSince(String time) {
    return 'Kept since the backend started, at $time';
  }

  @override
  String get diagnosticsLogsTailEnded => 'Following ended: the buffer is off.';

  @override
  String get diagnosticsLogsTailInterrupted =>
      'The connection dropped — following again once it is back.';

  @override
  String get diagnosticsLogsTailLive => 'Following live.';

  @override
  String get diagnosticsLogsTailStarting => 'Starting to follow…';

  @override
  String get diagnosticsLogsTerms => 'Search';

  @override
  String get diagnosticsLogsTermsHint =>
      'Words separated by spaces; !word leaves out the lines with it.';

  @override
  String get diagnosticsLogsTitle => 'Logs';

  @override
  String diagnosticsLogsTrimmed(String count) {
    return 'Older lines that left this view: $count';
  }

  @override
  String get diagnosticsNavLabel => 'Logs and diagnostics';

  @override
  String get diagnosticsNavLogs => 'Logs';

  @override
  String get diagnosticsPingAction => 'Send ping';

  @override
  String get diagnosticsPingDescription =>
      'One command across every layer — the gateway, the use case, the rule, the database — and back as an event.';

  @override
  String get diagnosticsPingEmpty =>
      'Send a ping to see the whole chain answer, and how long it takes.';

  @override
  String get diagnosticsPingEmptyTitle => 'No round trip yet';

  @override
  String get diagnosticsPingOffline =>
      'The connection is down, so a ping cannot leave. Reconnect below, or wait for it to come back on its own.';

  @override
  String get diagnosticsPingPending => 'Waiting for the answer…';

  @override
  String diagnosticsPingResult(String count, String at) {
    return 'Pong $count at $at';
  }

  @override
  String diagnosticsPingRoundTrip(String ms) {
    return '$ms ms there and back';
  }

  @override
  String get diagnosticsPingTitle => 'Round trip';

  @override
  String diagnosticsReasonAgentNotAuthenticated(String agent) {
    return '$agent is not signed in on this machine.';
  }

  @override
  String diagnosticsReasonAgentNotInstalled(String agent) {
    return '$agent is not installed on this machine, or does not run.';
  }

  @override
  String get diagnosticsReasonAllowlistInvalid =>
      'The list of folders the backend may open cannot be read.';

  @override
  String get diagnosticsReasonAllowlistRootMissing =>
      'A folder of the list of allowed folders does not exist, or is not a folder.';

  @override
  String get diagnosticsReasonCheckCrashed =>
      'This check failed on its own, before it could say anything.';

  @override
  String get diagnosticsReasonCheckTimeout => 'This check did not answer in time.';

  @override
  String get diagnosticsReasonDatabaseUnreachable => 'The backend cannot reach its database.';

  @override
  String get diagnosticsReasonDiskLow =>
      'The disk where the backend keeps its files is almost full.';

  @override
  String get diagnosticsReasonIdentityUnreachable =>
      'The sign-in provider cannot be reached from the backend.';

  @override
  String get diagnosticsReasonLogBufferEvicting =>
      'The memory that keeps the backend’s log holds only a short window: older lines leave it quickly.';

  @override
  String get diagnosticsReasonLogLevelElevated =>
      'The backend has been logging above its configured level for a long time.';

  @override
  String get diagnosticsReasonMigrationsAhead =>
      'The database has changes this backend does not know: it is newer than the backend.';

  @override
  String get diagnosticsReasonMigrationsPending =>
      'The database is missing changes this backend needs.';

  @override
  String get diagnosticsReasonMailPasswordUnreadable =>
      'The password file of the mail server is missing or cannot be read.';

  @override
  String get diagnosticsReasonPushUnconfigured => 'Notifications to phones are not configured.';

  @override
  String get diagnosticsReasonSessionsAtLimit => 'Every session this machine can hold is in use.';

  @override
  String get diagnosticsReportChecks => 'Checks';

  @override
  String diagnosticsReportGenerated(String at) {
    return 'Generated at $at';
  }

  @override
  String get diagnosticsReportHeading => 'Diagnostic report';

  @override
  String get diagnosticsReportLines => 'Last warnings and errors of the backend';

  @override
  String get diagnosticsReportNoLines =>
      'The backend’s log lines go in the report of whoever operates the installation only.';

  @override
  String get diagnosticsReportPurpose =>
      'What to attach to a request for help instead of a screenshot: the versions and every check, with secrets removed.';

  @override
  String get diagnosticsReportShareJson => 'Share as JSON';

  @override
  String get diagnosticsReportShareText => 'Share as text';

  @override
  String diagnosticsReportSummary(String status, String at) {
    return 'Health: $status, checked at $at';
  }

  @override
  String get diagnosticsReportTitle => 'Diagnostic report';

  @override
  String diagnosticsReportVersionsApp(String app, String backend) {
    return 'App $app · backend $backend';
  }

  @override
  String get diagnosticsShareFailed => 'The system could not open the share sheet.';

  @override
  String diagnosticsStatusBackendLevel(String level) {
    return 'The backend logs at $level, above what it was configured with';
  }

  @override
  String get diagnosticsTraceBars => 'Operations of the chain';

  @override
  String get diagnosticsTraceEmpty =>
      'The buffer holds no line of this trace — it may have left for lack of room, or be from before the last restart.';

  @override
  String get diagnosticsTraceFilter => 'Filter the list by this trace';

  @override
  String get diagnosticsTraceLayerApplication => 'Use cases';

  @override
  String get diagnosticsTraceLayerDatabase => 'Database';

  @override
  String get diagnosticsTraceLayerEdge => 'HTTP and socket';

  @override
  String diagnosticsTraceLayerEngine(String agent) {
    return '$agent';
  }

  @override
  String get diagnosticsTraceLoading => 'Reading the chain';

  @override
  String get diagnosticsTracePending => 'hanging — no answer yet';

  @override
  String diagnosticsTraceSummary(String ms, String errors, String pending) {
    return '$ms ms from the first line to the last · errors: $errors · hanging: $pending';
  }

  @override
  String get diagnosticsTraceTitle => 'The chain of a trace';

  @override
  String get enginesClaudeDiagnosticsInstallationTitle => 'Claude Code installation';

  @override
  String get enginesClaudeDiagnosticsProbeAction => 'Run the test';

  @override
  String get enginesClaudeDiagnosticsProbeCost =>
      'Sends one fixed sentence to the model and waits for one word back: it spends a little of the quota of the account of this machine. Only one runs at a time.';

  @override
  String enginesClaudeDiagnosticsProbeDetails(
    String model,
    String latency,
    String cost,
    String reason,
  ) {
    return 'Model: $model · $latency ms · US\$ $cost · $reason';
  }

  @override
  String get enginesClaudeDiagnosticsProbeFailed => 'The model did not answer as expected.';

  @override
  String get enginesClaudeDiagnosticsProbeHelp =>
      'The checks of this screen never spend anything. The end-to-end test of Claude Code does: it sends one real, minimal prompt with no tool allowed, under the same protections as every session, and spends a little of the quota of the account of this machine. That is why only whoever operates the installation may run it, one at a time, never too often — and every run is recorded in the audit trail, with its result and duration, never its text.';

  @override
  String get enginesClaudeDiagnosticsProbeInProgress =>
      'A test of Claude Code is already running. Wait for its result.';

  @override
  String get enginesClaudeDiagnosticsProbeKeep => 'Not now';

  @override
  String get enginesClaudeDiagnosticsProbeNotLoggedIn =>
      'Claude Code is not signed in on this machine.';

  @override
  String get enginesClaudeDiagnosticsProbeOk => 'The model answered.';

  @override
  String get enginesClaudeDiagnosticsProbeRateLimited =>
      'The plan of this account hit its usage limit.';

  @override
  String get enginesClaudeDiagnosticsProbeRunning => 'Testing…';

  @override
  String get enginesClaudeDiagnosticsProbeTitle => 'Test Claude Code end to end';

  @override
  String get enginesClaudeHealthFixInstall =>
      'Install Claude Code on this machine, for the user the backend runs as, then check again.';

  @override
  String get enginesClaudeHealthFixLogin =>
      'Run claude in a terminal of this machine, as the user the backend runs as, and sign in. Then check again.';

  @override
  String enginesClaudeHealthInstallation(String sdk, String cli) {
    return 'Claude Code: SDK $sdk, CLI $cli.';
  }

  @override
  String diagnosticsHealthDetails(String ms) {
    return 'Details ($ms ms)';
  }

  @override
  String get diagnosticsLogsCopied => 'Copied.';

  @override
  String get diagnosticsStatusBadgeBackend => 'The backend’s level is raised';

  @override
  String get decisionsTitle => 'Decisions';

  @override
  String get decisionsMenuEntry => 'Decisions';

  @override
  String decisionsBadge(int count) {
    return '$count decisions waiting';
  }

  @override
  String get decisionsHelpOpen => 'What is this?';

  @override
  String decisionsHelpBody(String agent) {
    return 'The decision box gathers everything waiting for you: the questions, plans and permission requests of every live session, and the decisions a piece of work opened for you. First what holds a whole run, then the requests of the sessions by how soon they expire, then what holds one item, then the rest. A request of a session opens its own card, in its session; every other decision is answered here, one question at a time. A notification only says that something waits — never what it asks. $agent goes on once you answer.';
  }

  @override
  String get decisionsLoading => 'Loading the decisions…';

  @override
  String get decisionsEmptyTitle => 'Nothing waits for you';

  @override
  String get decisionsEmptyBody =>
      'When a session asks you something, shows a plan or asks for permission — or a piece of work needs your choice — it appears here, whatever screen you are on.';

  @override
  String get decisionsMissingTitle => 'This decision is not here';

  @override
  String get decisionsMissingBody =>
      'It may have been answered or withdrawn long ago, or the link is wrong.';

  @override
  String decisionsGroupRun(int count) {
    return 'Holding a run ($count)';
  }

  @override
  String decisionsGroupSession(int count) {
    return 'Sessions waiting for you ($count)';
  }

  @override
  String decisionsGroupItem(int count) {
    return 'Holding an item ($count)';
  }

  @override
  String decisionsGroupOther(int count) {
    return 'Other decisions ($count)';
  }

  @override
  String get decisionsSourceQuestion => 'A question of a session';

  @override
  String get decisionsSourcePlan => 'A plan of a session';

  @override
  String get decisionsSourcePermission => 'A permission request of a session';

  @override
  String get decisionsCardRecommended => 'Recommended';

  @override
  String decisionsCardWhy(String why, String confidence) {
    return 'Why: $why (confidence: $confidence)';
  }

  @override
  String decisionsCardSure(String confidence) {
    return 'Confidence: $confidence';
  }

  @override
  String get decisionsCardConfidenceLow => 'low';

  @override
  String get decisionsCardConfidenceMedium => 'medium';

  @override
  String get decisionsCardConfidenceHigh => 'high';

  @override
  String get decisionsCardOther => 'Other answer';

  @override
  String get decisionsCardText => 'Your text';

  @override
  String get decisionsCardConfirmYes => 'Yes';

  @override
  String get decisionsCardConfirmNo => 'No';

  @override
  String get decisionsCardUnknownKind =>
      'This version cannot show this kind of question. Answer it from another screen.';

  @override
  String get decisionsCardAnswer => 'Answer';

  @override
  String get decisionsCardAnswering => 'Answering…';

  @override
  String get decisionsCardOpenSession => 'Open the session';

  @override
  String decisionsCardProgress(int index, int count) {
    return 'Question $index of $count';
  }

  @override
  String get decisionsCardNext => 'Next';

  @override
  String get decisionsCardBack => 'Back';

  @override
  String get decisionsCardReadOnly =>
      'This phone is not approved to decide. Approve it in the browser to answer from here.';

  @override
  String get decisionsOutcomeByYou => 'Answered by you.';

  @override
  String get decisionsOutcomeByYouOnWeb => 'Answered by you, in the browser.';

  @override
  String get decisionsOutcomeByDeadline => 'Answered by its deadline, with the recommendation.';

  @override
  String get decisionsOutcomeGoneSuperseded => 'Withdrawn: it no longer waits for an answer.';

  @override
  String get decisionsOutcomeGoneCancelled => 'Cancelled: it no longer waits for an answer.';

  @override
  String get decisionsOutcomeGoneExpired => 'Expired: its deadline passed with no answer.';

  @override
  String get decisionErrorNotFound => 'This decision is not here any more.';

  @override
  String get decisionErrorNotOwned => 'This decision is not yours to answer.';

  @override
  String get decisionErrorAnswerInvalid =>
      'That answer does not fit the question. Check each one and send again.';

  @override
  String get decisionErrorAlreadyAnswered => 'This decision was already answered.';

  @override
  String get decisionErrorGone => 'This decision is no longer waiting for an answer.';

  @override
  String get decisionErrorNotAnswerableHere => 'This request is answered in its session.';

  @override
  String get workflowErrorNotFound => 'This workflow does not exist.';

  @override
  String get workflowErrorRunForbidden => 'That run belongs to somebody else.';

  @override
  String get workflowErrorImportMediaType =>
      'This is not a workflow file: send a .yaml, or a .zip of them.';

  @override
  String get workflowErrorRunNotFound => 'This run does not exist.';

  @override
  String get workflowErrorChanged => 'Another version of this workflow was saved meanwhile.';

  @override
  String get workflowErrorInvalid => 'This version has errors and cannot be activated.';

  @override
  String get workflowErrorNotActive => 'This workflow is not active.';

  @override
  String get workflowErrorAlreadyRunning =>
      'This workflow is already running as many times as it allows.';

  @override
  String get workflowErrorHeldQueueFull =>
      'Workflows are paused, and this one has too many runs waiting.';

  @override
  String get workflowErrorWatchLimit => 'This installation watches no more folders.';

  @override
  String get workflowErrorActivationStale => 'This is not the version you reviewed.';

  @override
  String get workflowErrorRunStateConflict => 'This run cannot do that in the state it is in now.';

  @override
  String get workflowErrorRemediationStale => 'This error was already handled on another screen.';

  @override
  String get workflowErrorImportUnsupported => 'This file cannot be read as a workflow.';

  @override
  String diagnosticsCheckWorkflows(String active, String discarded, String parked) {
    return '$active workflow runs in course, $parked of them parked waiting for a person; $discarded triggers refused since the backend started.';
  }

  @override
  String get diagnosticsCheckTitleWorkflows => 'Workflow runs';

  @override
  String get diagnosticsCheckHelpWorkflows =>
      'How many runs of workflows are in course — running, waiting, paused or interrupted — and how many triggers were refused by a limit (the rate, the depth, the concurrency) since the backend started. Only informative: a refusal is a limit doing its work.';

  @override
  String get workflowsMenuEntry => 'Workflows';

  @override
  String get workflowsTitle => 'Workflows';

  @override
  String get workflowsHelpOpen => 'What is this?';

  @override
  String workflowsHelpBody(String agent) {
    return 'A workflow is a text that says what $agent does, in which order and when. Only its active version runs. Here you see each workflow and its state: active, inactive, invalid, or a new version waiting for review. From the phone you turn a workflow off, turn on again the version that was already active, run it by hand and pause or resume them all. A version that was never active is read and turned on on the web, where its text and its changes can be reviewed.';
  }

  @override
  String get workflowsLoading => 'Loading workflows…';

  @override
  String get workflowsEmptyTitle => 'No workflow yet';

  @override
  String get workflowsEmptyBody =>
      'Workflows are written and imported on the web; once one is there, it shows here.';

  @override
  String get workflowsRunsAction => 'Runs';

  @override
  String get workflowsStateActive => 'Active';

  @override
  String workflowsStatePending(int version) {
    return 'Version $version waits for review';
  }

  @override
  String get workflowsStateInactive => 'Inactive';

  @override
  String get workflowsStateInvalid => 'Invalid';

  @override
  String workflowsLastRun(String status) {
    return 'Last run: $status';
  }

  @override
  String get workflowsNeverRan => 'Never ran';

  @override
  String get workflowsSwitchOn => 'Workflows are on';

  @override
  String workflowsSwitchOff(int held) {
    return 'Workflows are paused — $held runs waiting';
  }

  @override
  String get workflowsPauseAll => 'Pause all';

  @override
  String get workflowsResumeAll => 'Resume all';

  @override
  String get workflowsPauseTitle => 'Pause all workflows?';

  @override
  String workflowsPauseBody(int count) {
    return 'The runs in course ($count) stop at their next step, and new ones wait in a queue until you resume.';
  }

  @override
  String get workflowsCancel => 'Cancel';

  @override
  String get workflowsSheetLoading => 'Reading the workflow…';

  @override
  String get workflowsRun => 'Run';

  @override
  String get workflowsDeactivate => 'Turn off';

  @override
  String workflowsDeactivateTitle(String name) {
    return 'Turn $name off?';
  }

  @override
  String get workflowsDeactivateBody =>
      'Its triggers stop starting runs; the runs in course go on. The same version can be turned on again from here.';

  @override
  String workflowsReactivate(int version) {
    return 'Turn version $version on again';
  }

  @override
  String workflowsReactivateTitle(String name) {
    return 'Turn $name on again?';
  }

  @override
  String workflowsReactivateBody(int version) {
    return 'Version $version was already reviewed and active; its triggers start runs again.';
  }

  @override
  String get workflowsReactivateConfirm => 'Turn on';

  @override
  String get workflowsReviewOnWeb =>
      'Review it on the web: a version that was never active is read and turned on there, where its text and its changes can be seen.';

  @override
  String get workflowsOpenLastRun => 'Open the last run';

  @override
  String get workflowRunsTitle => 'Workflow runs';

  @override
  String workflowRunsHelpBody(String agent) {
    return 'A run is one time a workflow was carried out: each step with its prompt, its output and its cost, the decisions it asked for and the errors it met. The ones in course come first; open one to follow it step by step, pause, stop or answer an error. A run follows the version of the workflow that was active when it began, and $agent works in the sessions it opens.';
  }

  @override
  String get workflowRunsLoading => 'Loading runs…';

  @override
  String get workflowRunsEmptyTitle => 'No runs here';

  @override
  String get workflowRunsEmptyBody =>
      'Runs appear here when a workflow starts — by its trigger or by Run.';

  @override
  String get workflowRunsNotStarted => 'Not started';

  @override
  String workflowRunsStarted(String when) {
    return 'Started $when';
  }

  @override
  String workflowRunCost(String amount, String unit) {
    return '$amount $unit';
  }

  @override
  String workflowRunCostOf(String amount, String budget, String unit) {
    return '$amount of $budget $unit';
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
  String get workflowRunStatusQueued => 'Queued';

  @override
  String get workflowRunStatusRunning => 'Running';

  @override
  String get workflowRunStatusWaiting => 'Waiting';

  @override
  String get workflowRunStatusPaused => 'Paused';

  @override
  String get workflowRunStatusSucceeded => 'Succeeded';

  @override
  String get workflowRunStatusFailed => 'Failed';

  @override
  String get workflowRunStatusStopped => 'Stopped';

  @override
  String get workflowRunStatusInterrupted => 'Interrupted';

  @override
  String get workflowRunStatusUnknown => 'Unknown';

  @override
  String get workflowStepStatusPending => 'Pending';

  @override
  String get workflowStepStatusRunning => 'Running';

  @override
  String get workflowStepStatusWaiting => 'Waiting';

  @override
  String get workflowStepStatusSucceeded => 'Succeeded';

  @override
  String get workflowStepStatusFailed => 'Failed';

  @override
  String get workflowStepStatusSkipped => 'Skipped';

  @override
  String get workflowStepStatusCancelled => 'Cancelled';

  @override
  String get workflowStepStatusUnknown => 'Unknown';

  @override
  String get workflowControlPause => 'Pause';

  @override
  String get workflowControlResume => 'Resume';

  @override
  String get workflowControlStop => 'Stop';

  @override
  String get workflowControlAbort => 'Abort';

  @override
  String get workflowControlContinue => 'Continue';

  @override
  String get workflowAbortTitle => 'Abort this run?';

  @override
  String get workflowAbortBody =>
      'The step in course is interrupted now, and the run ends as stopped. This cannot be undone.';

  @override
  String get workflowStopTitle => 'Stop this run?';

  @override
  String get workflowStopBody => 'The run ends at its next safe point, and no further step starts.';

  @override
  String get workflowKeepRunning => 'Keep running';

  @override
  String get workflowRemediationRetry => 'Try again';

  @override
  String get workflowRemediationStop => 'Stop the run';

  @override
  String get workflowRemediationRaiseLimit => 'Raise the limit and continue';

  @override
  String get workflowRemediationResumeConversation => 'Resume the conversation';

  @override
  String get workflowRemediationOldVersion => 'Go on with the old version';

  @override
  String get workflowRemediationUnknown => 'Unknown remedy';

  @override
  String get workflowRunTitle => 'Workflow run';

  @override
  String workflowRunHelpBody(String agent) {
    return 'Each step of this run, as it happens. The controls follow its state: pause only while it runs, resume only while paused; stop and abort ask first. An error shows what it offers as buttons; the one you choose is applied once, even if another screen chooses at the same time — then this screen says so and reads the run again. The sessions $agent works in are in the timeline.';
  }

  @override
  String get workflowRunLoading => 'Loading the run…';

  @override
  String get workflowRunStatus => 'Status';

  @override
  String get workflowRunDuration => 'Duration';

  @override
  String get workflowRunSpent => 'Spent';

  @override
  String workflowRunWaiting(int count) {
    return '$count decisions waiting';
  }

  @override
  String get workflowRunTimeline => 'Timeline';

  @override
  String get workflowRunNoSteps => 'No step started yet.';

  @override
  String workflowRunStep(int seq, String step, String status) {
    return '#$seq $step — $status';
  }

  @override
  String get workflowRunPrompt => 'Prompt';

  @override
  String get workflowRunOutput => 'Output';

  @override
  String get workflowRunErrors => 'Errors';

  @override
  String get workflowRunNoErrors => 'No error in this run.';

  @override
  String get workflowRunDecisions => 'Decisions';

  @override
  String get workflowRunNoDecisions => 'This run asked for no decision.';

  @override
  String workflowRunDecisionWaiting(String title) {
    return '$title — waiting for an answer';
  }

  @override
  String workflowRunDecisionAnsweredWeb(String title) {
    return '$title — answered on the web';
  }

  @override
  String workflowRunDecisionAnsweredMobile(String title) {
    return '$title — answered on the phone';
  }

  @override
  String workflowRunAppliedWeb(String action) {
    return 'Applied on the web: $action';
  }

  @override
  String workflowRunAppliedMobile(String action) {
    return 'Applied on the phone: $action';
  }

  @override
  String get workflowRunErrorSessionFailed =>
      'The session of this step ended with a failure or dropped.';

  @override
  String get workflowRunErrorInvalidOutput =>
      'What the agent answered did not have the shape this step asks for.';

  @override
  String get workflowRunErrorPermissionDenied =>
      'A tool was denied, and the session could not go on.';

  @override
  String workflowRunErrorLimitExceeded(String limit, String max) {
    return 'The run reached its limit ($limit: $max).';
  }

  @override
  String get workflowRunErrorTimeout => 'This step ran past its time.';

  @override
  String get workflowRunErrorInterrupted => 'The backend restarted in the middle of this step.';

  @override
  String get workflowRunErrorNoCapacity =>
      'There was no room for one more session on this machine.';

  @override
  String get workflowRunErrorDeliveryFailed => 'What this step sends could not be delivered.';

  @override
  String workflowRunErrorDefinitionChanged(String action) {
    return 'This step does not run on this installation as the workflow was written ($action).';
  }

  @override
  String workflowRunErrorVerificationFailed(String exitCode) {
    return 'The command of the project did not pass (exit code $exitCode).';
  }

  @override
  String get workflowRunErrorNoProgress =>
      'The same failure came back, and trying again would learn nothing.';

  @override
  String get workflowRunErrorInvalidAnswer =>
      'The answer did not fit the question asked, and it went to you.';

  @override
  String get workflowRunErrorUnknown =>
      'This step ended with an error this version of the app does not know.';

  @override
  String workflowStartTitle(String name) {
    return 'Run $name';
  }

  @override
  String workflowStartHelpBody(String agent) {
    return 'A run by hand starts the active version of this workflow now, with what you fill in here — never a newer version still waiting for review. A field left empty takes its default. If the workflows are paused, the run waits in the queue until they are resumed. $agent works in the sessions the run opens.';
  }

  @override
  String get workflowStartLoading => 'Reading what it asks for…';

  @override
  String get workflowStartDescription => 'Fill in what this workflow asks for to start.';

  @override
  String get workflowStartNoInputs => 'This workflow asks for nothing: it starts as it is.';

  @override
  String workflowStartRequired(String label) {
    return '$label (required)';
  }

  @override
  String workflowStartExample(String example) {
    return 'For example: $example';
  }

  @override
  String get workflowStartChoose => 'Choose…';

  @override
  String get workflowStartYes => 'Yes';

  @override
  String get workflowStartNo => 'No';

  @override
  String get workflowStartPathHint => 'The path of a folder on the machine';

  @override
  String get workflowStartListHint => 'One per line';

  @override
  String get workflowStartConfirm => 'Run';

  @override
  String get workflowStartHeld =>
      'The workflows are paused: this run waits in the queue until they are resumed.';

  @override
  String get workflowRuleRequired => 'This is required.';

  @override
  String get workflowRuleType => 'This is not the kind of value this field takes.';

  @override
  String get workflowRuleUnknown => 'This workflow does not ask for this.';

  @override
  String workflowBadgeOpened(String name) {
    return 'Opened by the workflow $name';
  }

  @override
  String get workflowBadgeUnnamed => 'Opened by a workflow';

  @override
  String get workflowRunImportedBadge => 'Imported';

  @override
  String get workflowRunWasInCourse => 'It was in course when it was exported.';

  @override
  String workflowRunOpenAtOrigin(String title) {
    return '$title — open at the origin';
  }

  @override
  String get workflowRunConversationElsewhere =>
      'The conversation is available only on the machine it came from.';

  @override
  String get workflowRunRetentionNextRun => 'This run leaves with the next run of this workflow.';

  @override
  String workflowRunRetentionDays(int count) {
    return 'This run leaves in $count day(s).';
  }

  @override
  String get workflowErrorRunImported =>
      'This run was imported: it is history and takes no controls.';

  @override
  String get workflowRunShareWarning =>
      'The file carries the prompts, the summaries, the output and the logs of commands — which may have printed a secret — and the names of who decided. Exporting is written to the audit trail.';

  @override
  String get workflowErrorRunExportUnrecorded =>
      'The export could not be recorded in the trail, so nothing was exported. Try again in a moment.';

  @override
  String workflowRunImportedFrom(String file, String at) {
    return 'from $file, on $at';
  }

  @override
  String get workflowRunShareMenu => 'Share';

  @override
  String get workflowRunShareReport => 'Share the report';

  @override
  String get workflowRunSharePackage => 'Share the package';

  @override
  String get workflowRunShareTitle => 'Share this run?';

  @override
  String get workflowRunShareConfirm => 'Share';

  @override
  String get workflowRunShareKeep => 'Cancel';

  @override
  String get workflowRunSharing => 'Getting the file of the run…';

  @override
  String get workflowRunShareStop => 'Stop';

  @override
  String get workflowRunShareSaved => 'The file of the run was saved.';

  @override
  String get workflowRunShareUnavailable => 'Nothing on this phone can receive the file.';

  @override
  String get workflowRunRetentionShare => 'Share the package';

  @override
  String get workflowAutonomySupervised => 'Supervised';

  @override
  String get workflowAutonomySupervisedMeaning => 'Every decision and every error waits for you.';

  @override
  String get workflowAutonomyBalanced => 'Balanced';

  @override
  String get workflowAutonomyBalancedMeaning =>
      'The run fixes what it can — one retry with the diagnosis — and asks you about the rest.';

  @override
  String get workflowAutonomyAutonomous => 'Autonomous';

  @override
  String get workflowAutonomyAutonomousMeaning =>
      'The run decides as its profile says and only stops for what it cannot decide; you read it all in the report.';

  @override
  String get workflowCommitPerItem => 'One commit per batch';

  @override
  String get workflowCommitAtEnd => 'One commit at the end';

  @override
  String get workflowCommitNever => 'No commits';

  @override
  String get workflowBatchesTitle => 'Batches';

  @override
  String get workflowBatchesParked =>
      'This batch is waiting for you: its session was closed and comes back when you answer.';

  @override
  String get workflowBatchesVerification => 'Verification';

  @override
  String get workflowNoteDone => 'done';

  @override
  String get workflowNotePartial => 'partial';

  @override
  String get workflowNoteBlocked => 'blocked';

  @override
  String get workflowNoteFiles => 'Files changed';

  @override
  String get workflowNoteDecided => 'Decided alone';

  @override
  String get workflowNoteRemaining => 'Left to do';

  @override
  String get workflowNoteIssues => 'Open issues';

  @override
  String get workflowNotesTitle => 'Notes';

  @override
  String get workflowNotesNone => 'No batch left a note yet.';

  @override
  String get workflowEvidenceEmpty => '(empty)';

  @override
  String get workflowEvidenceLoading => 'Reading…';

  @override
  String get workflowEvidenceTruncated => 'This log was cut: only its start and its end were kept.';

  @override
  String get decisionSeeInFlow => 'See in the flow';

  @override
  String get workflowEvidenceSeeLog => 'See the log';

  @override
  String get workflowEvidenceSeeDiff => 'See the diff';

  @override
  String get workflowItemControlSkip => 'Skip the batch';

  @override
  String get workflowItemControlRetry => 'Repeat the batch';

  @override
  String get workflowItemControlTakeover => 'Take it over';

  @override
  String get workflowItemControlHandback => 'Hand it back';

  @override
  String get workflowItemKeep => 'Cancel';

  @override
  String get workflowItemSkipBody => 'The batches that wait for this one are skipped too.';

  @override
  String get workflowItemRetryBody => 'The batch runs again from the start when the run goes on.';

  @override
  String get workflowRemediationRetryWithGuidance => 'Retry with guidance';

  @override
  String get workflowRemediationSkipItem => 'Skip the batch';

  @override
  String get workflowRemediationResumeFrom => 'Resume from a step';

  @override
  String get workflowRemediationGrantRule => 'Allow and retry';

  @override
  String get workflowRemediationTakeOver => 'Take it over';

  @override
  String get workflowRemediationEditAndResume => 'Edit the workflow and resume';

  @override
  String get workflowConsequenceRetry => 'One more session for the step that failed.';

  @override
  String get workflowConsequenceStop => 'The run stops here; what is done stays.';

  @override
  String get workflowConsequenceRaiseLimit => 'The limit goes up and the run goes on.';

  @override
  String get workflowConsequenceResumeConversation =>
      'The same conversation goes on, with what it knew.';

  @override
  String get workflowConsequenceOldVersion => 'The run goes on in the version it started with.';

  @override
  String get workflowConsequenceRetryWithGuidance =>
      'One more session, with your guidance in its prompt.';

  @override
  String get workflowConsequenceSkipItem =>
      'The batch is skipped, and the ones that wait for it; the next one starts.';

  @override
  String get workflowConsequenceResumeFrom => 'The run goes back to the step and batch you choose.';

  @override
  String get workflowConsequenceGrantRule => 'A rule is granted, and the step runs again.';

  @override
  String get workflowConsequenceTakeOver => 'The run waits, paused, while you work on the batch.';

  @override
  String get workflowConsequenceEditAndResume =>
      'The run goes on in a newer version of its workflow.';

  @override
  String get workflowConsequenceIgnoreAndContinue =>
      'The step ends as skipped, nothing is sent, and the run goes on to the next step.';

  @override
  String get workflowDecisionAuthorizeDuringRun => 'Allow during this run';

  @override
  String get workflowDecisionAuthorizeAlways => 'Always allow in this project';

  @override
  String get workflowDecisionAuthorizeNo => 'Do not allow';

  @override
  String get workflowDecisionEscalatedPrompt => 'What should the run do?';

  @override
  String get workflowParkedApprove => 'Approve';

  @override
  String get workflowParkedReject => 'Reject';

  @override
  String get workflowParkedPlanPrompt => 'The batch proposes this plan. Go on with it?';

  @override
  String get workflowPreflightOptionContinue => 'Go on as it is';

  @override
  String get workflowPreflightOptionWorktree => 'Work in a worktree of its own';

  @override
  String get workflowPreflightOptionCancel => 'Cancel the run';

  @override
  String get workflowPreflightOptionReuse => 'Use the branch that exists';

  @override
  String get workflowPreflightOptionSuffix => 'Create another branch';

  @override
  String get workflowPreflightOptionRaise => 'Raise the budget';

  @override
  String get workflowRemedyApply => 'Apply';

  @override
  String get workflowRemedyCancel => 'Cancel';

  @override
  String get workflowRemedyGuidance => 'Guidance for the next attempt';

  @override
  String get workflowRemedyPattern => 'Rule';

  @override
  String get workflowRuleMaxItems => 'There are more items than a run takes.';

  @override
  String get workflowRunFormAutonomy => 'Autonomy';

  @override
  String get workflowRunFormBudget => 'Budget (US\$)';

  @override
  String get workflowRunFormChooseFolderFirst =>
      'Choose the folder first: the spec is a file or a folder inside it.';

  @override
  String get workflowRunFormCommit => 'Commits';

  @override
  String get workflowRunFormFolder => 'Folder';

  @override
  String get workflowRunFormRun => 'Run';

  @override
  String get workflowRunFormStarting => 'Starting…';

  @override
  String get workflowRunFormTimeout => 'Maximum time';

  @override
  String get workflowRunFormBudgetHint => 'Empty, no limit';

  @override
  String get workflowRunFormTimeoutHint => 'For example 2h or 90m — empty, no limit';

  @override
  String get workflowTemplatesTitle => 'Run a model';

  @override
  String get workflowTemplatesLoading => 'Loading the models…';

  @override
  String get workflowTemplatesUnavailable =>
      'The agent of this installation cannot run this model: it has no structured output.';

  @override
  String get workflowListAdd => 'Add';

  @override
  String get workflowListAddHint => 'A new item';

  @override
  String get decisionsListApprove => 'Approve the list as it is';

  @override
  String get decisionsListReject => 'Reject';

  @override
  String get decisionsListEmpty => 'The proposed list is empty: add what should run, or reject it.';

  @override
  String get workflowErrorEvidenceNotFound =>
      'There is nothing to show here: the run kept no such log, works outside git, or left no commit.';

  @override
  String get workflowTemplateBatchesTitle => 'Implement in batches';

  @override
  String get workflowTemplateBatchesDescription =>
      'One session per batch you list, each verified by the command of the project, fixed up to three times and diagnosed before you are asked.';

  @override
  String get workflowTemplateUntilDoneTitle => 'Implement until done';

  @override
  String get workflowTemplateUntilDoneDescription =>
      'A session at a time takes the next part of the spec, until the notes say nothing is left.';

  @override
  String get workflowTemplateWorkItemTitle => 'Run a work item';

  @override
  String get workflowTemplateWorkItemDescription =>
      'A session breaks the item into batches; you approve the list, and each batch runs as in \"Implement in batches\".';

  @override
  String get workflowTemplateInputSpec => 'Spec or plan';

  @override
  String get workflowTemplateInputBatches => 'Batches';

  @override
  String get workflowTemplateInputVerify => 'Verification command';

  @override
  String get workflowTemplateInputSize => 'Size of a batch';

  @override
  String get workflowTemplateInputItem => 'Work item';

  @override
  String get workflowTemplateWorkItemApproveTitle => 'Approve the batches of the work item';

  @override
  String get workflowTemplateWorkItemApprovePrompt => 'Run these batches, in this order?';

  @override
  String workflowDecisionAuthorizeTitle(String command) {
    return 'Run the verification “$command”?';
  }

  @override
  String workflowDecisionAuthorizePrompt(String command, String folder) {
    return 'The run wants to run “$command” in $folder. No rule allows it yet.';
  }

  @override
  String workflowDecisionEscalatedTitle(String item, String step) {
    return '$item failed at $step';
  }

  @override
  String workflowDecisionParkedTitle(String step) {
    return 'A batch is waiting for you at $step';
  }

  @override
  String workflowDecisionPreflightTitle(String count) {
    return 'Before the run: $count question(s)';
  }

  @override
  String workflowParkedPermissionPrompt(String kind, String subject) {
    return 'The batch asked to use $kind: $subject';
  }

  @override
  String workflowPreflightDirtyPrompt(String count) {
    return 'The folder has $count change(s) not committed.';
  }

  @override
  String workflowPreflightBranchPrompt(String branch) {
    return 'The branch $branch already exists.';
  }

  @override
  String workflowPreflightIdentityPrompt(String folder) {
    return 'Git in $folder has no name or e-mail to sign the commits.';
  }

  @override
  String workflowPreflightBudgetPrompt(String estimate, String batches, String budget) {
    return 'The estimate is $estimate for $batches batch(es), above the budget of $budget.';
  }

  @override
  String workflowBatchesProgress(int done, int total) {
    return '$done of $total batches done';
  }

  @override
  String workflowBatchesAttempts(int count) {
    return '$count fix(es)';
  }

  @override
  String workflowBatchesCost(String amount, String unit) {
    return '$amount $unit';
  }

  @override
  String workflowNoteTitle(String status) {
    return 'Handoff note · $status';
  }

  @override
  String workflowEvidenceLogTitle(String name) {
    return 'Log $name';
  }

  @override
  String workflowEvidenceDiffTitle(String batch) {
    return 'Diff of $batch';
  }

  @override
  String get workflowEvidenceWrap => 'Wrap the lines';

  @override
  String get workflowEvidenceNoWrap => 'Scroll the lines sideways';

  @override
  String workflowItemSkipTitle(String name) {
    return 'Skip “$name”?';
  }

  @override
  String workflowItemRetryTitle(String name) {
    return 'Repeat “$name”?';
  }

  @override
  String get workflowItemRevertTitle => 'Revert its commit first?';

  @override
  String get workflowItemRevertBody =>
      'The batch left a commit on the branch of the run. Reverting it undoes its work before it runs again.';

  @override
  String get workflowItemRevertKeep => 'Keep the commit';

  @override
  String get workflowItemRevertConfirm => 'Revert';

  @override
  String get workflowItemStatusPending => 'Waiting';

  @override
  String get workflowItemStatusRunning => 'Working';

  @override
  String get workflowItemStatusVerifying => 'Verifying';

  @override
  String get workflowItemStatusFixing => 'Fixing';

  @override
  String get workflowItemStatusBlocked => 'Blocked';

  @override
  String get workflowItemStatusDone => 'Done';

  @override
  String get workflowItemStatusSkipped => 'Skipped';

  @override
  String get workflowItemStatusFailed => 'Failed';

  @override
  String get workflowItemStatusUnknown => 'Unknown state';

  @override
  String workflowListItemNumbered(int number, String item) {
    return '$number. $item';
  }

  @override
  String workflowListUp(int number) {
    return 'Move item $number up';
  }

  @override
  String workflowListDown(int number) {
    return 'Move item $number down';
  }

  @override
  String workflowListRemove(int number) {
    return 'Remove item $number';
  }

  @override
  String workflowListRename(int number) {
    return 'Rename item $number';
  }

  @override
  String get workflowListRenameConfirm => 'Rename';

  @override
  String workflowRemedyOnWeb(String action) {
    return '$action: open this run on the web — it is done there.';
  }

  @override
  String workflowRunDiagnosis(String cause) {
    return 'Probable cause: $cause';
  }

  @override
  String get workflowRunFormNoFolder => 'Choose a folder';

  @override
  String get workflowRunFormPickSpec => 'Pick the spec';

  @override
  String get workflowTemplatesBack => 'The models';

  @override
  String get workflowTemplatesEmpty => 'There is no model to run.';

  @override
  String get workflowTemplatesMenuEntry => 'Run a model';

  @override
  String workflowTemplatesHelpBody(String agent) {
    return 'Each model is a workflow of the product: you fill in its form and it runs on the folder you chose, batch after batch, each one verified and committed on a branch of its own. The same form sent twice starts one run only. Nothing is ever pushed — pushing is yours. $agent works in the sessions the run opens.';
  }

  @override
  String decisionsCardConsequence(String consequence) {
    return 'What it does: $consequence';
  }

  @override
  String decisionsListTooMany(String max) {
    return 'The proposed list has more than $max items: cut it to run.';
  }

  @override
  String decisionsListCount(int count) {
    return '$count item(s)';
  }

  @override
  String decisionsListCountOf(int count, int max) {
    return '$count of at most $max item(s)';
  }

  @override
  String get workflowAnsweredFixed =>
      'Answered by the workflow, with the answer it was written with.';

  @override
  String get workflowAnsweredResponder => 'Answered by the responder of the workflow.';

  @override
  String get workflowAnsweredPerson =>
      'The person answered first: the step had nothing left to do.';

  @override
  String workflowAnsweredHandedOver(String reason) {
    return 'Handed back to the person: $reason';
  }

  @override
  String workflowConflictBadge(String workflows) {
    return 'In conflict with $workflows — narrow a trigger on the web.';
  }

  @override
  String get workflowFlowTitle => 'Flow';

  @override
  String get workflowFlowOpen => 'Flow';

  @override
  String get workflowFlowView => 'View the flow';

  @override
  String get workflowFlowHelpBody =>
      'The steps of this run drawn as a flow, in the places the web draws them. Each step says what it is and where the run stands on it — in colour, icon and words; the legend explains them. Pinch and drag to move around, and “Fit” brings the whole flow back. Tap a step to see its executions and, when it failed, what can be done about it. The drawing follows the run as it goes.';

  @override
  String get workflowFlowWorkflowHelpBody =>
      'The steps of this workflow drawn as a flow — the active version, or the latest when none is active. Read only: the flow is edited on the web. Pinch and drag to move around, and “Fit” brings the whole flow back; the legend explains what each shape and line means.';

  @override
  String get workflowFlowReadOnly => 'Read only — the flow is edited on the web.';

  @override
  String get workflowFlowLoading => 'Loading the drawing…';

  @override
  String get workflowFlowEmpty => 'Nothing to draw yet.';

  @override
  String get workflowFlowEmptyBody =>
      'This version has no flow to draw — its text does not read as a workflow. Open it on the web to fix it.';

  @override
  String get workflowFlowOffline =>
      'Offline — this is the last drawing. It is read again when the connection returns.';

  @override
  String get workflowFlowFit => 'Fit the whole flow';

  @override
  String get workflowFlowLegend => 'Legend';

  @override
  String get workflowFlowLegendKinds => 'Kinds of step';

  @override
  String get workflowFlowLegendEdges => 'Kinds of link';

  @override
  String get workflowFlowLegendStates => 'States in a run';

  @override
  String get workflowFlowLegendNext => 'the step that follows';

  @override
  String get workflowFlowLegendBranch => 'taken when its condition holds';

  @override
  String get workflowFlowLegendElse => 'taken when no condition before it holds';

  @override
  String get workflowFlowLegendLoopBack => 'goes back, at most the number of visits shown';

  @override
  String get workflowFlowLegendError => 'taken when the step fails';

  @override
  String get workflowFlowLegendExhausted => 'taken when the step used up its visits';

  @override
  String get workflowFlowKindTrigger => 'Trigger';

  @override
  String get workflowFlowKindSession => 'Session';

  @override
  String get workflowFlowKindHuman => 'Decision';

  @override
  String get workflowFlowKindNotify => 'Notice';

  @override
  String get workflowFlowKindWait => 'Wait';

  @override
  String get workflowFlowKindCheck => 'Check';

  @override
  String get workflowFlowKindRun => 'Child run';

  @override
  String get workflowFlowKindAnswer => 'Answer';

  @override
  String get workflowFlowKindGroup => 'Group';

  @override
  String get workflowFlowKindEnd => 'End';

  @override
  String get workflowFlowKindFail => 'Failure';

  @override
  String get workflowFlowKindMissing => 'Missing step';

  @override
  String get workflowFlowKindStep => 'Step';

  @override
  String get workflowFlowStateDone => 'Done';

  @override
  String get workflowFlowStateRunning => 'Running';

  @override
  String get workflowFlowStateWaiting => 'Waiting for you';

  @override
  String get workflowFlowStateFailed => 'Failed';

  @override
  String get workflowFlowStateSkipped => 'Skipped';

  @override
  String get workflowFlowStateNotRun => 'Not run';

  @override
  String get workflowFlowEdgeNext => 'next';

  @override
  String get workflowFlowEdgeBranch => 'if';

  @override
  String get workflowFlowEdgeElse => 'otherwise';

  @override
  String get workflowFlowEdgeLoopBack => 'back';

  @override
  String get workflowFlowEdgeError => 'on error';

  @override
  String get workflowFlowEdgeExhausted => 'when exhausted';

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
    return 'Errors: $count';
  }

  @override
  String workflowFlowNodeSteps(int count) {
    return '$count steps inside';
  }

  @override
  String get workflowFlowNodeUnreachable => 'No run reaches this step';

  @override
  String get workflowFlowNodeHere => 'Is here';

  @override
  String workflowFlowNodeVisits(int count) {
    return '×$count';
  }

  @override
  String get workflowFlowBatch => 'Batch';

  @override
  String workflowFlowBatchItem(String label, String status) {
    return '$label — $status';
  }

  @override
  String workflowFlowBatchIteration(int index) {
    return 'Iteration $index';
  }

  @override
  String get workflowFlowExecutions => 'Executions';

  @override
  String get workflowFlowNoExecutions => 'This step has not run.';

  @override
  String get workflowFlowRemediations => 'What can be done';

  @override
  String workflowFlowConfirmTitle(String action) {
    return '$action?';
  }

  @override
  String get workflowFlowImported => 'An imported run: its history only — nothing to remedy here.';

  @override
  String workflowFlowStaleApplied(String action, String from, String ago) {
    return 'Already applied: $action, by you, $from, $ago ago. The run was read again.';
  }

  @override
  String get workflowFlowStaleFromWeb => 'on the web';

  @override
  String get workflowFlowStaleFromMobile => 'on the phone';

  @override
  String get workflowFlowStaleFromProfile => 'by the profile of the run';

  @override
  String get workflowFlowStaleFromElsewhere => 'on another screen';

  @override
  String get folderSessionAssistant => 'Workflow assistant';

  @override
  String get workflowRunOpenOnWeb => 'Open on the web';

  @override
  String get openOnWebFailed => 'No app on this phone opens this address.';

  @override
  String get workflowScheduleHeading => 'Schedule';

  @override
  String workflowScheduleNext(String time) {
    return 'Next: $time';
  }

  @override
  String get workflowSchedulePaused => 'Nothing is scheduled while your workflows are paused.';

  @override
  String workflowScheduleLast(String time) {
    return 'Last: $time';
  }

  @override
  String get workflowScheduleNeverFired => 'Has not run on schedule yet';

  @override
  String workflowScheduleMissed(int count) {
    return 'Missed: $count';
  }

  @override
  String get workflowScheduleMissedTitle => 'Times that did not run';

  @override
  String get workflowScheduleMissedHelp =>
      'A time that could not run is skipped, never caught up. The newest first; the 20 most recent are kept here, every one in the audit trail.';

  @override
  String workflowScheduleAndMore(int count) {
    return 'and $count more';
  }

  @override
  String workflowScheduleZoneTip(String zone) {
    return 'The time zone of the workflow is $zone; the times are shown in yours.';
  }

  @override
  String get workflowMissReasonBackendDown => 'The server was off';

  @override
  String get workflowMissReasonConcurrency => 'A run was still going';

  @override
  String get workflowMissReasonPaused => 'Workflows were paused';

  @override
  String get workflowMissReasonRate => 'The runs of the hour were used up';

  @override
  String get workflowMissReasonWorkspaceBusy => 'Another run held the folder';

  @override
  String get workflowMissReasonUnknown => 'Another reason';

  @override
  String get workflowRemediationIgnoreAndContinue => 'Ignore and continue';

  @override
  String workflowDeliveryVia(String channel, String outcome) {
    return '$channel: $outcome';
  }

  @override
  String get workflowDeliveryMail => 'Email';

  @override
  String get workflowDeliveryWebhook => 'Webhook';

  @override
  String get workflowDeliveryChannel => 'Delivery';

  @override
  String get workflowDeliveryOutcomeRefused => 'the server refused it';

  @override
  String get workflowDeliveryOutcomeUnreachable => 'the server could not be reached';

  @override
  String get workflowDeliveryOutcomeTimeout => 'no answer in time';

  @override
  String workflowDeliveryOutcomeStatus(String status) {
    return 'the server answered $status';
  }

  @override
  String get workflowDeliveryOutcomeUnknown => 'whether it arrived is not known';

  @override
  String get workflowDeliveryOutcomeRefusedByPolicy =>
      'refused before sending — the address, the mail settings or the allowlist changed';

  @override
  String get workflowDeliveryOutcomeResponseTooLarge =>
      'the answer was larger than this installation accepts';

  @override
  String workflowDeliveryOutcomeOther(String outcome) {
    return 'another failure ($outcome)';
  }

  @override
  String get mailErrorNotConfigured =>
      'Mail is not set up on this server, so nothing can be sent. Whoever runs the server sets the mail server in Settings → Environment variables.';

  @override
  String get mailErrorNoAddress =>
      'The server has not seen your verified email address yet. Sign out and sign in again, then try once more.';

  @override
  String mailErrorSendFailed(String outcome) {
    return 'The mail server did not take the mail ($outcome). Check the mail server settings, then try again in a moment.';
  }

  @override
  String get mailSettingsTitle => 'Email';

  @override
  String get mailSettingsPurpose =>
      'Where the mail of your workflows goes, and a test to see it arrive.';

  @override
  String get mailSettingsLoading => 'Reading the mail settings…';

  @override
  String get mailSettingsStateLabel => 'Mail on this server';

  @override
  String get mailSettingsStateTip =>
      'Whether this server has a mail server to send through. Without one the backend still runs, and every workflow that sends mail is invalid.';

  @override
  String get mailSettingsOn => 'On';

  @override
  String get mailSettingsOff => 'Off';

  @override
  String get mailSettingsOnHelp => 'This server has a mail server: your workflows can mail you.';

  @override
  String get mailSettingsMissingServer =>
      'No mail server is set. Whoever runs this machine sets it in Environment variables, in the group “Email and webhooks”; until then, every workflow that sends mail is invalid.';

  @override
  String get mailSettingsAddressLabel => 'Your address';

  @override
  String get mailSettingsAddressTip =>
      'The address your identity provider verified for you, from your most recent sign-in.';

  @override
  String get mailSettingsOnlyDestination =>
      'It is the only possible destination: a workflow mails you and nobody else.';

  @override
  String get mailSettingsNoAddress => 'Not known yet';

  @override
  String get mailSettingsMissingAddress =>
      'The server has not seen a verified email address of yours. Sign out and sign in again; if it stays empty, your identity provider does not say your address is verified.';

  @override
  String get mailSettingsLastTestLabel => 'Last test';

  @override
  String get mailSettingsLastTestTip =>
      'When you last sent yourself a test email from this screen or from the app.';

  @override
  String get mailSettingsNeverTested => 'Never sent';

  @override
  String get mailSettingsTestSend => 'Send a test email';

  @override
  String get mailSettingsTestSending => 'Sending…';

  @override
  String mailSettingsTestWait(String seconds) {
    return 'Again in $seconds s';
  }

  @override
  String get mailSettingsTestTip =>
      'Sends one short email to your address, in the language on screen — one every 30 seconds.';

  @override
  String mailSettingsTestSent(String address) {
    return 'The server took the test email to $address. It should arrive in a moment — look in the spam folder too.';
  }

  @override
  String mailSettingsTestRateLimited(String seconds) {
    return 'One test every 30 seconds. Again in $seconds s.';
  }

  @override
  String get mailSettingsHelpWhat =>
      'A workflow step “Send an email” mails the owner of the workflow, and nobody else: the address is the one your identity provider verified, never one written in the workflow. The body is Markdown, sent as safe HTML with a plain-text copy.';

  @override
  String get mailSettingsHelpStates =>
      'On: this server has a mail server. Off: it has none — the mail server is set in Environment variables, group “Email and webhooks”, by whoever runs the machine. Your address appears after a sign-in that carried a verified email.';

  @override
  String get mailSettingsHelpNotRecorded =>
      'Every email sent and every test is written to the audit trail with a digest of the address, never the address itself. The password of the mail server stays in a file on the server.';

  @override
  String get mailSettingsHelpOpen => 'Help';

  @override
  String get webhookSettingsTitle => 'Webhooks';

  @override
  String get webhookSettingsPurpose =>
      'The addresses your workflows may call with the step “Call a webhook”.';

  @override
  String get webhookSettingsSource =>
      'The list comes from the allowlist file of the installation: only whoever runs this machine changes it.';

  @override
  String get webhookSettingsReadOnly => 'Read-only';

  @override
  String get webhookSettingsReadOnlyTip =>
      'Changing a webhook is editing the webhooks: section of the allowlist file on the machine; the server reads it again on SIGHUP.';

  @override
  String get webhookSettingsLoading => 'Reading the webhooks…';

  @override
  String get webhookSettingsCaption => 'Webhooks you may call';

  @override
  String webhookSettingsCount(int count) {
    return '$count webhooks';
  }

  @override
  String get webhookSettingsLabel => 'Name';

  @override
  String get webhookSettingsLabelTip => 'The name the installation gave the webhook.';

  @override
  String get webhookSettingsOrigin => 'Origin';

  @override
  String get webhookSettingsOriginTip =>
      'Scheme, host and port: an address of this webhook starts with exactly this.';

  @override
  String get webhookSettingsPathPrefix => 'Path prefix';

  @override
  String get webhookSettingsPathPrefixTip =>
      'The path of an address of this webhook has to be under this prefix.';

  @override
  String get webhookSettingsHeaders => 'Fixed headers';

  @override
  String get webhookSettingsHeadersTip =>
      'Headers the server adds to every call. Only their names are shown: the values, secrets included, never leave the server.';

  @override
  String get webhookSettingsNoHeaders => 'None';

  @override
  String get webhookSettingsEmpty => 'No webhook for you';

  @override
  String get webhookSettingsEmptyHelp =>
      'Whoever runs this machine lists webhooks in the webhooks: section of the allowlist file, naming who may use each one. Until one names you, a workflow cannot call any address.';

  @override
  String get webhookSettingsHelpWhat =>
      'A workflow step “Call a webhook” sends a POST or a PUT to an address inside one of these entries — the origin exactly, the path under its prefix. Any other address makes the workflow invalid.';

  @override
  String get webhookSettingsHelpStates =>
      'The list shows only the entries that name you. A redirect is followed only to another address of the list, and the fixed headers are not sent after one.';

  @override
  String get webhookSettingsHelpNotRecorded =>
      'Every call is written to the audit trail with the entry, the status and the size of the answer — never the body nor a header value.';

  @override
  String get mailScreenTitle => 'Email and webhooks';
}

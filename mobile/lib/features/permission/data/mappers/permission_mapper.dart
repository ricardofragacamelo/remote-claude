/// Reads the permission frames — and the server's answer about one request — as the app's own
/// words.
///
/// This is the only file that knows both the wire and the permission entities. A frame, or a map
/// decoded from HTTP, never leaves `data/`.
///
/// A payload missing anything a person needs in order to decide is **dropped**, not shown with a
/// blank in it: a card that cannot say what it is asking about is a card nobody can answer
/// honestly.
library;

// The wire's own question classes stay out: the domain's are the ones read here (plan 24).
import 'package:remote_claude/core/network/contracts/protocol.g.dart' hide QuestionAnswer;
import 'package:remote_claude/core/conversation/tool_call.dart';
import 'package:remote_claude/core/network/tool_wire.dart';
import 'package:remote_claude/features/permission/data/mappers/workflow_answer_mapper.dart';
import 'package:remote_claude/features/permission/data/mappers/wire_fields.dart';
import 'package:remote_claude/features/permission/domain/entities/permission_event.dart';
import 'package:remote_claude/features/permission/domain/entities/permission_lookup.dart';
import 'package:remote_claude/features/permission/domain/entities/permission_outcome.dart';
import 'package:remote_claude/features/permission/domain/entities/permission_request.dart';
import 'package:remote_claude/features/permission/domain/entities/plan_interaction.dart';
import 'package:remote_claude/features/permission/domain/entities/question.dart';
import 'package:remote_claude/features/permission/domain/entities/workflow_answer.dart';

/// The frames of the permission round trip, by name. Nothing else in the app spells them.
abstract final class PermissionFrames {
  static const String requested = 'permission.requested';
  static const String resolve = 'permission.resolve';
  static const String resolved = 'permission.resolved';
  static const String extend = 'permission.extend';
  static const String extended = 'permission.extended';
  static const String handedOver = 'permission.handedOver';
}

/// The event a frame carries, or `null` when it is not a permission frame this build can read.
PermissionEvent? permissionEventFrom(Envelope frame) {
  final Map<String, Object?> payload = frame.payload ?? const <String, Object?>{};

  switch (frame.type) {
    case PermissionFrames.requested:
      final String? sessionId = frame.sessionId;
      final PermissionRequest? request = sessionId == null
          ? null
          : permissionRequestFrom(payload, sessionId: sessionId);
      return request == null ? null : PermissionAsked(request: request, frameId: frame.id);

    case PermissionFrames.resolved:
      final PermissionOutcome? outcome = permissionOutcomeFrom(payload);
      return outcome == null ? null : PermissionSettled(outcome);

    case PermissionFrames.extended:
      return _extended(payload);

    case PermissionFrames.handedOver:
      return _handedOver(payload);

    default:
      return null;
  }
}

/// Why the server refused an extension, read from its error frame, or `null` when the error is
/// about something else.
///
/// "Already over" covers both refusals the contract has for it — answered, and expired — because
/// the card does the same for both: nothing, until the settlement arrives and removes it.
ExtensionRefusal? extensionRefusalFrom(Envelope error) {
  final Map<String, Object?> payload = error.payload ?? const <String, Object?>{};

  if (payload['messageKey'] == 'permission.error.extensionLimitReached') {
    return ExtensionRefusal.ceiling;
  }

  return switch (payload['code']) {
    'PERMISSION_REQUEST_NOT_FOUND' || 'PERMISSION_REQUEST_EXPIRED' => ExtensionRefusal.over,
    _ => null,
  };
}

/// A request as the contract's `permission.requested` describes it, or `null` when it is not one.
PermissionRequest? permissionRequestFrom(
  Map<String, Object?> payload, {
  required String sessionId,
}) {
  final String? requestId = wireText(payload, 'requestId');
  // What the card is drawn by: the kind and the label of the call — never the engine's own name for
  // the tool, which this build does not read (plan 28, B-19).
  final ToolCall? call = toolCallFrom(payload);
  // The key of what is asked, by kind — required by the contract: a payload missing it is a payload
  // from something that is not this protocol.
  final String? title = wireText(payload, 'title');
  final DateTime? expiresAt = wireInstant(payload, 'expiresAt');
  final RiskHint? riskHint = switch (wireText(payload, 'riskHint')) {
    'read' => RiskHint.read,
    'write' => RiskHint.write,
    'destructive' => RiskHint.destructive,
    _ => null,
  };

  if (requestId == null || call == null || title == null || expiresAt == null || riskHint == null) {
    return null;
  }

  final _Offers offers = _offersOf(payload);

  return PermissionRequest(
    requestId: requestId,
    sessionId: sessionId,
    toolUseId: wireText(payload, 'toolUseId') ?? '',
    call: call,
    titleKey: title,
    engine: _engineOf(payload['origin']),
    description: wireText(payload, 'description'),
    riskHint: riskHint,
    // Absent reads as `true`. The safe default is not a convenience here: it is the rule.
    defaultToNo: payload['defaultToNo'] != false,
    expiresAt: expiresAt,
    scopes: offers.scopes,
    rule: offers.rule,
    reaches: offers.reaches,
    // What is asked beyond leave to run a tool, by the interaction's kind — never by the tool.
    interaction: questionInteractionFrom(payload['interaction']),
    plan: planInteractionFrom(payload['interaction']),
    handledBy: workflowRefFrom(payload['handledBy']),
    handedOver: handOverFrom(payload['handedOver']),
  );
}

/// The engine of the request's origin — read only to name it in a sentence, never to decide.
String? _engineOf(Object? origin) =>
    origin is Map<String, Object?> ? wireText(origin, 'engine') : null;

/// What a yes may reach: the scopes offered, the lifetime of their rules, and the reaches.
typedef _Offers = ({List<PermissionScope> scopes, RuleOffer? rule, List<RuleReach> reaches});

/// The scopes and the reaches of a request, read together because each needs the other: a
/// persisted scope is offered only with something to persist.
_Offers _offersOf(Map<String, Object?> payload) {
  final Object? sentReaches = payload['reaches'];
  final List<RuleReach>? sent = sentReaches is List<Object?> ? _reaches(sentReaches) : null;
  final ({List<PermissionScope> scopes, RuleOffer? rule}) read = _offered(
    payload['suggestions'],
    patternless: sent != null && sent.isNotEmpty,
  );
  final String? exact = read.rule?.pattern;
  // A server that sends no reaches offers the one reach it always had: the exact pattern (S-80).
  final List<RuleReach> reaches =
      sent ??
      (exact == null
          ? const <RuleReach>[]
          : <RuleReach>[
              RuleReach(kind: RuleReachKind.exact, patterns: <String>[exact]),
            ]);

  // Without a reach, a persisted scope would leave nothing behind: it is not offered.
  return reaches.isEmpty
      ? (
          scopes: read.scopes
              .where((PermissionScope scope) => !scope.isPersisted)
              .toList(growable: false),
          rule: null,
          reaches: reaches,
        )
      : (scopes: read.scopes, rule: read.rule, reaches: reaches);
}

/// The reaches this build knows, in the order the server sent them. One it does not know, or cannot
/// read, is dropped rather than offered.
List<RuleReach> _reaches(List<Object?> entries) => <RuleReach>[
  for (final Object? entry in entries)
    if (entry is Map<String, Object?>) ?_reach(entry),
];

RuleReach? _reach(Map<String, Object?> entry) {
  final RuleReachKind? kind = switch (wireText(entry, 'reach')) {
    'exact' => RuleReachKind.exact,
    'prefix' => RuleReachKind.prefix,
    'tool' => RuleReachKind.tool,
    _ => null,
  };
  final Object? patterns = entry['patterns'];

  if (kind == null ||
      patterns is! List<Object?> ||
      patterns.isEmpty ||
      patterns.any((Object? pattern) => pattern is! String)) {
    return null;
  }

  return RuleReach(kind: kind, patterns: patterns.cast<String>());
}

/// How a request was settled, as `permission.resolved` says it, or `null` when it is not that.
PermissionOutcome? permissionOutcomeFrom(Map<String, Object?> payload) {
  final String? requestId = wireText(payload, 'requestId');
  final PermissionDecision? decision = wireDecision(payload, 'decision');

  if (requestId == null || decision == null) {
    return null;
  }

  final bool auto = payload['auto'] == true;
  final AnswerVia? via = switch (wireText(payload, 'via')) {
    'rule' => AnswerVia.rule,
    'allowAll' => AnswerVia.allowAll,
    'readOnly' => AnswerVia.readOnly,
    'sessionPolicy' => AnswerVia.sessionPolicy,
    'rulesOnly' => AnswerVia.rulesOnly,
    'workflow' => AnswerVia.workflow,
    _ => null,
  };

  return PermissionOutcome(
    requestId: requestId,
    decision: decision,
    auto: auto,
    // The deadline's refusal and a rule's are both automatic; only a rule has an author. Telling
    // them apart is the difference between "nobody answered in time" and "you said so earlier". A
    // refusal that says why — the read-only mode has no author either — is not the deadline.
    expired:
        auto &&
        decision == PermissionDecision.deny &&
        wireText(payload, 'resolvedBy') == null &&
        via == null,
    origin: switch (wireText(payload, 'resolvedFrom')) {
      'web' => AnswerOrigin.web,
      'mobile' => AnswerOrigin.mobile,
      _ => AnswerOrigin.unknown,
    },
    // The tool it was about: a request a rule settled was never asked here, and this is how the line
    // of its tool still says so (plan 10, B-20).
    toolUseId: wireText(payload, 'toolUseId'),
    via: via,
    // The event carries the answers; the server's revalidation the questions too (plan 24, S-94).
    interaction: questionInteractionFrom(payload['interaction']),
    answers: questionAnswersFrom(payload['answers']),
    answeredBy: workflowRefFrom(payload['answeredBy']),
  );
}

/// The body of `GET /sessions/:sessionId/permissions/:requestId`, or `null` when it is not one.
///
/// `pending` carries the same payload the socket's `permission.requested` does, so the card drawn
/// from it is the card the stream would have drawn; `resolved` carries what `permission.resolved`
/// does ([D-22](../../../../../docs/plans/02-mobile-approval/decisions.md#d-22--revalidar-é-perguntar-não-esperar)).
PermissionLookup? permissionLookupFrom(Object? body, {required String sessionId}) {
  if (body is! Map<String, Object?>) {
    return null;
  }

  switch (body['status']) {
    case 'pending':
      final Object? payload = body['request'];
      final PermissionRequest? request = payload is Map<String, Object?>
          ? permissionRequestFrom(payload, sessionId: sessionId)
          : null;
      final Object? remaining = body['remainingExtensions'];
      return request == null
          ? null
          : LookupPending(request, remainingExtensions: remaining is int ? remaining : null);

    case 'resolved':
      final PermissionOutcome? outcome = permissionOutcomeFrom(body);
      return outcome == null ? null : LookupSettled(outcome);

    default:
      return null;
  }
}

PermissionEvent? _extended(Map<String, Object?> payload) {
  final String? requestId = wireText(payload, 'requestId');
  final DateTime? expiresAt = wireInstant(payload, 'expiresAt');
  final Object? remaining = payload['remainingExtensions'];

  return requestId == null || expiresAt == null || remaining is! int
      ? null
      : PermissionDeadlineMoved(
          requestId: requestId,
          expiresAt: expiresAt,
          remainingExtensions: remaining,
        );
}

/// A request a workflow handed back (plan 35, D-02), or `null` when the frame is not one.
PermissionEvent? _handedOver(Map<String, Object?> payload) {
  final String? requestId = wireText(payload, 'requestId');
  final DateTime? expiresAt = wireInstant(payload, 'expiresAt');
  final HandOver? handOver = handOverFrom(payload);
  return requestId == null || expiresAt == null || handOver == null
      ? null
      : PermissionHandedOver(requestId: requestId, expiresAt: expiresAt, handOver: handOver);
}

/// The scopes this build honours, `once` always first, and the rule the persisted ones would grant.
///
/// A suggestion for a scope this build cannot honour is dropped rather than offered: the server
/// would refuse it, and a button that always fails is worse than one that is not there. A persisted
/// scope that arrives without its pattern and its lifetime is dropped for the same reason and one
/// more: "don't ask again" without saying about what, or for how long, is the button R-02 is about
/// (S-67).
///
/// [patternless] — whether a persisted scope may arrive without its `exact` pattern: when the server
/// sends reaches, the patterns travel there.
({List<PermissionScope> scopes, RuleOffer? rule}) _offered(
  Object? suggestions, {
  required bool patternless,
}) {
  final Set<PermissionScope> offered = <PermissionScope>{PermissionScope.once};
  RuleOffer? rule;

  if (suggestions is List<Object?>) {
    for (final Object? entry in suggestions) {
      if (entry is! Map<String, Object?>) {
        continue;
      }

      switch (wireText(entry, 'scope')) {
        case 'session':
          offered.add(PermissionScope.session);
        case 'project' || 'always':
          final RuleOffer? described = _ruleOffer(entry, patternless: patternless);
          if (described != null) {
            offered.add(
              wireText(entry, 'scope') == 'project'
                  ? PermissionScope.project
                  : PermissionScope.always,
            );
            rule = described;
          }
      }
    }
  }

  // In the order the screen offers them, whatever order they arrived in: the narrowest first.
  return (
    scopes: PermissionScope.values.where(offered.contains).toList(growable: false),
    rule: rule,
  );
}

RuleOffer? _ruleOffer(Map<String, Object?> entry, {required bool patternless}) {
  final String? pattern = wireText(entry, 'pattern');
  final Object? lifetimeMs = entry['lifetimeMs'];

  return (pattern == null && !patternless) || lifetimeMs is! int || lifetimeMs <= 0
      ? null
      : RuleOffer(
          pattern: pattern,
          lifetime: Duration(milliseconds: lifetimeMs),
        );
}

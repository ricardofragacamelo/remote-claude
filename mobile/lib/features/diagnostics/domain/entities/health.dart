/// The health of the installation, as the app's own model (plan 18, B-43, B-44).
///
/// Pure Dart. The report arrives already filtered by role by the backend (D-09): nothing here hides
/// what came, nor asks for what this person may not see (S-149). The grouping and the order are the
/// web's (`health-view.ts`, D-51), so the two screens read the same.
library;

import 'package:equatable/equatable.dart';

/// The state of one check.
enum HealthStatus {
  ok,
  warn,
  fail,
  timeout,
  skipped,
  unknown;

  /// The status named [wire] — `unknown` for a word this build does not know.
  static HealthStatus fromWire(String? wire) =>
      HealthStatus.values.where((HealthStatus status) => status.name == wire).firstOrNull ??
      HealthStatus.unknown;

  /// It asks something of somebody — what the summary counts.
  bool get isProblem =>
      this == HealthStatus.fail || this == HealthStatus.timeout || this == HealthStatus.warn;

  /// How bad: the worst first.
  int get severity => switch (this) {
    HealthStatus.fail => 0,
    HealthStatus.timeout => 1,
    HealthStatus.warn => 2,
    HealthStatus.unknown => 3,
    HealthStatus.skipped => 4,
    HealthStatus.ok => 5,
  };
}

/// Where the screen groups an item; `engine` is one group per engine.
enum HealthCategory {
  server,
  database,
  engine,
  access,
  mobile,
  resources;

  /// The category named [wire] — `server` for a word this build does not know.
  static HealthCategory fromWire(String? wire) =>
      HealthCategory.values.where((HealthCategory each) => each.name == wire).firstOrNull ??
      HealthCategory.server;
}

/// Which engine an item of the `engine` category is about, as `GET /engines` names it.
class HealthEngine extends Equatable {
  const HealthEngine({required this.id, required this.displayName});

  final String id;
  final String displayName;

  @override
  List<Object?> get props => <Object?>[id, displayName];
}

/// One check.
class HealthItem extends Equatable {
  const HealthItem({
    required this.id,
    required this.category,
    required this.status,
    required this.messageKey,
    this.engine,
    this.reason,
    this.params = const <String, String>{},
    this.fixKey,
    this.durationMs = 0,
    this.details,
  });

  /// Stable — what "check only this one" names.
  final String id;
  final HealthCategory category;
  final HealthEngine? engine;
  final HealthStatus status;

  /// A reason of the catalogue (`HEALTH_*`), absent at `ok`.
  final String? reason;
  final String messageKey;
  final Map<String, String> params;

  /// What to do, translated by the client — absent when there is nothing to do.
  final String? fixKey;
  final int durationMs;

  /// What the check measured — what reveals the machine only for an operator.
  final Map<String, Object?>? details;

  @override
  List<Object?> get props => <Object?>[id, category, engine, status, reason, messageKey, params];
}

/// The report.
class HealthReport extends Equatable {
  const HealthReport({
    required this.status,
    required this.checkedAt,
    required this.cached,
    required this.items,
    this.traceId,
  });

  /// The worst of the items.
  final HealthStatus status;
  final DateTime checkedAt;

  /// A run less than the cache's age ago, not a new one.
  final bool cached;
  final List<HealthItem> items;

  /// The run that produced it — what an operator's "see in the logs" opens.
  final String? traceId;

  /// How many items ask something of somebody.
  int get problems => items.where((HealthItem item) => item.status.isProblem).length;

  /// This report with the items of a run of only some checks put in place of the old ones.
  HealthReport merged(HealthReport fresh) {
    final Map<String, HealthItem> byId = <String, HealthItem>{
      for (final HealthItem item in fresh.items) item.id: item,
    };
    final Set<String> known = items.map((HealthItem item) => item.id).toSet();
    final List<HealthItem> next = <HealthItem>[
      for (final HealthItem item in items) byId[item.id] ?? item,
      ...fresh.items.where((HealthItem item) => !known.contains(item.id)),
    ];

    return HealthReport(
      status: worstOf(next),
      checkedAt: fresh.checkedAt,
      cached: fresh.cached,
      items: next,
      traceId: fresh.traceId ?? traceId,
    );
  }

  @override
  List<Object?> get props => <Object?>[status, checkedAt, cached, items, traceId];
}

/// The worst of [items], as a report says it — `ok` when none asks anything.
HealthStatus worstOf(List<HealthItem> items) {
  if (items.any(
    (HealthItem item) => item.status == HealthStatus.fail || item.status == HealthStatus.timeout,
  )) {
    return HealthStatus.fail;
  }
  return items.any((HealthItem item) => item.status == HealthStatus.warn)
      ? HealthStatus.warn
      : HealthStatus.ok;
}

/// One group of the screen: a category, or one engine.
class HealthGroup extends Equatable {
  const HealthGroup({required this.id, required this.category, required this.items, this.engine});

  final String id;
  final HealthCategory category;
  final HealthEngine? engine;

  /// The problems first, the worst first.
  final List<HealthItem> items;

  /// Whether anything in it asks something of somebody.
  bool get hasProblem => items.any((HealthItem item) => item.status.isProblem);

  @override
  List<Object?> get props => <Object?>[id, category, engine, items];
}

/// [items] the problems first, the worst first, and the rest in the order the backend gave.
List<HealthItem> problemsFirst(List<HealthItem> items) {
  final List<(int, HealthItem)> indexed = <(int, HealthItem)>[
    for (int index = 0; index < items.length; index += 1) (index, items[index]),
  ];
  indexed.sort(((int, HealthItem) a, (int, HealthItem) b) {
    final int bySeverity = a.$2.status.severity.compareTo(b.$2.status.severity);
    return bySeverity != 0 ? bySeverity : a.$1.compareTo(b.$1);
  });
  return <HealthItem>[for (final (int, HealthItem) each in indexed) each.$2];
}

/// The report as the screen draws it (S-148): one group per category — one per engine, by the
/// `displayName` the item carries —, the groups with a problem first, then in the order Server,
/// Database, the engines, Access, Phone, Resources (D-51).
List<HealthGroup> groupsOf(List<HealthItem> items) {
  final Map<String, List<HealthItem>> byGroup = <String, List<HealthItem>>{};

  for (final HealthItem item in items) {
    final String id = item.category == HealthCategory.engine
        ? 'engine:${item.engine?.id ?? ''}'
        : item.category.name;
    (byGroup[id] ??= <HealthItem>[]).add(item);
  }

  final List<HealthGroup> groups = <HealthGroup>[
    for (final MapEntry<String, List<HealthItem>> entry in byGroup.entries)
      HealthGroup(
        id: entry.key,
        category: entry.value.first.category,
        engine: entry.value.first.engine,
        items: problemsFirst(entry.value),
      ),
  ];

  // Dart's sort is not stable: the position the backend gave breaks every tie.
  int rank(HealthGroup group) =>
      (group.hasProblem ? 0 : 1) * 1000000 + group.category.index * 1000 + groups.indexOf(group);

  return groups.toList()..sort((HealthGroup a, HealthGroup b) => rank(a).compareTo(rank(b)));
}

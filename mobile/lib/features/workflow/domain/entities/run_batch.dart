/// The batches of a run (plan 34, B-35): where each is, what it left — its handoff note, its
/// verification, its commit.
library;

import 'package:equatable/equatable.dart';

/// Where a batch is.
enum ItemStatus { pending, running, verifying, fixing, blocked, done, skipped, failed, unknown }

/// The state of a batch by the word of the contract — one this build does not know is `unknown`.
ItemStatus itemStatusNamed(String name) => ItemStatus.values.firstWhere(
  (ItemStatus each) => each.name == name,
  orElse: () => ItemStatus.unknown,
);

/// The controls of one batch (plan 34, B-17).
enum ItemControl {
  skip,
  retry,
  takeover,
  handback;

  /// Whether it is asked first: skipping takes the batch out, repeating throws its work away.
  bool get asked => this == ItemControl.skip || this == ItemControl.retry;
}

/// The note a batch session gave back — text of the agent, shown as text (D-06).
class RunHandoff extends Equatable {
  const RunHandoff({
    required this.status,
    required this.summary,
    this.filesChanged = const <String>[],
    this.decisionsTaken = const <String>[],
    this.remaining = const <String>[],
    this.openIssues = const <String>[],
  });

  /// `done`, `partial` or `blocked`.
  final String status;
  final String summary;
  final List<String> filesChanged;
  final List<String> decisionsTaken;
  final List<String> remaining;
  final List<String> openIssues;

  @override
  List<Object?> get props => <Object?>[
    status,
    summary,
    filesChanged,
    decisionsTaken,
    remaining,
    openIssues,
  ];
}

/// What the verification of a batch came to.
class RunVerification extends Equatable {
  const RunVerification({required this.passed, required this.summary, this.log});

  final bool passed;

  /// The failure lines and the score, or the last lines.
  final String summary;

  /// The name of the log that keeps the whole output.
  final String? log;

  /// The first line it says — "112 passed".
  String? get headline {
    for (final String line in summary.split('\n')) {
      if (line.trim().isNotEmpty) {
        return line.trim();
      }
    }
    return null;
  }

  @override
  List<Object?> get props => <Object?>[passed, summary, log];
}

/// The commit a batch left.
class RunCommit extends Equatable {
  const RunCommit({required this.sha, required this.branch, this.reverted = false});

  final String sha;
  final String branch;

  /// A remediation took it back.
  final bool reverted;

  String get short => sha.length > 7 ? sha.substring(0, 7) : sha;

  @override
  List<Object?> get props => <Object?>[sha, branch, reverted];
}

/// One batch of a run.
class RunItem extends Equatable {
  const RunItem({
    required this.loop,
    required this.loopSeq,
    required this.index,
    required this.status,
    this.label,
    this.attempts = 0,
    this.startedAt,
    this.finishedAt,
    this.handoff,
    this.verification,
    this.commit,
  });

  /// The `foreach` or `repeat` step it belongs to.
  final String loop;

  /// The entry of that step — a loop visited again has batches of its own.
  final int loopSeq;
  final int index;
  final ItemStatus status;

  /// The batch as written; `null` on an iteration of a `repeat`.
  final String? label;

  /// How many fixes it took.
  final int attempts;
  final DateTime? startedAt;
  final DateTime? finishedAt;
  final RunHandoff? handoff;
  final RunVerification? verification;
  final RunCommit? commit;

  /// What the batch is called: its label, or its number.
  String get name => label ?? '#${index + 1}';

  /// Whether it left a commit no remediation took back — what has a diff to show.
  bool get committed => commit != null && !commit!.reverted;

  /// Whether it is at work now.
  bool get atWork => const <ItemStatus>{
    ItemStatus.running,
    ItemStatus.verifying,
    ItemStatus.fixing,
  }.contains(status);

  /// How long it took, or has taken by [now].
  Duration? durationAt(DateTime now) {
    final DateTime? start = startedAt;
    if (start == null) {
      return null;
    }
    final Duration taken = (finishedAt ?? now).difference(start);
    return taken.isNegative ? Duration.zero : taken;
  }

  @override
  List<Object?> get props => <Object?>[
    loop,
    loopSeq,
    index,
    status,
    label,
    attempts,
    startedAt,
    finishedAt,
    handoff,
    verification,
    commit,
  ];
}

/// How far the batches went.
class RunProgress extends Equatable {
  const RunProgress({required this.done, required this.total});

  final int done;
  final int total;

  @override
  List<Object?> get props => <Object?>[done, total];
}

/// [items] with [item] in its place — sorted by loop entry and index.
List<RunItem> withItem(List<RunItem> items, RunItem item) =>
    <RunItem>[
      for (final RunItem entry in items)
        if (entry.loopSeq != item.loopSeq || entry.index != item.index) entry,
      item,
    ]..sort(
      (RunItem a, RunItem b) => a.loopSeq != b.loopSeq ? a.loopSeq - b.loopSeq : a.index - b.index,
    );

/// Of each loop, the batches of its latest entry — the earlier ones are history of the timeline.
List<RunItem> latestBatches(List<RunItem> items) {
  final Map<String, int> latest = <String, int>{};
  for (final RunItem item in items) {
    final int seen = latest[item.loop] ?? 0;
    latest[item.loop] = item.loopSeq > seen ? item.loopSeq : seen;
  }
  return <RunItem>[
    for (final RunItem item in items)
      if (latest[item.loop] == item.loopSeq) item,
  ];
}

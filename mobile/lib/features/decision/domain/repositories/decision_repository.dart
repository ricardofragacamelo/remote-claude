/// The decision box, as the app needs it.
library;

import 'package:remote_claude/features/decision/domain/entities/decision_item.dart';

/// What the screens ask of the box.
abstract interface class DecisionRepository {
  /// What waits, in the order of the box.
  Future<DecisionBox> open();

  /// One decision, open or with how it ended.
  Future<DecisionItem> one(String id);

  /// Answers a decision; the decision as it is now.
  Future<DecisionItem> answer(String id, List<DecisionAnswerItem> answers);

  /// Marks a decision seen (D-11).
  Future<void> seen(String id);
}

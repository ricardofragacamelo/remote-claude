/// The decision repository: the box's routes, as the entities the screens draw.
library;

import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/decision/data/datasources/decision_api_data_source.dart';
import 'package:remote_claude/features/decision/data/mappers/decision_mapper.dart';
import 'package:remote_claude/features/decision/domain/entities/decision_item.dart';
import 'package:remote_claude/features/decision/domain/repositories/decision_repository.dart';

/// [DecisionRepository] over the backend's HTTP API.
class DecisionRepositoryImpl implements DecisionRepository {
  const DecisionRepositoryImpl(this._api);

  final DecisionApiDataSource _api;

  @override
  Future<DecisionBox> open() async =>
      decisionBoxFrom(await _api.open()) ??
      (throw const UnexpectedFailure(traceId: unknownTraceId));

  @override
  Future<DecisionItem> one(String id) async =>
      decisionFrom(await _api.one(id)) ?? (throw const UnexpectedFailure(traceId: unknownTraceId));

  @override
  Future<DecisionItem> answer(String id, List<DecisionAnswerItem> answers) async =>
      decisionFrom(await _api.answer(id, answerBodyOf(answers))) ??
      (throw const UnexpectedFailure(traceId: unknownTraceId));

  @override
  Future<void> seen(String id) => _api.seen(id);
}

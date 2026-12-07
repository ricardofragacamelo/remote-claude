/// The one watch of the runs, for the whole app (plan 32, B-40, D-65).
///
/// Asked for once the socket is ready — and again when it comes back —, held while any screen holds
/// it, and let go when the last one lets go. Its frames are numbered by the connection's `seq`: a
/// hole in the numbering, or a watch taken again after the socket came back, says what the screens
/// hold is stale, and they read it again by its route. Let go while the server had not answered yet,
/// it waits for the answer only to let it go: no watch is ever left behind on the server.
library;

import 'dart:async';

import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_operations.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_feed.dart';
import 'package:remote_claude/features/workflow/workflow_providers.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'workflow_watch.g.dart';

/// What the watch tells the screens.
sealed class WorkflowSignal {
  const WorkflowSignal();
}

/// An event, in order — to apply without reading again (S-208).
final class WorkflowApplied extends WorkflowSignal {
  const WorkflowApplied(this.event);

  final WorkflowEvent event;
}

/// A frame was lost, or the watch was taken again: read again what is on screen (S-209).
final class WorkflowStale extends WorkflowSignal {
  const WorkflowStale();
}

/// The watch, shared by every screen that holds it.
class WorkflowWatch {
  WorkflowWatch(this._feed, {this._logger});

  final WorkflowFeed _feed;
  final AppLogger? _logger;
  final StreamController<WorkflowSignal> _signals = StreamController<WorkflowSignal>.broadcast();

  int _holders = 0;
  String? _asked;
  String? _watchId;
  int _lastSeq = 0;
  bool _watchedBefore = false;

  /// Let go while the answer was on its way: the answer is awaited only to let the watch go.
  bool _ending = false;

  StreamSubscription<WorkflowFeedUpdate>? _updates;
  StreamSubscription<bool>? _readiness;

  /// What the screens hear.
  Stream<WorkflowSignal> get signals => _signals.stream;

  /// The id the server gave the watch, while there is one.
  String? get watchId => _watchId;

  /// Holds the watch; answers what lets it go — once, however many times it is called.
  void Function() retain() {
    _holders += 1;
    if (_holders == 1) {
      _start();
    }
    bool released = false;
    return () {
      if (!released) {
        released = true;
        _release();
      }
    };
  }

  /// Lets the watch go on the server, and stops listening.
  Future<void> dispose() async {
    final String? id = _watchId;
    if (id != null) {
      _feed.unwatch(id);
    }
    _stop();
    await _signals.close();
  }

  void _start() {
    if (_ending) {
      // Held again before the answer came: that answer is this holder's watch.
      _ending = false;
      return;
    }
    _watchedBefore = false;
    _updates = _feed.updates.listen(_onUpdate);
    _readiness = _feed.readiness.listen(_onReadiness);
  }

  void _release() {
    _holders -= 1;
    if (_holders > 0) {
      return;
    }
    if (_asked != null) {
      _ending = true;
      return;
    }
    final String? id = _watchId;
    if (id != null) {
      _feed.unwatch(id);
    }
    _stop();
  }

  void _stop() {
    _watchId = null;
    _asked = null;
    _ending = false;
    unawaited(_updates?.cancel());
    unawaited(_readiness?.cancel());
    _updates = null;
    _readiness = null;
  }

  void _onReadiness(bool ready) {
    if (!ready) {
      // The server forgets the watches of a connection that ended: nothing is left to let go.
      _asked = null;
      _watchId = null;
      if (_ending) {
        _stop();
      }
      return;
    }
    if (!_ending && _asked == null && _watchId == null) {
      _lastSeq = 0;
      _asked = _feed.watch();
    }
  }

  void _onUpdate(WorkflowFeedUpdate update) {
    switch (update) {
      case WorkflowWatching(:final String watchId, :final String? commandId):
        _acknowledged(watchId, commandId);
      case WorkflowEvent():
        _onEvent(update);
    }
  }

  void _acknowledged(String watchId, String? commandId) {
    if (_asked == null || commandId != _asked) {
      return;
    }
    _asked = null;
    if (_ending) {
      _feed.unwatch(watchId);
      _stop();
      return;
    }
    _watchId = watchId;
    if (_watchedBefore) {
      _stale('rewatched');
    }
    _watchedBefore = true;
  }

  void _onEvent(WorkflowEvent event) {
    if (_watchId == null || event.watchId != _watchId) {
      return;
    }
    final bool inOrder = event.seq == _lastSeq + 1;
    _lastSeq = event.seq;
    if (inOrder) {
      _emit(WorkflowApplied(event));
    } else {
      _stale('gap');
    }
  }

  void _stale(String reason) {
    _logger?.debug(
      'workflow watch stale',
      op: LogOp.workflowWatch,
      fields: <String, Object?>{'reason': reason, 'seq': _lastSeq},
    );
    _emit(const WorkflowStale());
  }

  void _emit(WorkflowSignal signal) {
    if (!_signals.isClosed) {
      _signals.add(signal);
    }
  }
}

/// The watch, for the app's whole life — held only while a screen holds it.
@Riverpod(keepAlive: true)
WorkflowWatch workflowWatch(Ref ref) {
  final WorkflowWatch watch = WorkflowWatch(
    ref.watch(workflowWsDataSourceProvider),
    logger: ref.watch(appLoggerProvider),
  );
  ref.onDispose(() => unawaited(watch.dispose()));
  return watch;
}

/// Holds the watch for as long as [ref]'s provider lives, handing [onSignal] what it says.
void holdWatch(Ref ref, void Function(WorkflowSignal signal) onSignal) {
  final WorkflowWatch watch = ref.watch(workflowWatchProvider);
  final StreamSubscription<WorkflowSignal> signals = watch.signals.listen(onSignal);
  final void Function() release = watch.retain();
  ref.onDispose(() {
    unawaited(signals.cancel());
    release();
  });
}

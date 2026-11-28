/// The bookkeeping of one subscription over the socket (plan 18, B-37): the one asked for, the one
/// the server named, and the ones no longer wanted before their ack came.
///
/// A follow asked for and then let go before its ack would stay on the server with nobody reading
/// it: its ack is answered with an unfollow as soon as it names the subscription. A socket that goes
/// takes every subscription with it on the server, and nothing is let go then.
library;

/// One subscription of a screen.
class FollowHandle {
  FollowHandle(this._unfollow);

  final bool Function(String followId) _unfollow;
  final Set<String> _abandoned = <String>{};

  /// The subscription the server named, while there is one.
  String? followId;

  /// The command on its way, by the id it left with.
  String? asking;

  /// Neither followed nor being followed.
  bool get idle => followId == null && asking == null;

  /// Lets the subscription go — the one there is, or the one on its way, once its ack names it.
  void release() {
    final String? named = followId;
    final String? pending = asking;
    followId = null;
    asking = null;

    if (pending != null) {
      _abandoned.add(pending);
    }
    if (named != null) {
      _unfollow(named);
    }
  }

  /// The socket went, and its subscriptions with it: nothing to let go, nothing to wait for.
  void lost() {
    followId = null;
    asking = null;
    _abandoned.clear();
  }

  /// The ack of [commandId] named [named]: whether it is this handle's follow. One no longer wanted
  /// is let go here.
  bool accepts(String commandId, String named) {
    if (_abandoned.remove(commandId)) {
      _unfollow(named);
      return false;
    }
    if (commandId != asking) {
      return false;
    }
    asking = null;
    followId = named;
    return true;
  }

  /// Whether the refusal of [commandId] is of this handle's follow.
  bool refuses(String commandId) {
    if (_abandoned.remove(commandId) || commandId != asking) {
      return false;
    }
    asking = null;
    return true;
  }
}

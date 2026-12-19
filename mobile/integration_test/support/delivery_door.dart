/// The doubles of plan 37's suite (B-18), from the app's side of the run.
///
/// The same doors the Playwright suite goes through (`e2e/fixtures/delivery.ts`): the SMTP double the
/// scripted backend serves for the installation's mail, and the door that writes a scheduled time in
/// the past for the short tick of the stack to find (D-18) — reached the way the app reaches the
/// backend, through the web of the stack under `/api`. The emulator never reaches the database.
library;

import 'package:dio/dio.dart';
import 'package:remote_claude/core/config/app_config.dart';

import 'e2e_environment.dart';

/// Where the scripted backend serves the SMTP double, and the door of the schedules.
const String _mailDouble = '/e2e/mail-double';
const String _schedules = '/e2e/schedules';

/// One mail the double took: to whom, and its raw text.
typedef ReceivedMail = ({List<String> to, String raw});

/// Reads and steers the SMTP double, and makes scheduled times come due.
class DeliveryDoor {
  DeliveryDoor(BuildConfig build)
    : _doors = Dio(BaseOptions(baseUrl: talkingThrough(build).apiBaseUrl));

  final Dio _doors;

  /// Every mail the double took, oldest first.
  Future<List<ReceivedMail>> mails() async {
    final Response<Map<String, Object?>> answer = await _doors.get<Map<String, Object?>>(
      '$_mailDouble/messages',
    );
    return <ReceivedMail>[
      for (final Object? each in answer.data!['messages']! as List<Object?>)
        if (each case final Map<String, Object?> mail)
          (to: (mail['to']! as List<Object?>).cast<String>(), raw: mail['raw']! as String),
    ];
  }

  /// The mails forgotten, and the double taking mail again.
  Future<void> forgetMails() => _doors.delete<Object?>('$_mailDouble/messages');

  /// The double from now on: `accept`, `refuse` (`550`) or `silent`.
  Future<void> mailServer(String mode) =>
      _doors.put<Object?>('$_mailDouble/mode', data: <String, Object?>{'mode': mode});

  /// Waits until the double took [count] mails, and answers them.
  Future<List<ReceivedMail>> untilMails(int count) async {
    for (int tries = 0; tries < 60; tries += 1) {
      final List<ReceivedMail> taken = await mails();
      if (taken.length >= count) {
        return taken;
      }
      await Future<void>.delayed(const Duration(milliseconds: 500));
    }
    throw StateError('the mail double never took $count mails');
  }

  /// The next time of the schedule of [workflowId] written a second ago — and, [missed], the row
  /// unlooked-at for an hour, so the pass skips it as passed while the backend was off.
  Future<String> scheduleComesDue(String workflowId, {bool missed = false}) async {
    final Response<Map<String, Object?>> answer = await _doors.post<Map<String, Object?>>(
      '$_schedules/${Uri.encodeComponent(workflowId)}/due',
      data: <String, Object?>{'missed': missed},
    );
    return answer.data!['firedAt']! as String;
  }
}

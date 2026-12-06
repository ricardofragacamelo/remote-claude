/// The opener of decisions of plan 31's suite (B-21, D-35), from the app's side of the run.
///
/// The same door the Playwright suite knocks on (`e2e/fixtures/decisions.ts`): the scripted backend
/// opens the decision through `OpenDecisionUseCase` — the door the workflow of plan 32 will come in by
/// —, reached the way the app reaches the backend, through the web of the stack under `/api`. The
/// emulator never reaches the database.
library;

import 'package:dio/dio.dart';
import 'package:remote_claude/core/config/app_config.dart';

import 'e2e_environment.dart';

/// Where the scripted backend opens a decision — never part of the product's own entry point.
const String _door = '/e2e/decisions';

/// What every decision of the suite asks: one question, two options, the first recommended.
typedef DecisionWording = ({String question, String recommended, String other, String why});

/// Opens decisions for a person, and reads one back as a browser of theirs does.
class DecisionsDoor {
  DecisionsDoor(BuildConfig build, {required String accessToken})
    : _opener = Dio(BaseOptions(baseUrl: '${talkingThrough(build).apiBaseUrl}$_door')),
      _browser = backendAsThePerson(build, accessToken);

  final Dio _opener;
  final Dio _browser;

  /// Opens one decision titled [title] for [userId].
  ///
  /// @returns its id
  Future<String> open({
    required String userId,
    required String title,
    required DecisionWording wording,
  }) async {
    final Response<Map<String, Object?>> response = await _opener.post<Map<String, Object?>>(
      '',
      data: <String, Object?>{
        'userId': userId,
        'idempotencyKey': 'e2e-mobile-$title',
        'title': title,
        'context': null,
        'questions': <Object?>[
          <String, Object?>{
            'id': 'q1',
            'prompt': wording.question,
            'kind': 'single',
            'options': <Object?>[
              _option('ship', wording.recommended),
              _option('hold', wording.other),
            ],
            'allowOther': false,
            'recommendation': <String, Object?>{
              'option': 'ship',
              'why': wording.why,
              'confidence': 'high',
            },
          },
        ],
        'evidence': <Object?>[],
        'blocks': 'run',
        'deadline': null,
        'onDeadline': null,
      },
    );

    return response.data!['id']! as String;
  }

  /// The decision [id], as a browser of the same person reads it: `GET /decisions/:id`.
  Future<Map<String, Object?>> asTheBrowserReadsIt(String id) async =>
      (await _browser.get<Map<String, Object?>>('/decisions/${Uri.encodeComponent(id)}')).data!;

  /// The ids the browser's box holds: `GET /decisions?status=open`.
  Future<List<String>> openInTheBrowser() async {
    final Response<Map<String, Object?>> response = await _browser.get<Map<String, Object?>>(
      '/decisions',
      queryParameters: <String, Object?>{'status': 'open'},
    );

    return <String>[
      for (final Object? item in response.data!['items']! as List<Object?>)
        (item! as Map<String, Object?>)['id']! as String,
    ];
  }

  static Map<String, Object?> _option(String id, String label) => <String, Object?>{
    'id': id,
    'label': label,
    'description': null,
    'consequence': null,
    'needsText': false,
    'prefill': null,
  };
}

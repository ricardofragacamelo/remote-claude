/// The browser's sign-in, walked over HTTP — for what only a browser that just signed in may do.
///
/// Approving a phone asks for a recent login (plan 17, D-12): the backend reads the token's
/// `auth_time`. The app's own sign-in in this suite is a direct grant (`direct_grant_data_source`),
/// and the realm's provider sets no `auth_time` on a direct grant — measured on 2026-11-28 against
/// this realm: the claim's mapper reads a session note the password grant never writes. A direct
/// grant's token is refused with `401 STEP_UP_REQUIRED`, as it should be (S-135: no claim fails
/// closed).
///
/// So the browser's side signs in the way the web front does (`e2e/fixtures/auth.ts`, `signIn`):
/// the authorization code flow with PKCE on the web client, the login form filled and submitted,
/// and the code exchanged by the **backend**, at `/auth/session`. Nothing here mints a token.
library;

import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:crypto/crypto.dart';
import 'package:remote_claude/core/config/app_config.dart';

/// The public client the web front signs in with.
const String webClientId = 'remote-claude-web';

/// Where the provider sends the browser back — the route the web front registers.
const String webCallbackPath = '/callback';

/// Signs [user] in as the browser does, through [origin], and answers the access token the backend
/// handed back.
///
/// @throws [HttpException] naming the step that went wrong, with what the server said
Future<String> signedInAsTheBrowser(
  AppConfig config,
  String origin,
  Map<String, String> user,
) async {
  final HttpClient http = HttpClient();

  try {
    final String verifier = base64UrlEncode(
      List<int>.generate(32, (_) => Random.secure().nextInt(256)),
    ).replaceAll('=', '');
    final String challenge = base64UrlEncode(
      sha256.convert(ascii.encode(verifier)).bytes,
    ).replaceAll('=', '');
    final String state = base64UrlEncode(
      List<int>.generate(16, (_) => Random.secure().nextInt(256)),
    ).replaceAll('=', '');
    final String redirectUri = '$origin$webCallbackPath';

    // The login page, and the cookies that tie its form to this attempt.
    final HttpClientResponse page = await (await http.getUrl(
      Uri.parse('${config.oidcIssuer}/protocol/openid-connect/auth').replace(
        queryParameters: <String, String>{
          'response_type': 'code',
          'client_id': webClientId,
          'redirect_uri': redirectUri,
          'scope': config.oidcScopes,
          'state': state,
          'code_challenge': challenge,
          'code_challenge_method': 'S256',
        },
      ),
    )).close();
    final String html = await page.transform(utf8.decoder).join();
    final RegExpMatch? action = RegExp('action="([^"]+)"').firstMatch(html);

    if (page.statusCode != HttpStatus.ok || action == null) {
      throw HttpException('the provider showed no login form (${page.statusCode})');
    }

    // The form, submitted; the answer is the redirect back, which is not followed — the code is
    // single use, and it is the backend's to exchange.
    final HttpClientRequest submit =
        await http.postUrl(Uri.parse(action.group(1)!.replaceAll('&amp;', '&')))
          ..followRedirects = false
          ..cookies.addAll(page.cookies)
          ..headers.contentType = ContentType('application', 'x-www-form-urlencoded');
    submit.write(
      Uri(
        queryParameters: <String, String>{
          'username': user['username']!,
          'password': user['password']!,
        },
      ).query,
    );
    final HttpClientResponse submitted = await submit.close();
    await submitted.drain<void>();
    final Uri back = Uri.parse(submitted.headers.value(HttpHeaders.locationHeader) ?? '');
    final String? code = back.queryParameters['code'];

    if (back.queryParameters['state'] != state || code == null) {
      throw HttpException('the provider came back without a usable code (${submitted.statusCode})');
    }

    // The exchange, by the backend — exactly the web front's call.
    final HttpClientRequest exchange =
        await http.postUrl(Uri.parse('${config.apiBaseUrl}/auth/session'))
          ..headers.contentType = ContentType.json;
    exchange.write(
      jsonEncode(<String, String>{
        'code': code,
        'codeVerifier': verifier,
        'redirectUri': redirectUri,
      }),
    );
    final HttpClientResponse exchanged = await exchange.close();
    final String body = await exchanged.transform(utf8.decoder).join();

    if (exchanged.statusCode != HttpStatus.created) {
      throw HttpException('the backend refused the exchange (${exchanged.statusCode}): $body');
    }

    return (jsonDecode(body) as Map<String, Object?>)['accessToken']! as String;
  } finally {
    http.close(force: true);
  }
}

import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_en.dart';
import 'app_localizations_pt.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'generated/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale) : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const LocalizationsDelegate<AppLocalizations> delegate = _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegate, GlobalCupertinoLocalizations.delegate,
  /// and GlobalWidgetsLocalizations.delegate.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[Locale('en'), Locale('pt')];

  /// Name of the application, shown in the task switcher
  ///
  /// In en, this message translates to:
  /// **'remote-claude'**
  String get appTitle;

  /// Recovery action offered by the error view
  ///
  /// In en, this message translates to:
  /// **'Try again'**
  String get commonActionRetry;

  /// Ends the session on this device
  ///
  /// In en, this message translates to:
  /// **'Sign out'**
  String get commonActionSignOut;

  /// Tooltip of the ☰ at the start of the bar, which opens the side menu (plan 30)
  ///
  /// In en, this message translates to:
  /// **'Open the menu'**
  String get appMenuOpen;

  /// Failure with no better explanation to give
  ///
  /// In en, this message translates to:
  /// **'Something went wrong on our side.'**
  String get commonErrorUnexpected;

  /// The request never reached a server
  ///
  /// In en, this message translates to:
  /// **'The backend could not be reached.'**
  String get commonErrorOffline;

  /// The server rejected the payload
  ///
  /// In en, this message translates to:
  /// **'The request was not valid.'**
  String get commonErrorInvalidInput;

  /// The addressed resource is gone or never existed
  ///
  /// In en, this message translates to:
  /// **'That does not exist.'**
  String get commonErrorNotFound;

  /// Authenticated, but not authorised
  ///
  /// In en, this message translates to:
  /// **'You are not allowed to do that.'**
  String get commonErrorForbidden;

  /// The frame or body exceeded the limit
  ///
  /// In en, this message translates to:
  /// **'That is larger than the server accepts.'**
  String get commonErrorPayloadTooLarge;

  /// The caller was throttled
  ///
  /// In en, this message translates to:
  /// **'Too many requests. Try again in a moment.'**
  String get commonErrorRateLimited;

  /// Shown on the error view so a user report can be found in the logs
  ///
  /// In en, this message translates to:
  /// **'Trace {traceId}'**
  String commonErrorTraceLabel(String traceId);

  /// The credential is missing or rejected
  ///
  /// In en, this message translates to:
  /// **'Please sign in again.'**
  String get authErrorUnauthenticated;

  /// The access token is past its expiry
  ///
  /// In en, this message translates to:
  /// **'Your session expired.'**
  String get authErrorTokenExpired;

  /// The authorization response failed validation
  ///
  /// In en, this message translates to:
  /// **'The sign-in reply did not match the request.'**
  String get authErrorInvalidState;

  /// Heading of the sign-in screen
  ///
  /// In en, this message translates to:
  /// **'Sign in to continue'**
  String get authSignInTitle;

  /// Why the application asks for a sign-in; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'remote-claude runs {agent} on your own machine, so it asks who you are first.'**
  String authSignInDescription(String agent);

  /// Opens the provider in the system browser
  ///
  /// In en, this message translates to:
  /// **'Sign in'**
  String get authSignInAction;

  /// Shown while the token exchange is in flight
  ///
  /// In en, this message translates to:
  /// **'Finishing sign-in…'**
  String get authSignInPending;

  /// The server closed the socket with 4426
  ///
  /// In en, this message translates to:
  /// **'This build speaks an older protocol. Update the app.'**
  String get connectionErrorUnsupportedVersion;

  /// Connection state: nothing has been opened yet
  ///
  /// In en, this message translates to:
  /// **'Not connected'**
  String get connectionStatusIdle;

  /// Connection state: the socket is opening
  ///
  /// In en, this message translates to:
  /// **'Connecting…'**
  String get connectionStatusConnecting;

  /// Connection state: the handshake succeeded
  ///
  /// In en, this message translates to:
  /// **'Connected'**
  String get connectionStatusReady;

  /// Connection state: waiting out the backoff
  ///
  /// In en, this message translates to:
  /// **'Reconnecting…'**
  String get connectionStatusReconnecting;

  /// Connection state: the server closed the socket for sending too fast, and the app waits as long as it asked
  ///
  /// In en, this message translates to:
  /// **'Sent too fast — waiting as long as the server asked'**
  String get connectionStatusThrottled;

  /// Connection state: closed and not retrying
  ///
  /// In en, this message translates to:
  /// **'Disconnected'**
  String get connectionStatusClosed;

  /// Heading of the walking skeleton screen
  ///
  /// In en, this message translates to:
  /// **'Round trip'**
  String get sessionPingTitle;

  /// What the round trip proves
  ///
  /// In en, this message translates to:
  /// **'One command across every layer: the gateway, the use case, the rule, the database and back as an event.'**
  String get sessionPingDescription;

  /// Sends the diag.ping command
  ///
  /// In en, this message translates to:
  /// **'Send ping'**
  String get sessionPingAction;

  /// Shown while a ping is in flight
  ///
  /// In en, this message translates to:
  /// **'Waiting for the pong…'**
  String get sessionPingPending;

  /// Empty state of the round-trip list
  ///
  /// In en, this message translates to:
  /// **'No round trip yet. Send one to see the whole chain work.'**
  String get sessionPingEmpty;

  /// One received pong: how many times the session was pinged, and when
  ///
  /// In en, this message translates to:
  /// **'Pong {count} at {at}'**
  String sessionPingResult(int count, String at);

  /// The seq the hub assigned to the event
  ///
  /// In en, this message translates to:
  /// **'Sequence {seq}'**
  String sessionPingSequence(int seq);

  /// Identifier of the session on screen
  ///
  /// In en, this message translates to:
  /// **'Session {sessionId}'**
  String sessionPingSessionLabel(String sessionId);

  /// The server answered SESSION_NOT_FOUND
  ///
  /// In en, this message translates to:
  /// **'That session no longer exists.'**
  String get sessionErrorNotFound;

  /// The session id failed validation before any call
  ///
  /// In en, this message translates to:
  /// **'{sessionId} is not a session identifier.'**
  String sessionErrorInvalidSessionId(String sessionId);

  /// Title while the registration request is in flight
  ///
  /// In en, this message translates to:
  /// **'Registering this device'**
  String get deviceStatusRegisteringTitle;

  /// Body while the registration request is in flight
  ///
  /// In en, this message translates to:
  /// **'Telling the backend which device this is.'**
  String get deviceStatusRegisteringBody;

  /// Title of the banner shown while the device is pending
  ///
  /// In en, this message translates to:
  /// **'Waiting for approval'**
  String get deviceStatusPendingTitle;

  /// Why the approval controls are disabled on a pending device
  ///
  /// In en, this message translates to:
  /// **'You can watch sessions from here. Approving a tool needs this device approved first, and that is done from the browser on your machine.'**
  String get deviceStatusPendingBody;

  /// Second paragraph of the pending banner: the code the backend computed for this device, shown in the browser too
  ///
  /// In en, this message translates to:
  /// **'Verification code: {code}. The browser shows the same code beside this device — check that they match before approving it. The code only helps you recognise this phone; it is not a password.'**
  String deviceStatusPendingCode(String code);

  /// Title of the banner shown when the device has been revoked
  ///
  /// In en, this message translates to:
  /// **'This device was revoked'**
  String get deviceStatusRevokedTitle;

  /// What to do about a revoked device
  ///
  /// In en, this message translates to:
  /// **'It can no longer answer permission requests. Approve it again from the browser on your machine, or sign out.'**
  String get deviceStatusRevokedBody;

  /// Title shown when the registration could not be completed or the status is unknown
  ///
  /// In en, this message translates to:
  /// **'This device is not registered'**
  String get deviceStatusUnknownTitle;

  /// What still works when the registration is unknown
  ///
  /// In en, this message translates to:
  /// **'You can watch sessions. Approving a tool is off until the registration goes through.'**
  String get deviceStatusUnknownBody;

  /// DEVICE_NOT_REGISTERED from the backend
  ///
  /// In en, this message translates to:
  /// **'This device is not approved yet.'**
  String get authErrorDeviceNotRegistered;

  /// DEVICE_REVOKED from the backend
  ///
  /// In en, this message translates to:
  /// **'This device has been revoked.'**
  String get authErrorDeviceRevoked;

  /// NOT_FOUND for a device id
  ///
  /// In en, this message translates to:
  /// **'That device does not exist.'**
  String get authErrorDeviceNotFound;

  /// FORBIDDEN when a device tries to approve one
  ///
  /// In en, this message translates to:
  /// **'A device cannot approve a device. Use the browser.'**
  String get authErrorDeviceApprovalForbidden;

  /// Title when the user refused the OS notification permission
  ///
  /// In en, this message translates to:
  /// **'Notifications are off'**
  String get pushDeniedTitle;

  /// Body when the user refused the OS notification permission
  ///
  /// In en, this message translates to:
  /// **'Without notifications, you will only see an approval request while this app is open. You can turn them on in the system settings.'**
  String get pushDeniedBody;

  /// Action that takes the user to the OS notification settings
  ///
  /// In en, this message translates to:
  /// **'Open settings'**
  String get pushDeniedAction;

  /// Title when this build has no push transport configured
  ///
  /// In en, this message translates to:
  /// **'Notifications are not available'**
  String get pushUnavailableTitle;

  /// Body when this build has no push transport configured
  ///
  /// In en, this message translates to:
  /// **'This build cannot receive notifications. Approval works while the app is open, and there is nothing to change in the system settings.'**
  String get pushUnavailableBody;

  /// Title when a rotated push token could not be registered
  ///
  /// In en, this message translates to:
  /// **'Notifications may not arrive'**
  String get pushRotationFailedTitle;

  /// Body when a rotated push token could not be registered
  ///
  /// In en, this message translates to:
  /// **'This device got a new notification address and it could not be registered. Approval from away may not reach you until it is.'**
  String get pushRotationFailedBody;

  /// Title of the screen listing the allowed roots
  ///
  /// In en, this message translates to:
  /// **'Workspaces'**
  String get workspaceListTitle;

  /// Shown while the allowlist is being read
  ///
  /// In en, this message translates to:
  /// **'Loading folders'**
  String get workspaceListLoading;

  /// Title of the empty state of the workspace list
  ///
  /// In en, this message translates to:
  /// **'No folders yet'**
  String get workspaceListEmptyTitle;

  /// Body of the empty state of the workspace list
  ///
  /// In en, this message translates to:
  /// **'Nothing is on the allowlist. It is set on the machine running the backend, not from here.'**
  String get workspaceListEmptyBody;

  /// Title of the live session screen
  ///
  /// In en, this message translates to:
  /// **'Session'**
  String get sessionTitle;

  /// Title of the empty state of the session screen
  ///
  /// In en, this message translates to:
  /// **'Nothing yet'**
  String get sessionEmptyTitle;

  /// Body of the empty state of the session screen
  ///
  /// In en, this message translates to:
  /// **'Send a prompt to start.'**
  String get sessionEmptyBody;

  /// Action that sends one turn
  ///
  /// In en, this message translates to:
  /// **'Send'**
  String get sessionPromptAction;

  /// Shown when a prompt could not leave because the socket is down
  ///
  /// In en, this message translates to:
  /// **'Not sent: this device is not connected.'**
  String get sessionPromptRefused;

  /// Tool invocation still running
  ///
  /// In en, this message translates to:
  /// **'Running'**
  String get sessionToolStatusRunning;

  /// Tool invocation that finished well
  ///
  /// In en, this message translates to:
  /// **'Done'**
  String get sessionToolStatusSucceeded;

  /// Tool invocation that failed
  ///
  /// In en, this message translates to:
  /// **'Failed'**
  String get sessionToolStatusFailed;

  /// Tool invocation somebody refused
  ///
  /// In en, this message translates to:
  /// **'Refused'**
  String get sessionToolStatusDenied;

  /// The reason the CLI itself refused a tool, plan 27 F6 B-22
  ///
  /// In en, this message translates to:
  /// **'Refused: {reason}'**
  String sessionToolRowDenied(String reason);

  /// Label of a link attachment with no title
  ///
  /// In en, this message translates to:
  /// **'Link'**
  String get sessionToolRowAttachmentLink;

  /// Label of a tool with the description the model gave the call
  ///
  /// In en, this message translates to:
  /// **'{name} · {title}'**
  String sessionToolTitled(String name, String title);

  /// Row label of a call that reads a file
  ///
  /// In en, this message translates to:
  /// **'Read {path}'**
  String sessionToolFileRead(String path);

  /// Row label of a call that edits a file, with the lines added and removed
  ///
  /// In en, this message translates to:
  /// **'Edit {path} (+{added} −{removed})'**
  String sessionToolFileEdit(String path, String added, String removed);

  /// Row label of a call that makes several changes to a file
  ///
  /// In en, this message translates to:
  /// **'Edit {path} (several changes)'**
  String sessionToolFileEditMany(String path);

  /// Row label of a call that edits a cell of a notebook
  ///
  /// In en, this message translates to:
  /// **'Edit the notebook {path}'**
  String sessionToolFileEditCell(String path);

  /// Row label of a call that writes a whole file
  ///
  /// In en, this message translates to:
  /// **'Write {path} ({lines} lines)'**
  String sessionToolFileWrite(String path, String lines);

  /// Row label of a shell command, with its first line
  ///
  /// In en, this message translates to:
  /// **'Shell: {command}'**
  String sessionToolShell(String command);

  /// Row label of a call that reads the output of a running command
  ///
  /// In en, this message translates to:
  /// **'Read the output of a command'**
  String get sessionToolShellOutput;

  /// Row label of a search in the files
  ///
  /// In en, this message translates to:
  /// **'Search for “{pattern}”'**
  String sessionToolSearch(String pattern);

  /// Row label of a search in one place
  ///
  /// In en, this message translates to:
  /// **'Search for “{pattern}” in {path}'**
  String sessionToolSearchIn(String pattern, String path);

  /// Row label of a search for files by name
  ///
  /// In en, this message translates to:
  /// **'Find files {pattern}'**
  String sessionToolSearchFiles(String pattern);

  /// Row label of a call that fetches a page
  ///
  /// In en, this message translates to:
  /// **'Fetch {host}'**
  String sessionToolWebFetch(String host);

  /// Row label of a web search
  ///
  /// In en, this message translates to:
  /// **'Search the web for “{query}”'**
  String sessionToolWebSearch(String query);

  /// Row label of a call that starts a subagent
  ///
  /// In en, this message translates to:
  /// **'Subagent ({type}): {description}'**
  String sessionToolAgent(String type, String description);

  /// Row label of one question the agent asked
  ///
  /// In en, this message translates to:
  /// **'Asked: {header}'**
  String sessionToolQuestion(String header);

  /// Row label of several questions the agent asked
  ///
  /// In en, this message translates to:
  /// **'Asked {count} questions'**
  String sessionToolQuestions(String count);

  /// Row label of the call that presents a plan
  ///
  /// In en, this message translates to:
  /// **'Present the plan'**
  String get sessionToolPlan;

  /// Row label of a call that rewrites the task list
  ///
  /// In en, this message translates to:
  /// **'Updated the task list ({count} tasks)'**
  String sessionToolTasksWrite(String count);

  /// Row label of a call that adds a task
  ///
  /// In en, this message translates to:
  /// **'Added a task: {subject}'**
  String sessionToolTaskCreate(String subject);

  /// Row label of a call that changes a task
  ///
  /// In en, this message translates to:
  /// **'Changed task #{id}'**
  String sessionToolTaskUpdate(String id);

  /// Row label of a call that reads a task
  ///
  /// In en, this message translates to:
  /// **'Read task #{id}'**
  String sessionToolTaskGet(String id);

  /// Row label of a call that reads the task list
  ///
  /// In en, this message translates to:
  /// **'Read the task list'**
  String get sessionToolTaskList;

  /// Row label of the structured answer a session gives at the end of its turn
  ///
  /// In en, this message translates to:
  /// **'Gave its answer'**
  String get sessionToolAnswer;

  /// Row label of a call of an MCP tool, by its server and its tool
  ///
  /// In en, this message translates to:
  /// **'{server} · {tool}'**
  String sessionToolMcp(String server, String tool);

  /// The generic row label: the name the backend gave, or the kind
  ///
  /// In en, this message translates to:
  /// **'{name}'**
  String sessionToolOther(String name);

  /// Short name of a kind of tool call, before the description the model gave it
  ///
  /// In en, this message translates to:
  /// **'Read file'**
  String get sessionKindFileRead;

  /// Short name of a kind of tool call, before the description the model gave it
  ///
  /// In en, this message translates to:
  /// **'Edit file'**
  String get sessionKindFileEdit;

  /// Short name of a kind of tool call, before the description the model gave it
  ///
  /// In en, this message translates to:
  /// **'Write file'**
  String get sessionKindFileWrite;

  /// Short name of a kind of tool call, before the description the model gave it
  ///
  /// In en, this message translates to:
  /// **'Delete'**
  String get sessionKindFileDelete;

  /// Short name of a kind of tool call, before the description the model gave it
  ///
  /// In en, this message translates to:
  /// **'Move'**
  String get sessionKindFileMove;

  /// Short name of a kind of tool call, before the description the model gave it
  ///
  /// In en, this message translates to:
  /// **'Search'**
  String get sessionKindSearch;

  /// Short name of a kind of tool call, before the description the model gave it
  ///
  /// In en, this message translates to:
  /// **'Shell'**
  String get sessionKindShell;

  /// Short name of a kind of tool call, before the description the model gave it
  ///
  /// In en, this message translates to:
  /// **'Output'**
  String get sessionKindShellOutput;

  /// Short name of a kind of tool call, before the description the model gave it
  ///
  /// In en, this message translates to:
  /// **'Fetch'**
  String get sessionKindWebFetch;

  /// Short name of a kind of tool call, before the description the model gave it
  ///
  /// In en, this message translates to:
  /// **'Web search'**
  String get sessionKindWebSearch;

  /// Short name of a kind of tool call, before the description the model gave it
  ///
  /// In en, this message translates to:
  /// **'MCP'**
  String get sessionKindMcp;

  /// Short name of a kind of tool call, before the description the model gave it
  ///
  /// In en, this message translates to:
  /// **'Subagent'**
  String get sessionKindAgent;

  /// Short name of a kind of tool call, before the description the model gave it
  ///
  /// In en, this message translates to:
  /// **'Question'**
  String get sessionKindQuestion;

  /// Short name of a kind of tool call, before the description the model gave it
  ///
  /// In en, this message translates to:
  /// **'Plan'**
  String get sessionKindPlan;

  /// Short name of a kind of tool call, before the description the model gave it
  ///
  /// In en, this message translates to:
  /// **'Tasks'**
  String get sessionKindTasks;

  /// Short name of a kind of tool call, before the description the model gave it
  ///
  /// In en, this message translates to:
  /// **'Answer'**
  String get sessionKindAnswer;

  /// Short name of a kind of tool call, before the description the model gave it
  ///
  /// In en, this message translates to:
  /// **'Tool'**
  String get sessionKindOther;

  /// Accessible name of the line of a tool, which opens its card
  ///
  /// In en, this message translates to:
  /// **'{tool} — {status}. Show the exact input'**
  String sessionToolRowLabel(String tool, String status);

  /// Tag of what went into a shell command
  ///
  /// In en, this message translates to:
  /// **'IN'**
  String get sessionToolRowIn;

  /// Tag of what came out of a shell command
  ///
  /// In en, this message translates to:
  /// **'OUT'**
  String get sessionToolRowOut;

  /// Accessible name of the exact input of a tool
  ///
  /// In en, this message translates to:
  /// **'The exact input'**
  String get sessionToolRowInput;

  /// Accessible name of what a tool said
  ///
  /// In en, this message translates to:
  /// **'What it said'**
  String get sessionToolRowOutput;

  /// The whole output of a tool is being read
  ///
  /// In en, this message translates to:
  /// **'Loading the whole output…'**
  String get sessionToolRowOutputLoading;

  /// The whole output of a tool could not be read; its end stays
  ///
  /// In en, this message translates to:
  /// **'The whole output did not load — this is only its end.'**
  String get sessionToolRowOutputFailed;

  /// The server sent only the start and the end of a large output
  ///
  /// In en, this message translates to:
  /// **'The output had {size}: only its start and its end are here, cut where it is marked.'**
  String sessionToolRowOutputTruncated(String size);

  /// Marker where the middle of a large output was left out
  ///
  /// In en, this message translates to:
  /// **'[… the middle of the output was left out here …]'**
  String get sessionToolRowOutputCut;

  /// Heading of a tool's diff box
  ///
  /// In en, this message translates to:
  /// **'Changes to {name}'**
  String sessionDiffLabel(String name);

  /// A tool's diff is being read
  ///
  /// In en, this message translates to:
  /// **'Loading the diff…'**
  String get sessionDiffLoading;

  /// A diff route answered with no hunks at all
  ///
  /// In en, this message translates to:
  /// **'The file already holds exactly this: nothing would change.'**
  String get sessionDiffUnchanged;

  /// The server answered DIFF_NOT_APPLICABLE
  ///
  /// In en, this message translates to:
  /// **'This call changes no file, so there is no change to show.'**
  String get sessionErrorDiffNotApplicable;

  /// Reveals every line of a folded diff
  ///
  /// In en, this message translates to:
  /// **'Show all {count} lines'**
  String diffHunksShowAll(int count);

  /// Marker of an image a prompt carried, of unknown type and size
  ///
  /// In en, this message translates to:
  /// **'Attached image'**
  String get sessionImageAttached;

  /// Marker of an image a prompt carried, with its type and size
  ///
  /// In en, this message translates to:
  /// **'Attached image ({details})'**
  String sessionImageAttachedWith(String details);

  /// Opens the image a prompt carried
  ///
  /// In en, this message translates to:
  /// **'Open the image'**
  String get sessionImageOpen;

  /// Closes the screen of a prompt's image
  ///
  /// In en, this message translates to:
  /// **'Close'**
  String get sessionImageClose;

  /// What the screen of a prompt's image shows; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'The image this prompt carried, as {agent} received it.'**
  String sessionImageDescription(String agent);

  /// The image of a prompt is being read
  ///
  /// In en, this message translates to:
  /// **'Loading the image…'**
  String get sessionImageLoading;

  /// Accessible name of the image of a prompt
  ///
  /// In en, this message translates to:
  /// **'The image attached to the prompt'**
  String get sessionImageAlt;

  /// Why the session closed
  ///
  /// In en, this message translates to:
  /// **'Ended by whoever opened it.'**
  String get sessionClosedByUser;

  /// Why the session closed
  ///
  /// In en, this message translates to:
  /// **'Finished on its own.'**
  String get sessionClosedCompleted;

  /// Why the session closed
  ///
  /// In en, this message translates to:
  /// **'Ended after a failure.'**
  String get sessionClosedFailed;

  /// Why the session closed
  ///
  /// In en, this message translates to:
  /// **'Ended because the audit trail could not be written.'**
  String get sessionClosedAuditUnavailable;

  /// Why the session closed
  ///
  /// In en, this message translates to:
  /// **'Ended because the backend stopped.'**
  String get sessionClosedShutdown;

  /// Why the session closed: the installation reclaimed an idle session
  ///
  /// In en, this message translates to:
  /// **'Ended after sitting idle too long. Resume it from the history.'**
  String get sessionClosedIdleTimeout;

  /// Title of the screen a notification opens
  ///
  /// In en, this message translates to:
  /// **'Permission'**
  String get permissionPageTitle;

  /// Accessibility label of a permission card
  ///
  /// In en, this message translates to:
  /// **'Permission for {tool}'**
  String permissionCardLabel(String tool);

  /// Title of a permission request: what is asked, by the kind of the call
  ///
  /// In en, this message translates to:
  /// **'Read a file'**
  String get permissionToolFileRead;

  /// Title of a permission request: what is asked, by the kind of the call
  ///
  /// In en, this message translates to:
  /// **'Edit a file'**
  String get permissionToolFileEdit;

  /// Title of a permission request: what is asked, by the kind of the call
  ///
  /// In en, this message translates to:
  /// **'Write a file'**
  String get permissionToolFileWrite;

  /// Title of a permission request: what is asked, by the kind of the call
  ///
  /// In en, this message translates to:
  /// **'Delete a file'**
  String get permissionToolFileDelete;

  /// Title of a permission request: what is asked, by the kind of the call
  ///
  /// In en, this message translates to:
  /// **'Move a file'**
  String get permissionToolFileMove;

  /// Title of a permission request: what is asked, by the kind of the call
  ///
  /// In en, this message translates to:
  /// **'Search the files'**
  String get permissionToolSearch;

  /// Title of a permission request: what is asked, by the kind of the call
  ///
  /// In en, this message translates to:
  /// **'Run a shell command'**
  String get permissionToolShell;

  /// Title of a permission request: what is asked, by the kind of the call
  ///
  /// In en, this message translates to:
  /// **'Read a command\'s output'**
  String get permissionToolShellOutput;

  /// Title of a permission request: what is asked, by the kind of the call
  ///
  /// In en, this message translates to:
  /// **'Fetch a page'**
  String get permissionToolWebFetch;

  /// Title of a permission request: what is asked, by the kind of the call
  ///
  /// In en, this message translates to:
  /// **'Search the web'**
  String get permissionToolWebSearch;

  /// Title of a permission request: what is asked, by the kind of the call
  ///
  /// In en, this message translates to:
  /// **'Use an MCP tool'**
  String get permissionToolMcp;

  /// Title of a permission request: what is asked, by the kind of the call
  ///
  /// In en, this message translates to:
  /// **'Start a subagent'**
  String get permissionToolAgent;

  /// Title of a question the agent asks; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'Answer {agent}\'s question'**
  String permissionToolQuestion(String agent);

  /// Title of a permission request: what is asked, by the kind of the call
  ///
  /// In en, this message translates to:
  /// **'Approve the plan'**
  String get permissionToolPlan;

  /// Title of a permission request: what is asked, by the kind of the call
  ///
  /// In en, this message translates to:
  /// **'Change the task list'**
  String get permissionToolTasks;

  /// Title of a permission request: what is asked, by the kind of the call
  ///
  /// In en, this message translates to:
  /// **'Use a tool'**
  String get permissionToolOther;

  /// The title of a request a subagent's own tool is asking, naming the subagent by its type (plan 26, B-21)
  ///
  /// In en, this message translates to:
  /// **'Subagent {subagent} — {title}'**
  String permissionSubagentTitle(String subagent, String title);

  /// Risk of a read-only invocation
  ///
  /// In en, this message translates to:
  /// **'Reads something'**
  String get permissionRiskRead;

  /// Risk of an invocation that writes
  ///
  /// In en, this message translates to:
  /// **'Changes a file'**
  String get permissionRiskWrite;

  /// Risk of a destructive invocation
  ///
  /// In en, this message translates to:
  /// **'Could destroy something'**
  String get permissionRiskDestructive;

  /// Label above the exact command of a permission request
  ///
  /// In en, this message translates to:
  /// **'Exactly what will run'**
  String get permissionCommandLabel;

  /// Countdown until the deadline refuses the request
  ///
  /// In en, this message translates to:
  /// **'{seconds} s left — then it is refused'**
  String permissionRemaining(int seconds);

  /// Allow for this invocation only
  ///
  /// In en, this message translates to:
  /// **'Allow once'**
  String get permissionScopeOnce;

  /// What allowing once means
  ///
  /// In en, this message translates to:
  /// **'Only this command, only now.'**
  String get permissionScopeOnceHint;

  /// Allow every identical request until the session ends
  ///
  /// In en, this message translates to:
  /// **'Allow for this session'**
  String get permissionScopeSession;

  /// What allowing for the session means, and for how long
  ///
  /// In en, this message translates to:
  /// **'Every identical request, until this session ends.'**
  String get permissionScopeSessionHint;

  /// Refuse the request
  ///
  /// In en, this message translates to:
  /// **'Refuse'**
  String get permissionDeny;

  /// Ask the backend to extend the deadline
  ///
  /// In en, this message translates to:
  /// **'Give me more time'**
  String get permissionExtend;

  /// Why the extend action is gone
  ///
  /// In en, this message translates to:
  /// **'This request cannot be extended again.'**
  String get permissionExtendExhausted;

  /// An answer is on its way
  ///
  /// In en, this message translates to:
  /// **'Sending your answer…'**
  String get permissionSending;

  /// Second step of a destructive approval
  ///
  /// In en, this message translates to:
  /// **'This could destroy something. Allow it anyway?'**
  String get permissionConfirmTitle;

  /// Confirms a destructive approval
  ///
  /// In en, this message translates to:
  /// **'Yes, allow it'**
  String get permissionConfirmAction;

  /// Backs out of a destructive approval
  ///
  /// In en, this message translates to:
  /// **'Go back'**
  String get permissionConfirmCancel;

  /// Text of the system biometric or PIN prompt
  ///
  /// In en, this message translates to:
  /// **'Confirm it is you to allow this command on your computer'**
  String get permissionLockReason;

  /// The biometric or PIN prompt did not confirm
  ///
  /// In en, this message translates to:
  /// **'It was not confirmed that this is your phone. Nothing was sent.'**
  String get permissionLockRefused;

  /// Why approving is off on this device
  ///
  /// In en, this message translates to:
  /// **'This phone has no screen lock'**
  String get permissionNoLockTitle;

  /// Explains D-07 and what to do
  ///
  /// In en, this message translates to:
  /// **'A phone without a fingerprint, PIN, pattern or password cannot approve commands. Set a screen lock in the system settings. You can still refuse and watch.'**
  String get permissionNoLockBody;

  /// The answer could not be sent
  ///
  /// In en, this message translates to:
  /// **'Your answer did not leave: the connection is down. Try again when it is back.'**
  String get permissionNotSent;

  /// Why the answer controls are off while offline
  ///
  /// In en, this message translates to:
  /// **'No connection: answering waits for it to come back.'**
  String get permissionOffline;

  /// The socket has not re-delivered the request yet
  ///
  /// In en, this message translates to:
  /// **'Connecting to the session before you can answer…'**
  String get permissionConnecting;

  /// Why the controls are off on a device that may not decide
  ///
  /// In en, this message translates to:
  /// **'This phone cannot answer until it is approved in the browser.'**
  String get permissionDeviceBlocked;

  /// The screen is revalidating the request
  ///
  /// In en, this message translates to:
  /// **'Checking this request with the server…'**
  String get permissionCheckingTitle;

  /// The server no longer knows the request
  ///
  /// In en, this message translates to:
  /// **'This request no longer exists'**
  String get permissionGoneTitle;

  /// Why the request is gone
  ///
  /// In en, this message translates to:
  /// **'The session it belonged to has ended, or the server restarted. There is nothing left to answer.'**
  String get permissionGoneBody;

  /// Goes from the permission screen to its session
  ///
  /// In en, this message translates to:
  /// **'Open the session'**
  String get permissionOpenSession;

  /// How the request ended
  ///
  /// In en, this message translates to:
  /// **'Allowed in the browser.'**
  String get permissionOutcomeAllowedWeb;

  /// How the request ended
  ///
  /// In en, this message translates to:
  /// **'Refused in the browser.'**
  String get permissionOutcomeRefusedWeb;

  /// How the request ended
  ///
  /// In en, this message translates to:
  /// **'Allowed from a phone.'**
  String get permissionOutcomeAllowedPhone;

  /// How the request ended
  ///
  /// In en, this message translates to:
  /// **'Refused from a phone.'**
  String get permissionOutcomeRefusedPhone;

  /// How the request ended, origin unknown
  ///
  /// In en, this message translates to:
  /// **'Allowed.'**
  String get permissionOutcomeAllowed;

  /// How the request ended, origin unknown
  ///
  /// In en, this message translates to:
  /// **'Refused.'**
  String get permissionOutcomeRefused;

  /// A rule answered — for this session, this project or every project
  ///
  /// In en, this message translates to:
  /// **'Allowed by one of your rules, without asking anybody.'**
  String get permissionOutcomeAllowedByRule;

  /// A rule answered — for this session, this project or every project
  ///
  /// In en, this message translates to:
  /// **'Refused by one of your rules, without asking anybody.'**
  String get permissionOutcomeRefusedByRule;

  /// The server refused a call that changes something because the session runs in the mode readOnly
  ///
  /// In en, this message translates to:
  /// **'Refused: the session is read-only'**
  String get permissionRefusedReadOnly;

  /// The list a workflow opened the session with approved the call (sessionPolicy)
  ///
  /// In en, this message translates to:
  /// **'Allowed automatically — approved in advance by the workflow.'**
  String get permissionOutcomeAllowedBySessionPolicy;

  /// The session a workflow opened runs on rules alone (rulesOnly) and no rule allowed the call
  ///
  /// In en, this message translates to:
  /// **'Refused: the session runs on your rules alone, with nobody to ask'**
  String get permissionRefusedRulesOnly;

  /// Allow everything (allowAll) answered — the session runs without asking
  ///
  /// In en, this message translates to:
  /// **'Allowed by Allow everything, without asking anybody.'**
  String get permissionOutcomeAllowedByAllowAll;

  /// The reach of a rule left by this answer — label
  ///
  /// In en, this message translates to:
  /// **'How far'**
  String get permissionReachLabel;

  /// The reach of a rule left by this answer — exact
  ///
  /// In en, this message translates to:
  /// **'Exactly this'**
  String get permissionReachExact;

  /// The reach of a rule left by this answer — prefix
  ///
  /// In en, this message translates to:
  /// **'Commands that start the same way'**
  String get permissionReachPrefix;

  /// The reach of a rule left by this answer — tool
  ///
  /// In en, this message translates to:
  /// **'Any use of this tool'**
  String get permissionReachTool;

  /// The deadline refused the request
  ///
  /// In en, this message translates to:
  /// **'Refused automatically: nobody answered in time.'**
  String get permissionOutcomeExpired;

  /// Switch that turns the approval lock on or off
  ///
  /// In en, this message translates to:
  /// **'Ask for fingerprint or PIN before approving'**
  String get approvalLockTitle;

  /// Explains the approval lock switch
  ///
  /// In en, this message translates to:
  /// **'On by default. Refusing never asks.'**
  String get approvalLockBody;

  /// Translation of permission.error.requestNotFound
  ///
  /// In en, this message translates to:
  /// **'That request is no longer open.'**
  String get permissionErrorRequestNotFound;

  /// Translation of permission.error.requestExpired
  ///
  /// In en, this message translates to:
  /// **'That request ran out of time.'**
  String get permissionErrorRequestExpired;

  /// Translation of permission.error.notOwned
  ///
  /// In en, this message translates to:
  /// **'That request is not yours to answer.'**
  String get permissionErrorNotOwned;

  /// A yes that leaves a rule for this project
  ///
  /// In en, this message translates to:
  /// **'Don\'t ask again in this project'**
  String get permissionScopeProject;

  /// What the project scope reaches, and for how long
  ///
  /// In en, this message translates to:
  /// **'Matching requests in this project run without asking, for {duration}.'**
  String permissionScopeProjectHint(String duration);

  /// A yes that leaves a rule for every project
  ///
  /// In en, this message translates to:
  /// **'Don\'t ask again anywhere'**
  String get permissionScopeAlways;

  /// What the always scope reaches, and for how long
  ///
  /// In en, this message translates to:
  /// **'Matching requests in any of your projects run without asking, for {duration}.'**
  String permissionScopeAlwaysHint(String duration);

  /// A rule lifetime in days
  ///
  /// In en, this message translates to:
  /// **'{days} days'**
  String permissionRuleDays(int days);

  /// A rule lifetime shorter than a day, in hours
  ///
  /// In en, this message translates to:
  /// **'{hours} hours'**
  String permissionRuleHours(int hours);

  /// Second step of a yes that persists a rule
  ///
  /// In en, this message translates to:
  /// **'Stop asking about this?'**
  String get permissionPersistTitle;

  /// The reach of a project rule, in full; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} will run what matches the rule below in this project without asking you, for {duration}.'**
  String permissionPersistProject(String agent, String duration);

  /// The reach of an always rule, in full; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} will run what matches the rule below in any of your projects without asking you, for {duration}.'**
  String permissionPersistAlways(String agent, String duration);

  /// That a persisted rule is revocable, and when revoking takes effect
  ///
  /// In en, this message translates to:
  /// **'You can take it back at any time from your rules. Revoking takes effect on the next request, in every open session.'**
  String get permissionPersistRevocable;

  /// Opens the rules screen from the second step
  ///
  /// In en, this message translates to:
  /// **'See your rules'**
  String get permissionPersistOpenRules;

  /// Confirms a yes that persists a rule
  ///
  /// In en, this message translates to:
  /// **'Allow and stop asking'**
  String get permissionPersistConfirm;

  /// Translation of permission.error.ruleNotFound
  ///
  /// In en, this message translates to:
  /// **'That rule does not exist.'**
  String get permissionErrorRuleNotFound;

  /// Accessibility label of the card of a question the agent asks; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent}\'s question'**
  String permissionQuestionLabel(String agent);

  /// Which step of the questions is on screen
  ///
  /// In en, this message translates to:
  /// **'Question {n} of {total}'**
  String permissionQuestionProgress(int n, int total);

  /// The mark of a question that has an answer
  ///
  /// In en, this message translates to:
  /// **'answered'**
  String get permissionQuestionAnswered;

  /// The free answer, always the last option
  ///
  /// In en, this message translates to:
  /// **'Other'**
  String get permissionQuestionOther;

  /// The field of the free answer
  ///
  /// In en, this message translates to:
  /// **'Type your answer…'**
  String get permissionQuestionOtherPlaceholder;

  /// The mark of the option the agent recommends
  ///
  /// In en, this message translates to:
  /// **'Recommended'**
  String get permissionQuestionRecommended;

  /// Title of the sheet with the preview of an option
  ///
  /// In en, this message translates to:
  /// **'Preview'**
  String get permissionQuestionPreview;

  /// Opens the preview of an option
  ///
  /// In en, this message translates to:
  /// **'See preview'**
  String get permissionQuestionSeePreview;

  /// Goes to the previous question
  ///
  /// In en, this message translates to:
  /// **'Back'**
  String get permissionQuestionBack;

  /// Goes to the next question
  ///
  /// In en, this message translates to:
  /// **'Next'**
  String get permissionQuestionNext;

  /// Sends the answers to the agent
  ///
  /// In en, this message translates to:
  /// **'Send answers'**
  String get permissionQuestionSubmit;

  /// Refuses to answer the question
  ///
  /// In en, this message translates to:
  /// **'Don\'t answer'**
  String get permissionQuestionDecline;

  /// The optional reason for not answering; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'Why not? {agent} reads this (optional)'**
  String permissionQuestionDeclineReason(String agent);

  /// Confirms not answering
  ///
  /// In en, this message translates to:
  /// **'Send without answering'**
  String get permissionQuestionDeclineConfirm;

  /// Leaves the refusal and goes back to the questions
  ///
  /// In en, this message translates to:
  /// **'Back to the questions'**
  String get permissionQuestionDeclineBack;

  /// A question nobody answered in time
  ///
  /// In en, this message translates to:
  /// **'This question ran out of time. Nothing was sent.'**
  String get permissionQuestionExpired;

  /// A question whose input could not be read; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent}\'s question could not be read, so it cannot be answered here. Declining tells {agent} so.'**
  String permissionQuestionMalformed(String agent);

  /// The working indicator: a question of the agent waits
  ///
  /// In en, this message translates to:
  /// **'Waiting for your answer to a question'**
  String get permissionQuestionWaiting;

  /// The pill over the box with a question of the agent out of view; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} asked you something ({count})'**
  String permissionQuestionPill(String agent, String count);

  /// A question not answered yet
  ///
  /// In en, this message translates to:
  /// **'Waiting for an answer'**
  String get permissionQuestionPending;

  /// A question somebody chose not to answer
  ///
  /// In en, this message translates to:
  /// **'Not answered: {reason}'**
  String permissionQuestionDeclined(String reason);

  /// A question answered in another client
  ///
  /// In en, this message translates to:
  /// **'Answered elsewhere'**
  String get permissionQuestionAnsweredElsewhere;

  /// The answers were refused by the server
  ///
  /// In en, this message translates to:
  /// **'Those answers do not fit the question. Check each one and send again.'**
  String get permissionErrorAnswersInvalid;

  /// A free answer, as it was given
  ///
  /// In en, this message translates to:
  /// **'Other: {text}'**
  String permissionQuestionOtherAnswer(String text);

  /// Title of the rules screen
  ///
  /// In en, this message translates to:
  /// **'Your rules'**
  String get rulesTitle;

  /// Opens the rules screen
  ///
  /// In en, this message translates to:
  /// **'Rules you granted'**
  String get rulesOpen;

  /// Reloads the rules
  ///
  /// In en, this message translates to:
  /// **'Read the list again'**
  String get rulesReload;

  /// What the rules screen is; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'What {agent} may do on this machine without asking you first. Revoking takes effect on the next request, in every open session.'**
  String rulesDescription(String agent);

  /// While the rules load
  ///
  /// In en, this message translates to:
  /// **'Loading your rules…'**
  String get rulesLoading;

  /// No rule granted
  ///
  /// In en, this message translates to:
  /// **'No rules yet'**
  String get rulesEmptyTitle;

  /// What a rule is, when there is none; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'A rule is created when you answer a request with “don\'t ask again”. Until then, {agent} asks you every time.'**
  String rulesEmptyBody(String agent);

  /// Reach of a project rule
  ///
  /// In en, this message translates to:
  /// **'In one project'**
  String get rulesScopeProject;

  /// Reach of an always rule
  ///
  /// In en, this message translates to:
  /// **'In every project'**
  String get rulesScopeAlways;

  /// A rule that allows
  ///
  /// In en, this message translates to:
  /// **'runs without asking'**
  String get rulesDecisionAllow;

  /// A rule that refuses
  ///
  /// In en, this message translates to:
  /// **'refused without asking'**
  String get rulesDecisionDeny;

  /// A rule that still answers
  ///
  /// In en, this message translates to:
  /// **'Active'**
  String get rulesStatusActive;

  /// A rule past its expiry
  ///
  /// In en, this message translates to:
  /// **'Expired'**
  String get rulesStatusExpired;

  /// A rule state this build does not know
  ///
  /// In en, this message translates to:
  /// **'Unknown state'**
  String get rulesStatusUnknown;

  /// A rule written for an agent in a form this version cannot translate: it answers nothing
  ///
  /// In en, this message translates to:
  /// **'Disabled'**
  String get rulesStatusDisabled;

  /// Why a disabled rule answers nothing; {agent} is the display name of the engine it was written for
  ///
  /// In en, this message translates to:
  /// **'Written for {agent} in a form this version cannot translate: it no longer applies. Create it again if you still want it.'**
  String rulesDisabledExplanation(String agent);

  /// Accessible name of a rule row
  ///
  /// In en, this message translates to:
  /// **'Rule {pattern}'**
  String rulesRowLabel(String pattern);

  /// The short name of the kind of call a rule answers, and what it does
  ///
  /// In en, this message translates to:
  /// **'{tool} · {decision}'**
  String rulesToolDecision(String tool, String decision);

  /// The project a project rule is confined to
  ///
  /// In en, this message translates to:
  /// **'Project: {path}'**
  String rulesProject(String path);

  /// Who granted a rule, and when
  ///
  /// In en, this message translates to:
  /// **'Granted by {who} on {at}'**
  String rulesGranted(String who, String at);

  /// Until when a rule answers
  ///
  /// In en, this message translates to:
  /// **'Valid until {at}'**
  String rulesValidUntil(String at);

  /// When a rule stopped answering; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'Expired on {at}. {agent} asks you again.'**
  String rulesExpiredOn(String agent, String at);

  /// Warning for a rule close to expiring; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'Expires soon: after {at}, {agent} will ask you again.'**
  String rulesExpiringSoon(String agent, String at);

  /// Revokes a rule
  ///
  /// In en, this message translates to:
  /// **'Revoke'**
  String get rulesRevoke;

  /// While a revocation is in flight
  ///
  /// In en, this message translates to:
  /// **'Revoking…'**
  String get rulesRevoking;

  /// The server answered WORKSPACE_NOT_ALLOWED
  ///
  /// In en, this message translates to:
  /// **'This installation does not allow {path}.'**
  String workspaceErrorNotAllowed(String path);

  /// The workspace belongs to somebody else
  ///
  /// In en, this message translates to:
  /// **'That folder is not yours to open.'**
  String get workspaceErrorForbidden;

  /// The server answered SESSION_LIMIT_REACHED
  ///
  /// In en, this message translates to:
  /// **'This machine is already running {limit} sessions, which is as many as it allows. End one and try again.'**
  String sessionErrorLimitReached(String limit);

  /// The server answered USAGE_BUDGET_EXCEEDED to a prompt (plan 16, B-26): a blocking budget reached 100 %; {spent} and {limit} are decimals of the budget's unit
  ///
  /// In en, this message translates to:
  /// **'A usage budget is used up: {spent} of {limit} spent in this period. New prompts are refused until it turns.'**
  String usageErrorBudgetExceeded(String spent, String limit);

  /// The server answered AGENT_UNAVAILABLE for a session; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} stopped responding on this machine.'**
  String sessionErrorAgentUnavailable(String agent);

  /// The history answered NOT_FOUND
  ///
  /// In en, this message translates to:
  /// **'That conversation does not exist, or it is not yours to read.'**
  String get transcriptErrorNotFound;

  /// The conversation id failed validation
  ///
  /// In en, this message translates to:
  /// **'{sessionId} is not a conversation identifier.'**
  String transcriptErrorInvalidSessionId(String sessionId);

  /// The history answered AGENT_UNAVAILABLE; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} could not read its history on this machine.'**
  String transcriptErrorAgentUnavailable(String agent);

  /// The history answered AGENT_TIMEOUT; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} took too long to read its history. Try again.'**
  String transcriptErrorAgentTimeout(String agent);

  /// The page cursor no longer points into the conversation
  ///
  /// In en, this message translates to:
  /// **'This conversation changed while you were reading it. Reload it from the latest messages.'**
  String get transcriptErrorCursorStale;

  /// The server answered TRANSCRIPT_FOLLOW_LIMIT to following a conversation
  ///
  /// In en, this message translates to:
  /// **'Too many conversations are being followed right now ({limit} at most). This one stays readable, but it will not update by itself.'**
  String transcriptErrorFollowLimit(String limit);

  /// The server answered TRANSCRIPT_FOLLOW_LIVE_HERE: a live session of the caller holds the conversation
  ///
  /// In en, this message translates to:
  /// **'This conversation is open in a live session here. Open that session to see it as it goes.'**
  String get transcriptErrorFollowLiveHere;

  /// The image of a prompt of the history is of a type the route does not serve (415)
  ///
  /// In en, this message translates to:
  /// **'This image cannot be shown here: {mediaType} is not a type the server serves.'**
  String transcriptErrorImageTypeUnsupported(String mediaType);

  /// The image of a prompt of the history is above the ceiling of the route (413)
  ///
  /// In en, this message translates to:
  /// **'This image is too large to show here.'**
  String get transcriptErrorImageTooLarge;

  /// Title of the screen listing the conversations of one folder
  ///
  /// In en, this message translates to:
  /// **'History'**
  String get historyListTitle;

  /// Shown while the conversations of a folder are being read
  ///
  /// In en, this message translates to:
  /// **'Loading conversations'**
  String get historyListLoading;

  /// Title of the empty state of the conversation list
  ///
  /// In en, this message translates to:
  /// **'No conversations in this folder'**
  String get historyListEmptyTitle;

  /// Body of the empty state of the conversation list: what to do about it
  ///
  /// In en, this message translates to:
  /// **'Nothing has been said here yet — from this app, the editor or the terminal. Open a session on this folder from the folder list to start one.'**
  String get historyListEmptyBody;

  /// Origin of a conversation opened from this product
  ///
  /// In en, this message translates to:
  /// **'Opened from this app'**
  String get historyOriginOurs;

  /// Origin of a conversation begun in the editor or the terminal — never name the editor: nothing says which
  ///
  /// In en, this message translates to:
  /// **'Began outside this app'**
  String get historyOriginExternal;

  /// When anything was last said in a conversation
  ///
  /// In en, this message translates to:
  /// **'Last active {at}'**
  String historyLastActive(String at);

  /// The git branch the conversation ran on
  ///
  /// In en, this message translates to:
  /// **'Branch {branch}'**
  String historyBranch(String branch);

  /// Shown for a conversation the store gives no summary
  ///
  /// In en, this message translates to:
  /// **'Untitled conversation'**
  String get historyUntitled;

  /// Reads the next page of conversations
  ///
  /// In en, this message translates to:
  /// **'Load more'**
  String get historyLoadMore;

  /// While the next or the earlier page is being read
  ///
  /// In en, this message translates to:
  /// **'Loading…'**
  String get historyLoadingMore;

  /// Title of the read-only screen of one conversation
  ///
  /// In en, this message translates to:
  /// **'Conversation'**
  String get historyConversationTitle;

  /// Shown while the latest messages of a conversation are being read
  ///
  /// In en, this message translates to:
  /// **'Loading the conversation'**
  String get historyConversationLoading;

  /// Title of the empty state of a conversation
  ///
  /// In en, this message translates to:
  /// **'Nothing said in this conversation'**
  String get historyConversationEmptyTitle;

  /// Body of the empty state of a conversation: what to do about it
  ///
  /// In en, this message translates to:
  /// **'It has no messages to show. Resume it to say something.'**
  String get historyConversationEmptyBody;

  /// Reads the page before the oldest message on screen
  ///
  /// In en, this message translates to:
  /// **'Load earlier messages'**
  String get historyLoadEarlier;

  /// Continues the conversation in a live session
  ///
  /// In en, this message translates to:
  /// **'Continue this conversation'**
  String get historyResumeAction;

  /// While the resume waits for the session that continues it
  ///
  /// In en, this message translates to:
  /// **'Resuming…'**
  String get historyResumePending;

  /// Why the resume button is disabled
  ///
  /// In en, this message translates to:
  /// **'Resuming needs the connection to the backend, and this device is not connected.'**
  String get historyResumeOffline;

  /// Shown when the resume could not leave because the socket is down
  ///
  /// In en, this message translates to:
  /// **'The conversation was not resumed: this device is not connected.'**
  String get historyResumeNotSent;

  /// Said before resuming a conversation begun elsewhere (D-04)
  ///
  /// In en, this message translates to:
  /// **'This conversation began outside this app. Resuming it here continues it under a new id: the editor or terminal it came from will not see the answers given here.'**
  String get historyExternalNote;

  /// Collapsed line that opens historyExternalNote in a sheet
  ///
  /// In en, this message translates to:
  /// **'Started outside this app'**
  String get historyExternalNoteTitle;

  /// Said while the conversation's activity is activeElsewhere (plan 22, B-26); the same text as the web's history.screen.activeElsewhereNote
  ///
  /// In en, this message translates to:
  /// **'Something else wrote this conversation a moment ago — the editor or a terminal may have it open. Continuing it here makes a copy, and the two will diverge.'**
  String get historyActiveElsewhereNote;

  /// Collapsed line that opens historyActiveElsewhereNote in a sheet
  ///
  /// In en, this message translates to:
  /// **'Written elsewhere a moment ago'**
  String get historyActiveElsewhereNoteTitle;

  /// The followed conversation seems to have a turn running in another client — an inference (plan 22, D-12)
  ///
  /// In en, this message translates to:
  /// **'Working in another client…'**
  String get historyFollowWorking;

  /// The help of "Working in another client…": why it is an inference; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'This is an inference, not something {agent} reported: the conversation\'s last entry leaves the turn open — a tool without its result, a thought, or a prompt without an answer — and something wrote it a moment ago. The history does not record the state of a turn, and nothing here says which client it is.'**
  String historyFollowWorkingHelp(String agent);

  /// The pill over a followed conversation scrolled up, with one entry arrived below; the same as the web's history.follow.newerOne
  ///
  /// In en, this message translates to:
  /// **'1 new'**
  String get historyFollowNewerOne;

  /// The pill over a followed conversation scrolled up: how many entries arrived below; the same as the web's history.follow.newer
  ///
  /// In en, this message translates to:
  /// **'{count} new'**
  String historyFollowNewer(int count);

  /// What the pill does, for a screen reader and a long press
  ///
  /// In en, this message translates to:
  /// **'Go to the end — {newer}'**
  String historyFollowNewerLabel(String newer);

  /// Asks before continuing a conversation that is active elsewhere; the same as the web's sessions.fork.title
  ///
  /// In en, this message translates to:
  /// **'Continue a conversation that is being written now?'**
  String get sessionForkTitle;

  /// What continuing an active conversation does
  ///
  /// In en, this message translates to:
  /// **'Something else — the editor or a terminal — wrote this conversation a moment ago. Continuing it here makes a copy under a new id; the other one keeps going on its own, and the two will diverge.'**
  String get sessionForkDescription;

  /// Does not continue the active conversation
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get sessionForkCancel;

  /// Continues the active conversation as a copy
  ///
  /// In en, this message translates to:
  /// **'Continue as a copy'**
  String get sessionForkConfirm;

  /// While the history of a resumed or reloaded session is being read
  ///
  /// In en, this message translates to:
  /// **'Loading what was said before'**
  String get sessionHistoryLoading;

  /// The server answered INVALID_INPUT for a slash command the installation does not have; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{command} is not a command {agent} offers on this machine.'**
  String sessionErrorUnknownCommand(String agent, String command);

  /// The server answered AGENT_TIMEOUT for a session; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} took too long to answer. Try again.'**
  String sessionErrorAgentTimeout(String agent);

  /// The server answered ENGINE_CAPABILITY_UNAVAILABLE: the engine of the session does not have what was asked; {agent} is its display name
  ///
  /// In en, this message translates to:
  /// **'{agent} cannot do this.'**
  String engineErrorCapabilityUnavailable(String agent);

  /// What {agent} becomes while no engine name is known: signed out, or before the list of engines arrived
  ///
  /// In en, this message translates to:
  /// **'The agent'**
  String get engineNameFallback;

  /// A resume got no answer before the client's deadline
  ///
  /// In en, this message translates to:
  /// **'The backend did not answer the resume. Check the connection and try again.'**
  String get sessionErrorResumeTimeout;

  /// The server answered SESSION_LOCKED to an undo
  ///
  /// In en, this message translates to:
  /// **'The session is busy: a turn is running or another undo is in progress. Try again once it is idle.'**
  String get sessionErrorLocked;

  /// The server answered INVALID_INPUT: the undo point is not one of this session's
  ///
  /// In en, this message translates to:
  /// **'That undo point does not belong to this session.'**
  String get sessionErrorRewindTargetUnknown;

  /// The session reported an undo that could not restore every file
  ///
  /// In en, this message translates to:
  /// **'Some files could not be put back ({failed}). Each of them was left exactly as it was.'**
  String sessionErrorRewindIncomplete(String failed);

  /// Title of the slash command menu
  ///
  /// In en, this message translates to:
  /// **'Commands'**
  String get sessionCommandsTitle;

  /// What the command menu is — discovery, not a boundary (D-05); {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'What {agent} offers on this machine. The prompt box accepts any command, listed here or not.'**
  String sessionCommandsDescription(String agent);

  /// Label of the search box of the command menu
  ///
  /// In en, this message translates to:
  /// **'Search commands'**
  String get sessionCommandsSearch;

  /// Heading of the group of suggested commands
  ///
  /// In en, this message translates to:
  /// **'Suggested'**
  String get sessionCommandsSuggested;

  /// Heading of every other command
  ///
  /// In en, this message translates to:
  /// **'All commands'**
  String get sessionCommandsAll;

  /// While the commands of the installation are being read
  ///
  /// In en, this message translates to:
  /// **'Loading commands'**
  String get sessionCommandsLoading;

  /// Title of the empty state of the command menu
  ///
  /// In en, this message translates to:
  /// **'No commands on this machine'**
  String get sessionCommandsEmptyTitle;

  /// Body of the empty state of the command menu: what to do about it; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} here offers no commands. You can still type anything in the prompt box.'**
  String sessionCommandsEmptyBody(String agent);

  /// Shown when the search of the command menu finds nothing
  ///
  /// In en, this message translates to:
  /// **'No command matches “{query}”.'**
  String sessionCommandsNoMatch(String query);

  /// Title of the undo sheet
  ///
  /// In en, this message translates to:
  /// **'Undo file changes'**
  String get sessionUndoTitle;

  /// What undoing does, above the list of undo points
  ///
  /// In en, this message translates to:
  /// **'Put the files this session wrote back to how they were before one of its turns. A file changed outside the session stays as it is.'**
  String get sessionUndoDescription;

  /// While the undo points of the session are being read
  ///
  /// In en, this message translates to:
  /// **'Loading undo points'**
  String get sessionUndoLoading;

  /// Title of the empty state of the undo sheet
  ///
  /// In en, this message translates to:
  /// **'Nothing to undo yet'**
  String get sessionUndoEmptyTitle;

  /// Body of the empty state of the undo sheet
  ///
  /// In en, this message translates to:
  /// **'Every turn that writes files becomes a point this session can go back to.'**
  String get sessionUndoEmptyBody;

  /// Shown for an undo point whose turn had no prompt
  ///
  /// In en, this message translates to:
  /// **'Untitled turn'**
  String get sessionUndoUntitled;

  /// When the turn of an undo point began
  ///
  /// In en, this message translates to:
  /// **'{date} at {time}'**
  String sessionUndoPointAt(String date, String time);

  /// How many files an undo point reaches
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =0{No files} =1{1 file} other{{count} files}}'**
  String sessionUndoFileCount(int count);

  /// Heading of the confirmation: the point the files go back to
  ///
  /// In en, this message translates to:
  /// **'Go back to before “{label}”'**
  String sessionUndoConfirmTitle(String label);

  /// Heading of the files an undo would put back
  ///
  /// In en, this message translates to:
  /// **'Goes back'**
  String get sessionUndoGoesBack;

  /// Heading of the files an undo would leave alone
  ///
  /// In en, this message translates to:
  /// **'Stays as it is'**
  String get sessionUndoStays;

  /// Heading of the files already the way they were before the turn
  ///
  /// In en, this message translates to:
  /// **'Already as it was'**
  String get sessionUndoAlready;

  /// What undoing does to a file the turn changed
  ///
  /// In en, this message translates to:
  /// **'Its content before the turn is put back'**
  String get sessionUndoRestore;

  /// What undoing does to a file the turn created
  ///
  /// In en, this message translates to:
  /// **'Deleted: this turn created it'**
  String get sessionUndoDelete;

  /// Why a file stays: somebody edited it after the session
  ///
  /// In en, this message translates to:
  /// **'Changed outside the session after it wrote it'**
  String get sessionUndoReasonModifiedOutside;

  /// Why a file stays: no snapshot of it could be taken
  ///
  /// In en, this message translates to:
  /// **'Too large or unreadable to have been saved'**
  String get sessionUndoReasonNotRestorable;

  /// Why a file stays: it became a link or its directory moved
  ///
  /// In en, this message translates to:
  /// **'No longer a regular file, or its folder no longer resolves'**
  String get sessionUndoReasonUnsafePath;

  /// Why a file stays: the undo will not guess
  ///
  /// In en, this message translates to:
  /// **'Nothing records how the session left it'**
  String get sessionUndoReasonNoBaseline;

  /// Why a file stays, when the reason is newer than this app
  ///
  /// In en, this message translates to:
  /// **'Kept for a reason this app does not know'**
  String get sessionUndoReasonOther;

  /// Why the undo button is disabled for this point
  ///
  /// In en, this message translates to:
  /// **'Nothing would change: no file of this point can go back.'**
  String get sessionUndoNothingToRevert;

  /// Confirms the undo, once the files are listed
  ///
  /// In en, this message translates to:
  /// **'Undo'**
  String get sessionUndoConfirm;

  /// While the undo waits for its result
  ///
  /// In en, this message translates to:
  /// **'Undoing…'**
  String get sessionUndoPending;

  /// Leaves the confirmation or the result for the list
  ///
  /// In en, this message translates to:
  /// **'Back to the undo points'**
  String get sessionUndoBack;

  /// Why the undo button is disabled while a turn runs
  ///
  /// In en, this message translates to:
  /// **'Undo is available only while the session is idle. Wait for the turn to finish.'**
  String get sessionUndoBusy;

  /// What the undo sheet says for a closed session
  ///
  /// In en, this message translates to:
  /// **'This session is closed, so its files can no longer be undone from here.'**
  String get sessionUndoClosed;

  /// Why the undo button is disabled while offline
  ///
  /// In en, this message translates to:
  /// **'Undoing needs the connection to the backend, and this device is not connected.'**
  String get sessionUndoOffline;

  /// Shown when the undo could not leave because the socket is down
  ///
  /// In en, this message translates to:
  /// **'Nothing was undone: this device is not connected.'**
  String get sessionUndoNotSent;

  /// Heading of the result of an undo
  ///
  /// In en, this message translates to:
  /// **'The undo is done'**
  String get sessionUndoDoneTitle;

  /// Heading of the files the undo put back
  ///
  /// In en, this message translates to:
  /// **'Put back'**
  String get sessionUndoReverted;

  /// A file the undo put back
  ///
  /// In en, this message translates to:
  /// **'Restored to how it was before the turn'**
  String get sessionUndoRestored;

  /// A file the undo removed
  ///
  /// In en, this message translates to:
  /// **'Deleted: the turn had created it'**
  String get sessionUndoDeleted;

  /// Heading of the files the undo could not restore
  ///
  /// In en, this message translates to:
  /// **'Could not be put back'**
  String get sessionUndoFailed;

  /// Title of the diagnostics screen
  ///
  /// In en, this message translates to:
  /// **'Diagnostics'**
  String get diagnosticsTitle;

  /// Label of the connection state
  ///
  /// In en, this message translates to:
  /// **'Connection'**
  String get diagnosticsConnectionLabel;

  /// Label of the credential state
  ///
  /// In en, this message translates to:
  /// **'Sign-in'**
  String get diagnosticsCredentialLabel;

  /// This installation holds a credential
  ///
  /// In en, this message translates to:
  /// **'Signed in'**
  String get diagnosticsCredentialPresent;

  /// This installation holds no credential
  ///
  /// In en, this message translates to:
  /// **'Not signed in'**
  String get diagnosticsCredentialAbsent;

  /// Label of the app version
  ///
  /// In en, this message translates to:
  /// **'Version'**
  String get diagnosticsVersionLabel;

  /// Switch that turns debug logging on
  ///
  /// In en, this message translates to:
  /// **'Detailed logging'**
  String get diagnosticsDebugLabel;

  /// What the debug switch does
  ///
  /// In en, this message translates to:
  /// **'Records every exchange with the server while this screen is open. It switches itself off when you leave.'**
  String get diagnosticsDebugDescription;

  /// The debug switch does nothing in a debug build
  ///
  /// In en, this message translates to:
  /// **'Always on in a development build.'**
  String get diagnosticsDebugAlwaysOn;

  /// Strip above the box of a closed session: sending resumes it; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'Sending a prompt resumes it, in a new process of {agent} on this machine.'**
  String sessionEndedResumes(String agent);

  /// Send button of a closed session
  ///
  /// In en, this message translates to:
  /// **'Resume and send'**
  String get sessionEndedResumeAndSend;

  /// The resume of a closed session is on its way
  ///
  /// In en, this message translates to:
  /// **'Resuming the conversation…'**
  String get sessionEndedResuming;

  /// Hint of a one-line strip: a tap opens the whole explanation
  ///
  /// In en, this message translates to:
  /// **'Show all of it'**
  String get commonActionShowAll;

  /// One-line summary that closes a turn in the conversation
  ///
  /// In en, this message translates to:
  /// **'Turn ended: {costUsd} USD · {seconds} s'**
  String sessionTurnLine(String costUsd, String seconds);

  /// One-line summary that closes a turn of an engine that reports no cost
  ///
  /// In en, this message translates to:
  /// **'Turn ended: {seconds} s'**
  String sessionTurnLineNoCost(String seconds);

  /// Opens the audit trail of this call's kind, in this session
  ///
  /// In en, this message translates to:
  /// **'See it in the audit trail'**
  String get sessionToolRowTrail;

  /// A subagent's own history is being read
  ///
  /// In en, this message translates to:
  /// **'Loading what the subagent said…'**
  String get sessionSubagentLoading;

  /// A subagent's history page answered with no events at all
  ///
  /// In en, this message translates to:
  /// **'The history keeps nothing the subagent said.'**
  String get sessionSubagentNothing;

  /// Accessible label of the region a subagent's own entries are drawn in
  ///
  /// In en, this message translates to:
  /// **'What the subagent said'**
  String get sessionSubagentLabel;

  /// Input tokens of a turn
  ///
  /// In en, this message translates to:
  /// **'{count} in'**
  String sessionTurnTokensIn(String count);

  /// Output tokens of a turn
  ///
  /// In en, this message translates to:
  /// **'{count} out'**
  String sessionTurnTokensOut(String count);

  /// Cache-read plus cache-write tokens of a turn, summed
  ///
  /// In en, this message translates to:
  /// **'{count} cache'**
  String sessionTurnTokensCache(String count);

  /// A turn whose engine reported no usage count at all
  ///
  /// In en, this message translates to:
  /// **'no token count'**
  String get sessionTurnNoTokens;

  /// A turn.completed whose outcome is limitReached (plan 27, B-10)
  ///
  /// In en, this message translates to:
  /// **'The turn did not finish: turn limit reached'**
  String get sessionTurnOutcomeLimitReached;

  /// A turn.completed whose outcome is budgetExceeded (plan 27, B-10)
  ///
  /// In en, this message translates to:
  /// **'The turn did not finish: the session\'s budget ran out'**
  String get sessionTurnOutcomeBudgetExceeded;

  /// A turn.completed whose outcome is failed, or one this build does not recognise (plan 27, B-10)
  ///
  /// In en, this message translates to:
  /// **'The turn failed, with no answer'**
  String get sessionTurnOutcomeFailed;

  /// A turn.completed whose outcome is cancelled (plan 27, B-10)
  ///
  /// In en, this message translates to:
  /// **'The turn was cancelled'**
  String get sessionTurnOutcomeCancelled;

  /// Line where the conversation was compacted on request
  ///
  /// In en, this message translates to:
  /// **'Compacted on request: what came before is a summary now'**
  String get sessionCompactedManual;

  /// Line where the conversation was compacted automatically
  ///
  /// In en, this message translates to:
  /// **'Compacted on its own, the context was full: what came before is a summary now'**
  String get sessionCompactedAuto;

  /// Line where the conversation was compacted on request, with the size
  ///
  /// In en, this message translates to:
  /// **'Compacted on request: {tokens} tokens before are a summary now'**
  String sessionCompactedManualTokens(String tokens);

  /// Line where the conversation was compacted automatically, with the size
  ///
  /// In en, this message translates to:
  /// **'Compacted on its own, the context was full: {tokens} tokens before are a summary now'**
  String sessionCompactedAutoTokens(String tokens);

  /// Opens the compaction's own summary (plan 27, F6 · B-21)
  ///
  /// In en, this message translates to:
  /// **'See summary'**
  String get sessionCompactedSummary;

  /// A skill's body the agent injected (injected.kind: instructions)
  ///
  /// In en, this message translates to:
  /// **'{name} loaded'**
  String sessionInjectedInstructions(String name);

  /// injected.kind: other — content this build has no specific line for
  ///
  /// In en, this message translates to:
  /// **'The agent added content here'**
  String get sessionInjectedOther;

  /// A session.notice of kind model.switched (plan 27, B-09)
  ///
  /// In en, this message translates to:
  /// **'Answered by {to} instead of {from}'**
  String sessionNoticeModelSwitched(String to, String from);

  /// A session.notice of kind request.retrying
  ///
  /// In en, this message translates to:
  /// **'Trying again — attempt {attempt} of {maxAttempts}'**
  String sessionNoticeRequestRetrying(String attempt, String maxAttempts);

  /// A usage.limited notice an older backend sent with the CLI status, kept in a history: read as near the limit
  ///
  /// In en, this message translates to:
  /// **'Close to the usage limit of this account. Sessions go on; the Usage screen shows each window and when it resets.'**
  String get sessionNoticeUsageLimited;

  /// A session.notice of kind usage.limited, near the limit
  ///
  /// In en, this message translates to:
  /// **'Close to the usage limit of this account. Sessions go on; the Usage screen shows each window and when it resets.'**
  String get sessionNoticeUsageNear;

  /// A session.notice of kind usage.limited, at the limit
  ///
  /// In en, this message translates to:
  /// **'The usage limit of this account was reached. New turns wait until it resets; the Usage screen says when.'**
  String get sessionNoticeUsageReached;

  /// A session.notice of kind agent.stopping
  ///
  /// In en, this message translates to:
  /// **'The agent is stopping ({reason})'**
  String sessionNoticeAgentStopping(String reason);

  /// A session.notice of kind agent.info, folded from memory.recalled (D-10)
  ///
  /// In en, this message translates to:
  /// **'The agent read saved memories'**
  String get sessionNoticeMemoryRecalled;

  /// A session.notice of kind agent.info, folded from conversation.reset (D-10)
  ///
  /// In en, this message translates to:
  /// **'The agent started a new conversation'**
  String get sessionNoticeConversationReset;

  /// The counter on an identical notice repeated in a row (D-12)
  ///
  /// In en, this message translates to:
  /// **'×{count}'**
  String sessionNoticeRepeated(int count);

  /// Shown under a notice whose text the backend cut to the D-13 ceiling
  ///
  /// In en, this message translates to:
  /// **'Cut — the full text is longer than this build keeps'**
  String get sessionNoticeTruncated;

  /// The label of a session.notice of kind command.output
  ///
  /// In en, this message translates to:
  /// **'Command output'**
  String get sessionNoticeKindCommandOutput;

  /// The label of a session.notice of kind agent.info
  ///
  /// In en, this message translates to:
  /// **'A message from the agent'**
  String get sessionNoticeKindAgentInfo;

  /// The label of a session.notice of kind agent.notification
  ///
  /// In en, this message translates to:
  /// **'A notification from the agent'**
  String get sessionNoticeKindAgentNotification;

  /// The label of a session.notice of kind agent.stopping
  ///
  /// In en, this message translates to:
  /// **'The agent is stopping'**
  String get sessionNoticeKindAgentStopping;

  /// The label of a session.notice of kind model.switched
  ///
  /// In en, this message translates to:
  /// **'The model changed'**
  String get sessionNoticeKindModelSwitched;

  /// The label of a session.notice of kind model.refused
  ///
  /// In en, this message translates to:
  /// **'The model refused to answer'**
  String get sessionNoticeKindModelRefused;

  /// The label of a session.notice of kind request.retrying
  ///
  /// In en, this message translates to:
  /// **'Trying the request again'**
  String get sessionNoticeKindRequestRetrying;

  /// The label of a session.notice of kind usage.limited
  ///
  /// In en, this message translates to:
  /// **'Usage limit'**
  String get sessionNoticeKindUsageLimited;

  /// The label of a session.notice of kind turn.failed
  ///
  /// In en, this message translates to:
  /// **'The turn ended in error'**
  String get sessionNoticeKindTurnFailed;

  /// The label of a session.notice of kind compaction.failed
  ///
  /// In en, this message translates to:
  /// **'Compaction failed'**
  String get sessionNoticeKindCompactionFailed;

  /// The label of a session.notice of kind auth.failed
  ///
  /// In en, this message translates to:
  /// **'Authentication failed'**
  String get sessionNoticeKindAuthFailed;

  /// A session.notice of a kind this build has no line for — B-13's own unknown, or a future one (U-11)
  ///
  /// In en, this message translates to:
  /// **'The agent sent something this build does not show ({detail})'**
  String sessionNoticeKindUnknown(String detail);

  /// A WS event type with no reader and not in the silent list (U-06, D-02)
  ///
  /// In en, this message translates to:
  /// **'This build does not show a kind of content from the session ({detail}). Update the app.'**
  String sessionNoticeReasonUnknownEvent(String detail);

  /// A known event with an enum value this build does not recognise (U-07)
  ///
  /// In en, this message translates to:
  /// **'A value this build does not recognise arrived ({detail})'**
  String sessionNoticeReasonUnknownValue(String detail);

  /// A known event missing a field it requires (U-09)
  ///
  /// In en, this message translates to:
  /// **'The session sent something this build could not read ({detail})'**
  String sessionNoticeReasonMalformed(String detail);

  /// A content block of a kind this build does not know (U-05)
  ///
  /// In en, this message translates to:
  /// **'Content of a kind this build does not show ({blockType})'**
  String sessionMessageUnknownBlock(String blockType);

  /// Thinking line while the model thinks
  ///
  /// In en, this message translates to:
  /// **'Thinking…'**
  String get thinkingLive;

  /// Thinking line once it stopped, without a duration
  ///
  /// In en, this message translates to:
  /// **'Thought'**
  String get thinkingDone;

  /// Thinking line once it stopped, with its duration
  ///
  /// In en, this message translates to:
  /// **'Thought for {seconds} s'**
  String thinkingTook(String seconds);

  /// Thinking line once it stopped, with its duration of a minute or more
  ///
  /// In en, this message translates to:
  /// **'Thought for {minutes} min {seconds} s'**
  String thinkingTookMinutes(String minutes, String seconds);

  /// Thinking line read from the history: at most how long it took
  ///
  /// In en, this message translates to:
  /// **'Thought for up to {seconds} s'**
  String thinkingTookUpTo(String seconds);

  /// Thinking line read from the history: at most how long it took, a minute or more
  ///
  /// In en, this message translates to:
  /// **'Thought for up to {minutes} min {seconds} s'**
  String thinkingTookUpToMinutes(String minutes, String seconds);

  /// Thinking line of a redacted thinking
  ///
  /// In en, this message translates to:
  /// **'Thought — the model did not show it'**
  String get thinkingHidden;

  /// Expanded redacted thinking
  ///
  /// In en, this message translates to:
  /// **'The model thought here and did not show what it thought.'**
  String get thinkingNothingShown;

  /// Title of the draft screen
  ///
  /// In en, this message translates to:
  /// **'A new conversation'**
  String get draftTitle;

  /// What the draft is; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'Nothing runs until you send the first prompt: then a session of {agent} opens in this folder, with what you chose below.'**
  String draftDescription(String agent);

  /// Hint of the draft
  ///
  /// In en, this message translates to:
  /// **'Type / for the commands and skills of this installation.'**
  String get draftCommands;

  /// Hint of a draft with no models listed
  ///
  /// In en, this message translates to:
  /// **'The models of this installation appear once a session of this folder has run; until then, the installation\'s default is used.'**
  String get draftDefaultModel;

  /// The first send of a draft is opening the session
  ///
  /// In en, this message translates to:
  /// **'Opening the session…'**
  String get draftStarting;

  /// Catalogue of the draft refused or unreadable
  ///
  /// In en, this message translates to:
  /// **'The choices of this installation could not be read, so the conversation starts with its defaults: {reason}'**
  String draftCatalogFailed(String reason);

  /// Label of the prompt box
  ///
  /// In en, this message translates to:
  /// **'Prompt'**
  String get composerBoxLabel;

  /// Placeholder of the prompt box; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'Ask {agent} to do something in this folder…'**
  String composerPlaceholder(String agent);

  /// Placeholder of the prompt box while the session has not said its engine yet — names no engine
  ///
  /// In en, this message translates to:
  /// **'Ask the agent to do something in this folder…'**
  String get composerPlaceholderUnnamed;

  /// Send button while a turn runs
  ///
  /// In en, this message translates to:
  /// **'Add to queue'**
  String get composerQueue;

  /// Said while a turn runs and the box has text; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} is working: what you send now waits in the queue and runs next.'**
  String composerQueued(String agent);

  /// Stops the turn that is running
  ///
  /// In en, this message translates to:
  /// **'Stop'**
  String get composerStop;

  /// Why the send button does nothing with an empty box
  ///
  /// In en, this message translates to:
  /// **'Write a prompt to send.'**
  String get composerEmpty;

  /// Opens the commands sheet
  ///
  /// In en, this message translates to:
  /// **'Commands and skills (/)'**
  String get composerSlash;

  /// Overflow of the composer bar
  ///
  /// In en, this message translates to:
  /// **'More choices: the model, the effort and the context'**
  String get composerMore;

  /// Closes the refusal strip
  ///
  /// In en, this message translates to:
  /// **'Close this message'**
  String get composerRefusalClose;

  /// A real block above the box
  ///
  /// In en, this message translates to:
  /// **'Nothing can be sent right now: {reason}'**
  String composerBlocked(String reason);

  /// Accessible name of a chip of the bar
  ///
  /// In en, this message translates to:
  /// **'{label}: {value}'**
  String composerChoice(String label, String value);

  /// A change of a chip is on its way
  ///
  /// In en, this message translates to:
  /// **'Changing…'**
  String get composerChoicePending;

  /// Engine chip, in a draft only (plan 28, B-45)
  ///
  /// In en, this message translates to:
  /// **'Agent'**
  String get engineLabel;

  /// The engine a draft opens on when nobody chose one
  ///
  /// In en, this message translates to:
  /// **'Installation default'**
  String get engineDefault;

  /// Mode chip
  ///
  /// In en, this message translates to:
  /// **'Mode'**
  String get modeLabel;

  /// The mode ask: every call that needs leave asks
  ///
  /// In en, this message translates to:
  /// **'Ask me'**
  String get modeAsk;

  /// What the mode ask does; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} asks before every tool that needs your word.'**
  String modeAskDescription(String agent);

  /// modeAcceptEdits
  ///
  /// In en, this message translates to:
  /// **'Accept edits'**
  String get modeAcceptEdits;

  /// What the mode acceptEdits does; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} edits and writes files without asking; it still asks before anything else.'**
  String modeAcceptEditsDescription(String agent);

  /// The warning of the mode acceptEdits; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} will edit and write files without asking you — and without the preview of the change.'**
  String modeAcceptEditsWarning(String agent);

  /// The mode readOnly: nothing that writes files or runs commands is allowed
  ///
  /// In en, this message translates to:
  /// **'Read only'**
  String get modeReadOnly;

  /// What the mode readOnly does; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} reads and plans without changing anything: nothing that writes files or runs commands is allowed.'**
  String modeReadOnlyDescription(String agent);

  /// modeAllowAll
  ///
  /// In en, this message translates to:
  /// **'Allow everything'**
  String get modeAllowAll;

  /// What the mode allowAll does; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} runs every tool without asking, except what one of your rules refuses. Its questions to you still come.'**
  String modeAllowAllDescription(String agent);

  /// The warning of the mode allowAll; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} will run any command on this machine without asking you, until you change the mode.'**
  String modeAllowAllWarning(String agent);

  /// Model chip
  ///
  /// In en, this message translates to:
  /// **'Model'**
  String get modelLabel;

  /// modelDefault
  ///
  /// In en, this message translates to:
  /// **'Installation default'**
  String get modelDefault;

  /// modelsFailed
  ///
  /// In en, this message translates to:
  /// **'The models of this installation could not be read: {reason}'**
  String modelsFailed(String reason);

  /// modelsLoading
  ///
  /// In en, this message translates to:
  /// **'Loading the models'**
  String get modelsLoading;

  /// Effort chip
  ///
  /// In en, this message translates to:
  /// **'Effort'**
  String get effortLabel;

  /// effortDefault
  ///
  /// In en, this message translates to:
  /// **'Default effort'**
  String get effortDefault;

  /// effortLow
  ///
  /// In en, this message translates to:
  /// **'Low'**
  String get effortLow;

  /// effortMedium
  ///
  /// In en, this message translates to:
  /// **'Medium'**
  String get effortMedium;

  /// effortHigh
  ///
  /// In en, this message translates to:
  /// **'High'**
  String get effortHigh;

  /// effortXhigh
  ///
  /// In en, this message translates to:
  /// **'Extra high'**
  String get effortXhigh;

  /// effortMax
  ///
  /// In en, this message translates to:
  /// **'Maximum'**
  String get effortMax;

  /// effortReadOnly; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'The effort is chosen when a conversation starts. Changing it in a running one would stop {agent} from asking before each tool.'**
  String effortReadOnly(String agent);

  /// effortUnknown
  ///
  /// In en, this message translates to:
  /// **'As it started'**
  String get effortUnknown;

  /// queueTitle
  ///
  /// In en, this message translates to:
  /// **'Waiting prompts'**
  String get queueTitle;

  /// queueDescription
  ///
  /// In en, this message translates to:
  /// **'These run one after the other, as their own turns, when the turn running ends.'**
  String get queueDescription;

  /// queueCancel
  ///
  /// In en, this message translates to:
  /// **'Take prompt {position} out of the queue'**
  String queueCancel(String position);

  /// queuePosition
  ///
  /// In en, this message translates to:
  /// **'#{position}'**
  String queuePosition(String position);

  /// queueFromWeb
  ///
  /// In en, this message translates to:
  /// **'from a browser'**
  String get queueFromWeb;

  /// queueFromMobile
  ///
  /// In en, this message translates to:
  /// **'from the phone'**
  String get queueFromMobile;

  /// queueFromOther
  ///
  /// In en, this message translates to:
  /// **'from another client'**
  String get queueFromOther;

  /// contextLabel
  ///
  /// In en, this message translates to:
  /// **'Context window {percentage}% used'**
  String contextLabel(String percentage);

  /// contextPercentage
  ///
  /// In en, this message translates to:
  /// **'{percentage}%'**
  String contextPercentage(String percentage);

  /// contextWindow
  ///
  /// In en, this message translates to:
  /// **'{total} of {max} tokens'**
  String contextWindow(String total, String max);

  /// contextTokens
  ///
  /// In en, this message translates to:
  /// **'{tokens} tokens'**
  String contextTokens(String tokens);

  /// contextNear
  ///
  /// In en, this message translates to:
  /// **'The conversation is near the limit of its context. Compacting it keeps it going.'**
  String get contextNear;

  /// contextCompact
  ///
  /// In en, this message translates to:
  /// **'Compact the conversation'**
  String get contextCompact;

  /// contextCompacting
  ///
  /// In en, this message translates to:
  /// **'Compacting…'**
  String get contextCompacting;

  /// contextUnavailable
  ///
  /// In en, this message translates to:
  /// **'The use of the context could not be read.'**
  String get contextUnavailable;

  /// contextLoading
  ///
  /// In en, this message translates to:
  /// **'Reading the context'**
  String get contextLoading;

  /// The canonical context category sessions.context.system: the agent's system prompt
  ///
  /// In en, this message translates to:
  /// **'System prompt'**
  String get contextSystem;

  /// The canonical context category sessions.context.tools: the definitions of the tools the agent can call
  ///
  /// In en, this message translates to:
  /// **'Tools'**
  String get contextTools;

  /// contextMessages
  ///
  /// In en, this message translates to:
  /// **'Messages'**
  String get contextMessages;

  /// The canonical context category sessions.context.memory: the memory files the agent loaded
  ///
  /// In en, this message translates to:
  /// **'Memory files'**
  String get contextMemory;

  /// The canonical context category sessions.context.free: what is left of the window
  ///
  /// In en, this message translates to:
  /// **'Free space'**
  String get contextFree;

  /// The canonical context category sessions.context.reserved: the part of the window kept aside for compaction
  ///
  /// In en, this message translates to:
  /// **'Reserved for compaction'**
  String get contextReserved;

  /// sessionErrorQueuedPromptStarted
  ///
  /// In en, this message translates to:
  /// **'That prompt has already started. Interrupt the turn to stop it.'**
  String get sessionErrorQueuedPromptStarted;

  /// sessionErrorQueuedPromptNotFound
  ///
  /// In en, this message translates to:
  /// **'That prompt is no longer in the queue.'**
  String get sessionErrorQueuedPromptNotFound;

  /// sessionErrorEffortUnsupported
  ///
  /// In en, this message translates to:
  /// **'{model} does not take the effort level {level}.'**
  String sessionErrorEffortUnsupported(String model, String level);

  /// The status chip of the bar: connected, nothing running
  ///
  /// In en, this message translates to:
  /// **'Connected'**
  String get sessionStandingConnected;

  /// The status chip of the bar: the socket is not ready
  ///
  /// In en, this message translates to:
  /// **'Reconnecting'**
  String get sessionStandingReconnecting;

  /// The status chip of the bar: a turn is running
  ///
  /// In en, this message translates to:
  /// **'Running'**
  String get sessionStandingRunning;

  /// The status chip of the bar: a question waits on the person
  ///
  /// In en, this message translates to:
  /// **'Waiting for you'**
  String get sessionStandingWaiting;

  /// The status chip of the bar: the session ended
  ///
  /// In en, this message translates to:
  /// **'Ended'**
  String get sessionStandingEnded;

  /// What a screen reader says of the status chip
  ///
  /// In en, this message translates to:
  /// **'Status: {standing}. Open the details of the session'**
  String sessionStandingOpen(String standing);

  /// How the session stands, in full
  ///
  /// In en, this message translates to:
  /// **'Connected — nothing running'**
  String get sessionDotConnected;

  /// How the session stands, in full
  ///
  /// In en, this message translates to:
  /// **'Reconnecting…'**
  String get sessionDotReconnecting;

  /// How the session stands, in full; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} is working'**
  String sessionDotRunning(String agent);

  /// How the session stands, in full: a question waits; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} is waiting for your answer'**
  String sessionDotWaiting(String agent);

  /// How the session stands, in full
  ///
  /// In en, this message translates to:
  /// **'The session ended'**
  String get sessionDotEnded;

  /// Which session it is
  ///
  /// In en, this message translates to:
  /// **'Session {sessionId}'**
  String sessionDotSession(String sessionId);

  /// Title of the sheet the status chip opens
  ///
  /// In en, this message translates to:
  /// **'The session'**
  String get sessionStatusTitle;

  /// What the status sheet is for
  ///
  /// In en, this message translates to:
  /// **'How it stands, which session it is, and what it has cost since it opened.'**
  String get sessionStatusDescription;

  /// What the session cost so far
  ///
  /// In en, this message translates to:
  /// **'This session has cost {cost} since it opened, over {turns} turn(s)'**
  String sessionStatusCost(String cost, String turns);

  /// The status sheet before the first turn ended
  ///
  /// In en, this message translates to:
  /// **'No turn has ended yet, so there is no cost to say.'**
  String get sessionStatusNoCost;

  /// The status sheet of a session whose engine reports no cost; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} does not report what its turns cost.'**
  String sessionStatusCostNotReported(String agent);

  /// The chip of a session's MCP servers (plan 13, B-22)
  ///
  /// In en, this message translates to:
  /// **'{fine} of {count} MCP server(s) connected'**
  String sessionMcpSummary(int fine, int count);

  /// Title of the sheet the MCP chip opens
  ///
  /// In en, this message translates to:
  /// **'MCP servers'**
  String get sessionMcpTitle;

  /// How an MCP server of the session stands
  ///
  /// In en, this message translates to:
  /// **'Connected'**
  String get sessionMcpConnected;

  /// How an MCP server of the session stands
  ///
  /// In en, this message translates to:
  /// **'Failed'**
  String get sessionMcpFailed;

  /// How an MCP server of the session stands
  ///
  /// In en, this message translates to:
  /// **'Needs sign-in'**
  String get sessionMcpNeedsAuth;

  /// How an MCP server of the session stands
  ///
  /// In en, this message translates to:
  /// **'Connecting'**
  String get sessionMcpPending;

  /// How an MCP server of the session stands
  ///
  /// In en, this message translates to:
  /// **'Turned off'**
  String get sessionMcpDisabled;

  /// Item of the menu of the session
  ///
  /// In en, this message translates to:
  /// **'Permission rules'**
  String get sessionMenuRules;

  /// Item of the menu of the session
  ///
  /// In en, this message translates to:
  /// **'Undo file changes…'**
  String get sessionMenuUndo;

  /// Item of the menu of the session
  ///
  /// In en, this message translates to:
  /// **'Copy the session id'**
  String get sessionMenuCopyId;

  /// Said once the id is on the clipboard
  ///
  /// In en, this message translates to:
  /// **'The session id was copied.'**
  String get sessionMenuCopied;

  /// Item of the menu of the session: copies the id of the conversation in the engine's own store; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'Copy the {agent} conversation id'**
  String sessionMenuCopyConversationId(String agent);

  /// Said once the id of the conversation is on the clipboard; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'The {agent} conversation id was copied.'**
  String sessionMenuConversationIdCopied(String agent);

  /// Said when the clipboard refused the id
  ///
  /// In en, this message translates to:
  /// **'The id could not be copied. Select it and copy it by hand: {sessionId}'**
  String sessionMenuCopyFailed(String sessionId);

  /// Item of the menu of the session
  ///
  /// In en, this message translates to:
  /// **'Help about this screen'**
  String get sessionMenuHelp;

  /// Item of the menu of the session
  ///
  /// In en, this message translates to:
  /// **'End session'**
  String get sessionMenuEnd;

  /// Why ending the session is not offered
  ///
  /// In en, this message translates to:
  /// **'The session has already ended.'**
  String get sessionMenuEndEnded;

  /// Title of the dialog that confirms ending the session
  ///
  /// In en, this message translates to:
  /// **'End this session?'**
  String get sessionCloseTitle;

  /// What ending the session loses; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} stops on this machine. What it wrote stays on disk, but the undo of its file changes goes with the session. The conversation stays in the history, and can be resumed.'**
  String sessionCloseDescription(String agent);

  /// Backs out of ending the session
  ///
  /// In en, this message translates to:
  /// **'Keep it running'**
  String get sessionCloseKeep;

  /// Confirms ending the session
  ///
  /// In en, this message translates to:
  /// **'End the session'**
  String get sessionCloseConfirm;

  /// Tooltip of the history of the bar
  ///
  /// In en, this message translates to:
  /// **'Conversations of this folder'**
  String get sessionHistoryOpen;

  /// Why the history of the bar is off
  ///
  /// In en, this message translates to:
  /// **'The folder of this session is not known yet'**
  String get sessionHistoryUnknown;

  /// Title of the help of the session screen
  ///
  /// In en, this message translates to:
  /// **'The session screen'**
  String get sessionHelpTitle;

  /// Help: what the screen is
  ///
  /// In en, this message translates to:
  /// **'Only the conversation scrolls. The box stays at the bottom, over the keyboard, with what holds for the next prompt under it; what the session is doing is said in the conversation itself, in the order it happened.'**
  String get sessionHelpIntro;

  /// Help heading
  ///
  /// In en, this message translates to:
  /// **'The bar under the box'**
  String get sessionHelpBarHeading;

  /// Help: the bar of the box; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'In this order: / lists the commands and skills; then the mode, the model, the effort and the share of the context window used — with Compact inside it — and send. While {agent} works, send puts what you wrote in the queue, and Stop stands beside it; with the box empty, the button itself is Stop. The effort is chosen in a new conversation only. On a narrow screen, the model, the effort and the context move into the … of the bar.'**
  String sessionHelpBar(String agent);

  /// Help heading
  ///
  /// In en, this message translates to:
  /// **'The menu of the session'**
  String get sessionHelpMenuHeading;

  /// Help: the menu
  ///
  /// In en, this message translates to:
  /// **'The ☰ at the start of the top bar opens the side menu: the sessions of this folder open in the app, with a new one and the screen of the folder; then what is done to the whole session, and seldom: end it — it asks first —, undo its file changes, copy its id, the conversations of this folder; and the permission rules and this help. The ☰ lights up when another session of this folder waits for you. The tree on the right of the bar opens the files of the folder.'**
  String get sessionHelpMenu;

  /// Help heading
  ///
  /// In en, this message translates to:
  /// **'The status'**
  String get sessionHelpStatusHeading;

  /// Help: the status chip
  ///
  /// In en, this message translates to:
  /// **'The chip of the top bar says how the session stands, by colour and by word: connected, reconnecting, running, waiting for you, or ended. Tap it for the id of the session, with the way to copy it, and what it has cost since it opened.'**
  String get sessionHelpStatus;

  /// Help heading; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'While {agent} works'**
  String sessionHelpWorkingHeading(String agent);

  /// Help: the working indicator; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'While a turn runs, its last line moves: an asterisk, what {agent} is doing — the tool it runs, that it waits for you, or a word for the turn — and for how long. Its thinking is a line of its own, in order: \"Thinking…\" while it arrives, \"Thought for n s\" once it is over — what it thought in view, quieter than the answer, when the model showed it; folded when it did not. A tool is one line, folded: tap it for what went in and what came out. When the turn ends, the line gives way to what the turn cost.'**
  String sessionHelpWorking(String agent);

  /// Help heading
  ///
  /// In en, this message translates to:
  /// **'Questions in the conversation'**
  String get sessionHelpInlineHeading;

  /// Help: the inline question; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'When {agent} asks before running a tool, the question is in the conversation, in the place of that tool: the exact command, how risky it is, the time left and how far a yes reaches. Once answered, the tool line says how — by you, in the browser, by one of your rules, or refused because nobody answered in time. A question never closes the keyboard nor takes the box from you: send still sends your prompt, and only a tap on the card answers it.'**
  String sessionHelpInline(String agent);

  /// Help heading
  ///
  /// In en, this message translates to:
  /// **'Waiting for your answer'**
  String get sessionHelpPillHeading;

  /// Help: the pending pill; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'With a question out of view — the conversation scrolled up — a pill over the box says {agent} is waiting, and how many questions. Tapping it takes you to the oldest.'**
  String sessionHelpPill(String agent);

  /// Help heading
  ///
  /// In en, this message translates to:
  /// **'The task list'**
  String get sessionHelpTasksHeading;

  /// Help: the task strip; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'When {agent} keeps a task list, it stands over the box, folded into one line — how many are done and what is being done now. Tap it for the whole list; it changes as {agent} works, without moving what you are reading.'**
  String sessionHelpTasks(String agent);

  /// Help heading
  ///
  /// In en, this message translates to:
  /// **'From a prompt'**
  String get sessionHelpActionsHeading;

  /// Help: the actions of a message; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'Press and hold a prompt of yours for what can be done from it: edit it and send it again, fork from before it, and put the files back to before its turn — with the reach shown file by file first. A screen reader offers the same three as actions of the message. While {agent} works the undo waits for the turn to end; once the session has ended there is no undo.'**
  String sessionHelpActions(String agent);

  /// What a screen reader says of the plan card; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'The plan {agent} proposes'**
  String permissionPlanLabel(String agent);

  /// Plan 35, F5 — a workflow answering a question or a plan
  ///
  /// In en, this message translates to:
  /// **'Being answered by the workflow {workflow} — you can still answer it first.'**
  String permissionWorkflowHandling(String workflow);

  /// Plan 35, F5 — a workflow answering a question or a plan
  ///
  /// In en, this message translates to:
  /// **'Answered by the workflow {workflow}'**
  String permissionWorkflowAnsweredAllowed(String workflow);

  /// Plan 35, F5 — a workflow answering a question or a plan
  ///
  /// In en, this message translates to:
  /// **'Refused by the workflow {workflow}'**
  String permissionWorkflowAnsweredRefused(String workflow);

  /// Plan 35, F5 — a workflow answering a question or a plan
  ///
  /// In en, this message translates to:
  /// **'Recommended by the workflow'**
  String get permissionWorkflowRecommended;

  /// Plan 35, F5 — a workflow answering a question or a plan
  ///
  /// In en, this message translates to:
  /// **'approve the plan'**
  String get permissionWorkflowApprove;

  /// Plan 35, F5 — a workflow answering a question or a plan
  ///
  /// In en, this message translates to:
  /// **'reject the plan'**
  String get permissionWorkflowReject;

  /// Plan 35, F5 — a workflow answering a question or a plan
  ///
  /// In en, this message translates to:
  /// **'The workflow did not know what to answer.'**
  String get permissionHandedOverUnsure;

  /// Plan 35, F5 — a workflow answering a question or a plan
  ///
  /// In en, this message translates to:
  /// **'The workflow was not sure enough to answer for you.'**
  String get permissionHandedOverLowConfidence;

  /// Plan 35, F5 — a workflow answering a question or a plan
  ///
  /// In en, this message translates to:
  /// **'The answer of the workflow did not fit this question.'**
  String get permissionHandedOverInvalidAnswer;

  /// Plan 35, F5 — a workflow answering a question or a plan
  ///
  /// In en, this message translates to:
  /// **'The workflow answered in a form it cannot read.'**
  String get permissionHandedOverInvalidOutput;

  /// Plan 35, F5 — a workflow answering a question or a plan
  ///
  /// In en, this message translates to:
  /// **'The workflow did not answer in time.'**
  String get permissionHandedOverTimeout;

  /// Plan 35, F5 — a workflow answering a question or a plan
  ///
  /// In en, this message translates to:
  /// **'The workflow failed to answer.'**
  String get permissionHandedOverFailed;

  /// Plan 35, F5 — a workflow answering a question or a plan
  ///
  /// In en, this message translates to:
  /// **'Two workflows wanted this question — {workflows} — and none answers.'**
  String permissionHandedOverConflict(String workflows);

  /// Plan 35, F5 — a workflow answering a question or a plan
  ///
  /// In en, this message translates to:
  /// **'low confidence'**
  String get permissionConfidenceLow;

  /// Plan 35, F5 — a workflow answering a question or a plan
  ///
  /// In en, this message translates to:
  /// **'medium confidence'**
  String get permissionConfidenceMedium;

  /// Plan 35, F5 — a workflow answering a question or a plan
  ///
  /// In en, this message translates to:
  /// **'high confidence'**
  String get permissionConfidenceHigh;

  /// Title of the plan card
  ///
  /// In en, this message translates to:
  /// **'Approve the plan?'**
  String get permissionPlanTitle;

  /// What the modes of the plan card are for
  ///
  /// In en, this message translates to:
  /// **'Once approved, go on'**
  String get permissionPlanModeLegend;

  /// Approves the plan
  ///
  /// In en, this message translates to:
  /// **'Approve the plan'**
  String get permissionPlanApprove;

  /// Label of what to change in the plan
  ///
  /// In en, this message translates to:
  /// **'Or say what to change, and keep planning'**
  String get permissionPlanCommentLabel;

  /// Sends the plan back
  ///
  /// In en, this message translates to:
  /// **'Keep planning'**
  String get permissionPlanKeepPlanning;

  /// The mode an approved plan goes on in: ask
  ///
  /// In en, this message translates to:
  /// **'asking before each edit'**
  String get permissionPlanModeAsk;

  /// The mode an approved plan goes on in
  ///
  /// In en, this message translates to:
  /// **'accepting edits without asking'**
  String get permissionPlanModeAcceptEdits;

  /// The working indicator: a question waits
  ///
  /// In en, this message translates to:
  /// **'Waiting for your answer'**
  String get sessionWorkingWaiting;

  /// The working indicator: a tool runs
  ///
  /// In en, this message translates to:
  /// **'Running {tool}…'**
  String sessionWorkingRunningTool(String tool);

  /// How long the turn has run
  ///
  /// In en, this message translates to:
  /// **'{seconds} s'**
  String sessionWorkingSeconds(String seconds);

  /// How long the turn has run
  ///
  /// In en, this message translates to:
  /// **'{minutes} min {seconds} s'**
  String sessionWorkingMinutes(String minutes, String seconds);

  /// A verb of the working indicator
  ///
  /// In en, this message translates to:
  /// **'Pondering…'**
  String get sessionWorkingVerbPondering;

  /// A verb of the working indicator
  ///
  /// In en, this message translates to:
  /// **'Deciphering…'**
  String get sessionWorkingVerbDeciphering;

  /// A verb of the working indicator
  ///
  /// In en, this message translates to:
  /// **'Mulling it over…'**
  String get sessionWorkingVerbMulling;

  /// A verb of the working indicator
  ///
  /// In en, this message translates to:
  /// **'Reasoning…'**
  String get sessionWorkingVerbReasoning;

  /// A verb of the working indicator
  ///
  /// In en, this message translates to:
  /// **'Weighing the options…'**
  String get sessionWorkingVerbWeighing;

  /// A verb of the working indicator
  ///
  /// In en, this message translates to:
  /// **'Sketching…'**
  String get sessionWorkingVerbSketching;

  /// A verb of the working indicator
  ///
  /// In en, this message translates to:
  /// **'Untangling…'**
  String get sessionWorkingVerbUntangling;

  /// A verb of the working indicator
  ///
  /// In en, this message translates to:
  /// **'Assembling…'**
  String get sessionWorkingVerbAssembling;

  /// A verb of the working indicator
  ///
  /// In en, this message translates to:
  /// **'Tinkering…'**
  String get sessionWorkingVerbTinkering;

  /// A verb of the working indicator
  ///
  /// In en, this message translates to:
  /// **'Exploring…'**
  String get sessionWorkingVerbExploring;

  /// A verb of the working indicator
  ///
  /// In en, this message translates to:
  /// **'Connecting the dots…'**
  String get sessionWorkingVerbConnecting;

  /// A verb of the working indicator
  ///
  /// In en, this message translates to:
  /// **'Distilling…'**
  String get sessionWorkingVerbDistilling;

  /// A verb of the working indicator
  ///
  /// In en, this message translates to:
  /// **'Brewing…'**
  String get sessionWorkingVerbBrewing;

  /// A verb of the working indicator
  ///
  /// In en, this message translates to:
  /// **'Crafting…'**
  String get sessionWorkingVerbCrafting;

  /// A verb of the working indicator
  ///
  /// In en, this message translates to:
  /// **'Investigating…'**
  String get sessionWorkingVerbInvestigating;

  /// A verb of the working indicator
  ///
  /// In en, this message translates to:
  /// **'Puzzling it out…'**
  String get sessionWorkingVerbPuzzling;

  /// A verb of the working indicator
  ///
  /// In en, this message translates to:
  /// **'Considering…'**
  String get sessionWorkingVerbConsidering;

  /// A verb of the working indicator
  ///
  /// In en, this message translates to:
  /// **'Computing…'**
  String get sessionWorkingVerbComputing;

  /// A verb of the working indicator
  ///
  /// In en, this message translates to:
  /// **'Working…'**
  String get sessionWorkingVerbWorking;

  /// A verb of the working indicator
  ///
  /// In en, this message translates to:
  /// **'Musing…'**
  String get sessionWorkingVerbMusing;

  /// The pill over the box with a question out of view; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} is waiting for your answer ({count})'**
  String sessionPendingPill(String agent, String count);

  /// The questions at the tail, whose tool is not a line yet
  ///
  /// In en, this message translates to:
  /// **'Questions waiting for you'**
  String get sessionInlineTail;

  /// What a screen reader says of the task strip; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'The task list {agent} keeps for this conversation'**
  String sessionTasksLabel(String agent);

  /// The task strip, folded
  ///
  /// In en, this message translates to:
  /// **'{done}/{total} · {task}'**
  String sessionTasksHeadline(String done, String total, String task);

  /// The task strip, folded, with every task done
  ///
  /// In en, this message translates to:
  /// **'{done}/{total} · All done'**
  String sessionTasksAllDone(String done, String total);

  /// The state of a task
  ///
  /// In en, this message translates to:
  /// **'Pending'**
  String get sessionTaskPending;

  /// The state of a task
  ///
  /// In en, this message translates to:
  /// **'In progress'**
  String get sessionTaskInProgress;

  /// The state of a task
  ///
  /// In en, this message translates to:
  /// **'Completed'**
  String get sessionTaskCompleted;

  /// The line an undo leaves in the conversation
  ///
  /// In en, this message translates to:
  /// **'Files put back: {restored} back, {kept} kept as they were'**
  String sessionRewoundSummary(String restored, String kept);

  /// The line an undo that could not put every file back leaves
  ///
  /// In en, this message translates to:
  /// **'Files put back: {restored} back, {kept} kept as they were, {failed} could not go back'**
  String sessionRewoundFailed(String restored, String kept, String failed);

  /// The line of a replay that could not bring everything
  ///
  /// In en, this message translates to:
  /// **'This is only what the server still had in memory, not the whole conversation.'**
  String get sessionReplayPartial;

  /// Title of the actions of a prompt
  ///
  /// In en, this message translates to:
  /// **'What to do with this prompt'**
  String get sessionMessageActions;

  /// An action of a prompt
  ///
  /// In en, this message translates to:
  /// **'Edit and send again'**
  String get sessionMessageEdit;

  /// An action of a prompt
  ///
  /// In en, this message translates to:
  /// **'Fork from here — send it again, unchanged, in a new conversation'**
  String get sessionMessageForkFrom;

  /// An action of a prompt
  ///
  /// In en, this message translates to:
  /// **'Put the files back to before this prompt'**
  String get sessionMessageUndo;

  /// An action of a prompt, off while a turn runs; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'Put the files back to before this prompt — not while {agent} is working'**
  String sessionMessageUndoBusy(String agent);

  /// Hint a screen reader gives on a prompt
  ///
  /// In en, this message translates to:
  /// **'Press and hold for what to do with this prompt'**
  String get sessionMessageHold;

  /// Copies a whole message — a prompt or an answer (plan 26, B-11)
  ///
  /// In en, this message translates to:
  /// **'Copy the message'**
  String get sessionMessageCopy;

  /// Announced once a message was copied
  ///
  /// In en, this message translates to:
  /// **'Message copied'**
  String get sessionMessageCopied;

  /// The author label at the start of a run of the person's own messages
  ///
  /// In en, this message translates to:
  /// **'You'**
  String get sessionMessageAuthorYou;

  /// The author label at the start of a run of the model's own messages; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent}'**
  String sessionMessageAuthorAgent(String agent);

  /// The strip over the box while a prompt is edited
  ///
  /// In en, this message translates to:
  /// **'Editing a message'**
  String get sessionEditEditing;

  /// Leaves the edit
  ///
  /// In en, this message translates to:
  /// **'Stop editing'**
  String get sessionEditCancel;

  /// What sending an edited prompt does
  ///
  /// In en, this message translates to:
  /// **'You are editing a prompt: sending it starts a new conversation from before it. The original conversation stays as it was.'**
  String get sessionEditExplain;

  /// What is offered when the CLI refused the point of a fork
  ///
  /// In en, this message translates to:
  /// **'Resume the conversation instead'**
  String get sessionEditResumeInstead;

  /// Said while a fork opens
  ///
  /// In en, this message translates to:
  /// **'Opening the new conversation…'**
  String get sessionForkStarting;

  /// Translation of session.error.forkRejected; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent} could not continue the conversation from that message. Resume the conversation instead, and edit from there.'**
  String sessionErrorForkRejected(String agent);

  /// Translation of session.error.forkPointUnknown
  ///
  /// In en, this message translates to:
  /// **'That message is not a prompt of this conversation. Reload the conversation and try again.'**
  String get sessionErrorForkPointUnknown;

  /// Title of the address screen
  ///
  /// In en, this message translates to:
  /// **'Server address'**
  String get connectionTitle;

  /// What the address screen is for
  ///
  /// In en, this message translates to:
  /// **'Choose how this phone reaches your server: the address on your network, the one on the internet, or another one. The API, the live connection and the login all go through it.'**
  String get connectionDescription;

  /// Radio: the address on the local network
  ///
  /// In en, this message translates to:
  /// **'Internal'**
  String get connectionInternal;

  /// What the internal address is
  ///
  /// In en, this message translates to:
  /// **'On your local network'**
  String get connectionInternalHint;

  /// Radio: the address on the internet
  ///
  /// In en, this message translates to:
  /// **'External'**
  String get connectionExternal;

  /// What the external address is
  ///
  /// In en, this message translates to:
  /// **'Over the internet'**
  String get connectionExternalHint;

  /// Radio: an address typed by the person
  ///
  /// In en, this message translates to:
  /// **'Other'**
  String get connectionOther;

  /// Label of the field of the other address
  ///
  /// In en, this message translates to:
  /// **'Address of the server'**
  String get connectionOtherLabel;

  /// Example in the field of the other address
  ///
  /// In en, this message translates to:
  /// **'https://my-server.example'**
  String get connectionOtherHint;

  /// Why a radio is off
  ///
  /// In en, this message translates to:
  /// **'This version of the app was built without this address.'**
  String get connectionUndefined;

  /// The address the app talks through now
  ///
  /// In en, this message translates to:
  /// **'In use: {origin}'**
  String connectionInUse(String origin);

  /// Said when no address can be used
  ///
  /// In en, this message translates to:
  /// **'There is no address to reach the server through yet: choose one to sign in.'**
  String get connectionNone;

  /// Said when the saved choice no longer exists
  ///
  /// In en, this message translates to:
  /// **'The address saved before is not offered by this version of the app, so the default is in use.'**
  String get connectionNoticeUnavailable;

  /// Tests the address
  ///
  /// In en, this message translates to:
  /// **'Test the connection'**
  String get connectionTest;

  /// While the address is tested
  ///
  /// In en, this message translates to:
  /// **'Testing…'**
  String get connectionTesting;

  /// The test passed
  ///
  /// In en, this message translates to:
  /// **'The server and its login answered at {origin}.'**
  String connectionResultOk(String origin);

  /// The test found no server
  ///
  /// In en, this message translates to:
  /// **'Nothing answered at {origin}: the server is down, not reachable from this network, or this is not its address.'**
  String connectionResultServerUnreachable(String origin);

  /// The test found no login
  ///
  /// In en, this message translates to:
  /// **'The server answered at {origin}, but its login did not.'**
  String connectionResultLoginUnavailable(String origin);

  /// Saves the address
  ///
  /// In en, this message translates to:
  /// **'Save'**
  String get connectionSave;

  /// Title of the confirmation of a change of address
  ///
  /// In en, this message translates to:
  /// **'Change the address?'**
  String get connectionSwitchTitle;

  /// What changing the address does
  ///
  /// In en, this message translates to:
  /// **'Changing the address ends your login: the next one is with the server at the new address.'**
  String get connectionSwitchBody;

  /// Confirms the change of address
  ///
  /// In en, this message translates to:
  /// **'Change and sign out'**
  String get connectionSwitchConfirm;

  /// Backs out of the change of address
  ///
  /// In en, this message translates to:
  /// **'Keep this address'**
  String get connectionSwitchCancel;

  /// Why the address cannot be saved
  ///
  /// In en, this message translates to:
  /// **'Write the address of the server.'**
  String get connectionProblemEmpty;

  /// Why the address cannot be saved
  ///
  /// In en, this message translates to:
  /// **'This is not an address: start it with https://'**
  String get connectionProblemNotAnAddress;

  /// Why the address cannot be saved
  ///
  /// In en, this message translates to:
  /// **'Only https:// addresses are accepted.'**
  String get connectionProblemScheme;

  /// Why the address cannot be saved
  ///
  /// In en, this message translates to:
  /// **'Only https:// is accepted here: http:// is for this phone itself (localhost) and, in the development app, for an IP of the local network (10.x, 172.16–31.x, 192.168.x), because the login would travel in clear text.'**
  String get connectionProblemPlainText;

  /// Why the address cannot be saved
  ///
  /// In en, this message translates to:
  /// **'Only the address of the server: nothing after the /.'**
  String get connectionProblemPath;

  /// Why the address cannot be saved
  ///
  /// In en, this message translates to:
  /// **'Only the address of the server: no ? after it.'**
  String get connectionProblemQuery;

  /// Why the address cannot be saved
  ///
  /// In en, this message translates to:
  /// **'Only the address of the server: no # after it.'**
  String get connectionProblemFragment;

  /// Why the address cannot be saved
  ///
  /// In en, this message translates to:
  /// **'The address must not carry a user or a password.'**
  String get connectionProblemUserInfo;

  /// Tooltip of the help of the address screen
  ///
  /// In en, this message translates to:
  /// **'Help about the server address'**
  String get connectionHelpOpen;

  /// Help of the address screen
  ///
  /// In en, this message translates to:
  /// **'The app reaches your server through one address, and everything goes through it: the API, the live connection and the login. Internal is the address on your network; external is the one on the internet, when your server is exposed; other is any address you type. Only https:// is accepted, except for localhost. Test the connection before saving: it asks the server and its login, and says which one did not answer. Your choice stays on this phone through restarts and sign-outs. Changing it ends your login, because the next one is with the server at the new address. This screen opens without signing in, from the sign-in screen, so a wrong address never locks you out.'**
  String get connectionHelpBody;

  /// Title of the folders home
  ///
  /// In en, this message translates to:
  /// **'Folders'**
  String get foldersTitle;

  /// Section of the open folders
  ///
  /// In en, this message translates to:
  /// **'Open'**
  String get foldersOpenSection;

  /// Section of the recent folders
  ///
  /// In en, this message translates to:
  /// **'Recent'**
  String get foldersRecentSection;

  /// Opens the folder picker
  ///
  /// In en, this message translates to:
  /// **'Open another folder'**
  String get foldersOpenAnother;

  /// Empty state of the open folders
  ///
  /// In en, this message translates to:
  /// **'No folder open'**
  String get foldersNoneOpenTitle;

  /// Empty state of the open folders
  ///
  /// In en, this message translates to:
  /// **'Open a folder to start a session in it. The folders open here are the same as the tabs in the browser.'**
  String get foldersNoneOpenBody;

  /// Empty recent list
  ///
  /// In en, this message translates to:
  /// **'No other folder opened before.'**
  String get foldersNoRecent;

  /// Loading the folders home
  ///
  /// In en, this message translates to:
  /// **'Reading your folders…'**
  String get foldersLoading;

  /// Why an open folder cannot be used
  ///
  /// In en, this message translates to:
  /// **'This folder is no longer on the computer.'**
  String get foldersMissing;

  /// Why an open folder cannot be used
  ///
  /// In en, this message translates to:
  /// **'This folder is no longer inside a root you may use.'**
  String get foldersNotAllowed;

  /// How many live sessions a folder has
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =0{No session open} =1{1 session open} other{{count} sessions open}}'**
  String foldersSessions(int count);

  /// How many questions wait in a folder
  ///
  /// In en, this message translates to:
  /// **'{count} waiting for you'**
  String foldersPending(int count);

  /// A folder whose count failed
  ///
  /// In en, this message translates to:
  /// **'The sessions of this folder could not be read.'**
  String get foldersLoadFailed;

  /// Label of the row menu
  ///
  /// In en, this message translates to:
  /// **'Actions for {name}'**
  String foldersActions(String name);

  /// Row action
  ///
  /// In en, this message translates to:
  /// **'Close folder'**
  String get foldersClose;

  /// Confirmation after closing a folder
  ///
  /// In en, this message translates to:
  /// **'Folder closed. No session was ended.'**
  String get foldersClosed;

  /// Row action
  ///
  /// In en, this message translates to:
  /// **'Pin'**
  String get foldersPin;

  /// Row action
  ///
  /// In en, this message translates to:
  /// **'Unpin'**
  String get foldersUnpin;

  /// Row action
  ///
  /// In en, this message translates to:
  /// **'Remove from recent'**
  String get foldersForget;

  /// Refusal past the ceiling of open folders
  ///
  /// In en, this message translates to:
  /// **'You already have {limit} folders open. Close one to open another.'**
  String foldersLimitReached(String limit);

  /// Tooltip of the help button
  ///
  /// In en, this message translates to:
  /// **'Help about folders'**
  String get foldersHelpOpen;

  /// Help of the folders home; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'Open: the folders you are working in — the same as the folder tabs in the browser. Each one says how many sessions are open in it and how many questions wait for you. Tap one to see its sessions and its history, or to start a new session.\n\nRecent: folders you opened before. Tap one to open it again; pin the ones you come back to.\n\nOpen another folder: walk the roots this computer lets {agent} run in, one level at a time, and open the folder you want.\n\nClosing a folder only takes it off the list: the sessions in it keep running.'**
  String foldersHelpBody(String agent);

  /// Title of the folder picker
  ///
  /// In en, this message translates to:
  /// **'Open a folder'**
  String get folderPickerTitle;

  /// Heading of the roots level; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'The roots this computer lets {agent} run in'**
  String folderPickerRoots(String agent);

  /// Opens the folder being browsed
  ///
  /// In en, this message translates to:
  /// **'Open this folder'**
  String get folderPickerOpenThis;

  /// Goes to the parent folder
  ///
  /// In en, this message translates to:
  /// **'Up one level'**
  String get folderPickerUp;

  /// Empty listing
  ///
  /// In en, this message translates to:
  /// **'No subfolder here.'**
  String get folderPickerEmpty;

  /// Listing cut by the ceiling
  ///
  /// In en, this message translates to:
  /// **'There are too many folders here: only the first ones are listed.'**
  String get folderPickerTruncated;

  /// Loading a listing
  ///
  /// In en, this message translates to:
  /// **'Reading the folder…'**
  String get folderPickerLoading;

  /// Starts a draft in the folder
  ///
  /// In en, this message translates to:
  /// **'New session'**
  String get folderNewSession;

  /// Section of live sessions
  ///
  /// In en, this message translates to:
  /// **'Open sessions'**
  String get folderOpenSessions;

  /// Empty live sessions
  ///
  /// In en, this message translates to:
  /// **'No session open in this folder'**
  String get folderNoOpenSessions;

  /// Empty live sessions
  ///
  /// In en, this message translates to:
  /// **'Start one with New session, or open one from the history below.'**
  String get folderNoOpenSessionsBody;

  /// Loading live sessions
  ///
  /// In en, this message translates to:
  /// **'Reading the open sessions…'**
  String get folderSessionsLoading;

  /// Section of the folder history
  ///
  /// In en, this message translates to:
  /// **'History'**
  String get folderHistory;

  /// Opens the whole history
  ///
  /// In en, this message translates to:
  /// **'See all'**
  String get folderHistorySeeAll;

  /// Empty folder history
  ///
  /// In en, this message translates to:
  /// **'No conversation in this folder yet.'**
  String get folderHistoryEmpty;

  /// Status and model of a live session
  ///
  /// In en, this message translates to:
  /// **'{status} · {model}'**
  String folderSessionDetails(String status, String model);

  /// When a live session started
  ///
  /// In en, this message translates to:
  /// **'Started {when}'**
  String folderSessionStarted(String when);

  /// The subfolder a live session runs in
  ///
  /// In en, this message translates to:
  /// **'In {path}'**
  String folderSessionBelow(String path);

  /// Where a live session was opened
  ///
  /// In en, this message translates to:
  /// **'Opened in a browser'**
  String get folderOpenedFromWeb;

  /// Where a live session was opened
  ///
  /// In en, this message translates to:
  /// **'Opened on a phone'**
  String get folderOpenedFromMobile;

  /// Tooltip of the help button
  ///
  /// In en, this message translates to:
  /// **'Help about this folder'**
  String get folderHelpOpen;

  /// Help of the folder screen; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'New session: a draft in this folder. Nothing runs until you send the first prompt.\n\nOpen sessions: what runs in this folder and below it right now, opened here, on another phone or in a browser. Tap one to follow it; it joins the side menu of the session screen, among the sessions of this folder.\n\nHistory: the conversations {agent} kept for this folder. Open one to read it or to continue it.'**
  String folderHelpBody(String agent);

  /// Status of a live session
  ///
  /// In en, this message translates to:
  /// **'Starting'**
  String get liveStatusStarting;

  /// Status of a live session
  ///
  /// In en, this message translates to:
  /// **'Idle'**
  String get liveStatusIdle;

  /// Status of a live session
  ///
  /// In en, this message translates to:
  /// **'Thinking'**
  String get liveStatusThinking;

  /// Status of a live session
  ///
  /// In en, this message translates to:
  /// **'Running a tool'**
  String get liveStatusRunning;

  /// Status of a live session
  ///
  /// In en, this message translates to:
  /// **'Waiting for you'**
  String get liveStatusWaiting;

  /// Status of a live session
  ///
  /// In en, this message translates to:
  /// **'Ended'**
  String get liveStatusClosed;

  /// A status this build does not know
  ///
  /// In en, this message translates to:
  /// **'Unknown status'**
  String get liveStatusUnknown;

  /// Title of the side panel
  ///
  /// In en, this message translates to:
  /// **'Sessions of {folder}'**
  String folderPanelTitle(String folder);

  /// Goes to the folder screen
  ///
  /// In en, this message translates to:
  /// **'All sessions of the folder'**
  String get folderPanelAll;

  /// Marks the session on screen
  ///
  /// In en, this message translates to:
  /// **'On screen'**
  String get folderPanelCurrent;

  /// Badge of the folder icon
  ///
  /// In en, this message translates to:
  /// **'Another session of this folder is waiting for you'**
  String get folderPanelWaitingElsewhere;

  /// Detaches a session from the app
  ///
  /// In en, this message translates to:
  /// **'Close in the app'**
  String get sessionCloseInApp;

  /// What closing in the app means
  ///
  /// In en, this message translates to:
  /// **'It keeps running; it only leaves this list. Open it again from the folder.'**
  String get sessionCloseInAppNote;

  /// The folder is gone
  ///
  /// In en, this message translates to:
  /// **'That folder is no longer there.'**
  String get workspaceErrorNotFound;

  /// A file where a folder was asked
  ///
  /// In en, this message translates to:
  /// **'That is a file, not a folder.'**
  String get workspaceErrorNotADirectory;

  /// The backend may not read the folder
  ///
  /// In en, this message translates to:
  /// **'This computer cannot read {path}.'**
  String workspaceErrorDirectoryUnreadable(String path);

  /// Why New session is off
  ///
  /// In en, this message translates to:
  /// **'Waiting for the connection to start a session.'**
  String get folderNewSessionOffline;

  /// The server answered FILE_NOT_FOUND
  ///
  /// In en, this message translates to:
  /// **'{path} is not in the folder any more.'**
  String filesErrorNotFound(String path);

  /// The server refused the path itself
  ///
  /// In en, this message translates to:
  /// **'That is not a usable path inside the open folder.'**
  String get filesErrorInvalidPath;

  /// The server answered FILE_NOT_A_FILE
  ///
  /// In en, this message translates to:
  /// **'{path} is not a file.'**
  String filesErrorNotAFile(String path);

  /// The server answered RANGE_NOT_SATISFIABLE
  ///
  /// In en, this message translates to:
  /// **'That part of {path} is past its end — the file changed, or is shorter.'**
  String filesErrorRangeNotSatisfiable(String path);

  /// The server answered FILE_TOO_LARGE; limit is already formatted
  ///
  /// In en, this message translates to:
  /// **'{path} is too large to open on the phone ({limit} at most).'**
  String filesErrorTooLarge(String path, String limit);

  /// The server answered FILE_NOT_TEXT
  ///
  /// In en, this message translates to:
  /// **'{path} is not text the phone can show.'**
  String filesErrorNotText(String path);

  /// The server answered FILE_ACCESS_DENIED
  ///
  /// In en, this message translates to:
  /// **'This machine does not let remote-claude read {path}. Check its permissions.'**
  String filesErrorAccessDenied(String path);

  /// Tooltip of the bar button that opens the files panel
  ///
  /// In en, this message translates to:
  /// **'Files of the folder'**
  String get filesPanelOpen;

  /// Heading of the files panel
  ///
  /// In en, this message translates to:
  /// **'Files'**
  String get filesPanelTitle;

  /// Tooltip of the ⋮ menu of the files panel
  ///
  /// In en, this message translates to:
  /// **'File options'**
  String get filesPanelMenu;

  /// Menu item that shows .git and the other hidden names
  ///
  /// In en, this message translates to:
  /// **'Show hidden files'**
  String get filesPanelShowHidden;

  /// Menu item that reads the level again
  ///
  /// In en, this message translates to:
  /// **'Refresh'**
  String get filesPanelRefresh;

  /// What the '..' row says to a screen reader
  ///
  /// In en, this message translates to:
  /// **'Up one level'**
  String get filesPanelUp;

  /// A level with nothing to show
  ///
  /// In en, this message translates to:
  /// **'This folder is empty.'**
  String get filesPanelEmpty;

  /// The level is being read
  ///
  /// In en, this message translates to:
  /// **'Reading the folder…'**
  String get filesPanelLoading;

  /// The server listed only part of the level
  ///
  /// In en, this message translates to:
  /// **'Showing the first {count} items of this folder.'**
  String filesPanelTruncated(String count);

  /// Why a link outside the folder does not open
  ///
  /// In en, this message translates to:
  /// **'A link that leads outside the open folder. It is never opened from here.'**
  String get filesPanelOutsideLink;

  /// Why a broken link does not open
  ///
  /// In en, this message translates to:
  /// **'A broken link: what it leads to is not there.'**
  String get filesPanelBrokenLink;

  /// Why an entry whose name is not UTF-8 does not open
  ///
  /// In en, this message translates to:
  /// **'Its name cannot be read, so it is not opened from here.'**
  String get filesPanelUnreadableName;

  /// Why a FIFO, socket or device does not open
  ///
  /// In en, this message translates to:
  /// **'This is not a file that can be opened.'**
  String get filesPanelNotAFile;

  /// The device is still pending: what to do
  ///
  /// In en, this message translates to:
  /// **'Approve this phone in the browser to read the folder\'s files, then refresh.'**
  String get filesPanelDevicePending;

  /// The device was revoked
  ///
  /// In en, this message translates to:
  /// **'This phone was revoked, so it no longer reads the folder\'s files.'**
  String get filesPanelDeviceRevoked;

  /// The level is gone: back to the root
  ///
  /// In en, this message translates to:
  /// **'Back to the folder'**
  String get filesPanelBackToRoot;

  /// Copies the path relative to the folder
  ///
  /// In en, this message translates to:
  /// **'Copy path'**
  String get filesEntryCopyPath;

  /// Said once the path is on the clipboard
  ///
  /// In en, this message translates to:
  /// **'Path copied'**
  String get filesEntryPathCopied;

  /// Tooltip of the ⋯ of the viewer
  ///
  /// In en, this message translates to:
  /// **'File options'**
  String get fileViewerMenu;

  /// Menu item that wraps long lines, for every file
  ///
  /// In en, this message translates to:
  /// **'Word wrap'**
  String get fileViewerWrap;

  /// Copies the whole file
  ///
  /// In en, this message translates to:
  /// **'Copy all'**
  String get fileViewerCopyAll;

  /// Said once the file is on the clipboard
  ///
  /// In en, this message translates to:
  /// **'Copied'**
  String get fileViewerCopied;

  /// The file is being read
  ///
  /// In en, this message translates to:
  /// **'Opening the file…'**
  String get fileViewerLoading;

  /// The file is past the light-mode line
  ///
  /// In en, this message translates to:
  /// **'A large file ({size}): it may take a moment to scroll.'**
  String fileViewerLarge(String size);

  /// A file of zero bytes
  ///
  /// In en, this message translates to:
  /// **'This file is empty.'**
  String get fileViewerEmpty;

  /// A read brought another version
  ///
  /// In en, this message translates to:
  /// **'The file changed on disk — this is the new version.'**
  String get fileViewerChanged;

  /// A line cut with the wrap off
  ///
  /// In en, this message translates to:
  /// **'… {count} more characters — turn on word wrap to read the whole line'**
  String fileViewerLineCut(String count);

  /// A binary, or a type the phone does not show
  ///
  /// In en, this message translates to:
  /// **'This file has no preview on the phone.'**
  String get fileViewerNoPreview;

  /// FILE_NOT_TEXT for an encoding
  ///
  /// In en, this message translates to:
  /// **'The encoding of this file was not recognized, so it is not shown.'**
  String get fileViewerEncoding;

  /// FILE_TOO_LARGE
  ///
  /// In en, this message translates to:
  /// **'This file is too large to open on the phone ({size}).'**
  String fileViewerTooLarge(String size);

  /// FILE_NOT_FOUND
  ///
  /// In en, this message translates to:
  /// **'This file is not in the folder any more.'**
  String get fileViewerNotFound;

  /// FILE_ACCESS_DENIED and the folder refusals
  ///
  /// In en, this message translates to:
  /// **'Access to this file was denied.'**
  String get fileViewerDenied;

  /// Leaves the viewer of a file that is gone
  ///
  /// In en, this message translates to:
  /// **'Back'**
  String get fileViewerBack;

  /// A question waits in the session the viewer was opened from; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{{agent} is waiting for your answer} other{{agent} is waiting for {count} answers}}'**
  String fileViewerAgentWaiting(String agent, int count);

  /// Goes to the card of the question
  ///
  /// In en, this message translates to:
  /// **'Back to the session'**
  String get fileViewerBackToSession;

  /// Goes to the folder screen the file viewer was opened under, bypassing the file tree (S-104)
  ///
  /// In en, this message translates to:
  /// **'Back to the sessions list'**
  String get fileViewerBackToSessions;

  /// What a screen reader says of an image of the folder
  ///
  /// In en, this message translates to:
  /// **'Image {name}'**
  String fileViewerImage(String name);

  /// Switches a markdown file back to its preview
  ///
  /// In en, this message translates to:
  /// **'Show the preview'**
  String get markdownPreview;

  /// Switches a markdown file to its source
  ///
  /// In en, this message translates to:
  /// **'Show the source'**
  String get markdownSource;

  /// A remote image is never loaded; its name and address stand in its place
  ///
  /// In en, this message translates to:
  /// **'Remote image, not loaded: {name}'**
  String markdownRemoteImage(String name);

  /// A relative link that climbs out of the folder
  ///
  /// In en, this message translates to:
  /// **'That link leads outside the open folder, so it is not opened.'**
  String get markdownLinkOutside;

  /// Asked before an http, https or mailto link leaves the app
  ///
  /// In en, this message translates to:
  /// **'Open this address outside the app?'**
  String get markdownLinkConfirm;

  /// Confirms leaving the app for the address
  ///
  /// In en, this message translates to:
  /// **'Open'**
  String get markdownLinkOpen;

  /// A javascript:, file:, data: or unknown link
  ///
  /// In en, this message translates to:
  /// **'This kind of link is not opened from here.'**
  String get markdownLinkRefused;

  /// Copies a code block of a markdown preview or message
  ///
  /// In en, this message translates to:
  /// **'Copy the code'**
  String get codeCopy;

  /// Announced once the code block was copied
  ///
  /// In en, this message translates to:
  /// **'Code copied'**
  String get codeCopied;

  /// What a drawn Mermaid diagram is called
  ///
  /// In en, this message translates to:
  /// **'Diagram'**
  String get diagramLabel;

  /// A diagram is being drawn
  ///
  /// In en, this message translates to:
  /// **'Drawing the diagram…'**
  String get diagramDrawing;

  /// Mermaid refused the code, saying the line
  ///
  /// In en, this message translates to:
  /// **'This diagram has an error on line {line}, so it is shown as code.'**
  String diagramInvalidLine(int line);

  /// Mermaid refused the code
  ///
  /// In en, this message translates to:
  /// **'This diagram has an error, so it is shown as code.'**
  String get diagramInvalid;

  /// The code is past the ceiling
  ///
  /// In en, this message translates to:
  /// **'This diagram is too large to draw — {size} characters, past the limit of {limit} — so it is shown as code.'**
  String diagramTooLarge(String size, String limit);

  /// The engine took too long, or did not start
  ///
  /// In en, this message translates to:
  /// **'The diagram could not be drawn, so it is shown as code.'**
  String get diagramUnavailable;

  /// Where in the PDF the person is
  ///
  /// In en, this message translates to:
  /// **'Page {page} of {count}'**
  String pdfPageOf(int page, int count);

  /// Opens the question of a page number, and goes there
  ///
  /// In en, this message translates to:
  /// **'Go to page'**
  String get pdfGoTo;

  /// The page typed is not one of the document
  ///
  /// In en, this message translates to:
  /// **'Type a page from 1 to {count}.'**
  String pdfGoToInvalid(int count);

  /// Heading of the sheet that asks for the password
  ///
  /// In en, this message translates to:
  /// **'This PDF is protected by a password'**
  String get pdfPasswordTitle;

  /// The field of the password of a PDF
  ///
  /// In en, this message translates to:
  /// **'Password'**
  String get pdfPasswordField;

  /// The password typed is not the document's
  ///
  /// In en, this message translates to:
  /// **'That password does not open this PDF. Try again.'**
  String get pdfPasswordWrong;

  /// Opens the PDF with the password typed
  ///
  /// In en, this message translates to:
  /// **'Open'**
  String get pdfUnlock;

  /// The sheet of the password was cancelled
  ///
  /// In en, this message translates to:
  /// **'This PDF is protected by a password.'**
  String get pdfProtected;

  /// Opens the sheet of the password again
  ///
  /// In en, this message translates to:
  /// **'Enter the password'**
  String get pdfEnterPassword;

  /// PDFium refused the bytes
  ///
  /// In en, this message translates to:
  /// **'This PDF could not be read — it may be damaged.'**
  String get pdfCorrupt;

  /// Downloads a file of the folder to where the person chooses
  ///
  /// In en, this message translates to:
  /// **'Download'**
  String get filesDownload;

  /// A download on its way, in the strip
  ///
  /// In en, this message translates to:
  /// **'Downloading {name}'**
  String filesDownloading(String name);

  /// Stops a download on its way
  ///
  /// In en, this message translates to:
  /// **'Cancel the download'**
  String get filesDownloadCancel;

  /// The file was saved where the person chose
  ///
  /// In en, this message translates to:
  /// **'{name} downloaded.'**
  String filesDownloaded(String name);

  /// The file is larger than the server sends; limit is already formatted
  ///
  /// In en, this message translates to:
  /// **'{path} passes the download limit of {limit}, so it was not downloaded.'**
  String filesDownloadTooLarge(String path, String limit);

  /// The server or the network refused the download; reason is the translated refusal
  ///
  /// In en, this message translates to:
  /// **'{name} was not downloaded. {reason}'**
  String filesDownloadRefused(String name, String reason);

  /// The bytes arrived, and the system refused to save them there
  ///
  /// In en, this message translates to:
  /// **'The phone could not save {name} where you chose.'**
  String filesDownloadNotSaved(String name);

  /// The server answered FILE_CHANGED: the rest of a download was asked of a version that is gone
  ///
  /// In en, this message translates to:
  /// **'{path} changed while it was coming. Try again.'**
  String filesErrorChanged(String path);

  /// Title of the audit trail screen, for one kind of call
  ///
  /// In en, this message translates to:
  /// **'Trail of {kind}'**
  String auditTrailTitle(String kind);

  /// While the first page of the trail loads
  ///
  /// In en, this message translates to:
  /// **'Loading the trail…'**
  String get auditTrailLoading;

  /// No entry in the trail for this session and kind
  ///
  /// In en, this message translates to:
  /// **'Nothing recorded yet'**
  String get auditTrailEmptyTitle;

  /// What an empty trail means
  ///
  /// In en, this message translates to:
  /// **'No call of this kind, in this session, is in the trail.'**
  String get auditTrailEmptyDescription;

  /// Reads the next page of the trail
  ///
  /// In en, this message translates to:
  /// **'Load older entries'**
  String get auditTrailLoadMore;

  /// A later page of the trail is being read
  ///
  /// In en, this message translates to:
  /// **'Loading more…'**
  String get auditTrailLoadingMore;

  /// An entry with nothing to decide
  ///
  /// In en, this message translates to:
  /// **'Recorded'**
  String get auditDecisionRecorded;

  /// A request the trail says was allowed
  ///
  /// In en, this message translates to:
  /// **'Allowed'**
  String get auditDecisionAllowed;

  /// A request the trail says was denied
  ///
  /// In en, this message translates to:
  /// **'Denied'**
  String get auditDecisionDenied;

  /// Nobody answered; the server decided on its own
  ///
  /// In en, this message translates to:
  /// **'Decided automatically'**
  String get auditResolvedAuto;

  /// A rule the person granted earlier answered
  ///
  /// In en, this message translates to:
  /// **'Decided by a rule'**
  String get auditResolvedByRule;

  /// A person answered, with no further detail
  ///
  /// In en, this message translates to:
  /// **'Decided by someone'**
  String get auditResolvedByPerson;

  /// Who decided, as the server said it
  ///
  /// In en, this message translates to:
  /// **'Decided by {who}'**
  String auditResolvedByNamed(String who);

  /// Where the answer came from, as the server said it
  ///
  /// In en, this message translates to:
  /// **'From {place}'**
  String auditResolvedFrom(String place);

  /// Who decided and from where, both as the server said them
  ///
  /// In en, this message translates to:
  /// **'Decided by {who}, from {place}'**
  String auditResolvedByNamedFrom(String who, String place);

  /// Tooltip of the button that opens the engine's own screen; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent}'**
  String agentScreenOpen(String agent);

  /// Title of the engine's own screen; {agent} is the display name of the engine
  ///
  /// In en, this message translates to:
  /// **'{agent}'**
  String agentScreenTitle(String agent);

  /// This build's engine registered nothing to show
  ///
  /// In en, this message translates to:
  /// **'Nothing here yet'**
  String get agentScreenEmptyTitle;

  /// This build's engine registered nothing to show
  ///
  /// In en, this message translates to:
  /// **'This installation has nothing of its own to show here.'**
  String get agentScreenEmptyBody;

  /// Title of the Claude usage screen
  ///
  /// In en, this message translates to:
  /// **'Usage'**
  String get enginesClaudeUsageTitle;

  /// Loading label of the Claude usage screen
  ///
  /// In en, this message translates to:
  /// **'Reading the account\'s usage'**
  String get enginesClaudeUsageLoading;

  /// No rate-limit window has been observed yet
  ///
  /// In en, this message translates to:
  /// **'No reading yet'**
  String get enginesClaudeUsageEmptyTitle;

  /// No rate-limit window has been observed yet
  ///
  /// In en, this message translates to:
  /// **'This backend has not seen a rate-limit reading since it started. Open a session, and the windows appear here once the CLI reports one.'**
  String get enginesClaudeUsageEmptyBody;

  /// A rate-limit window well under its limit
  ///
  /// In en, this message translates to:
  /// **'OK'**
  String get enginesClaudeUsageStatusAllowed;

  /// A rate-limit window close to its limit
  ///
  /// In en, this message translates to:
  /// **'Near the limit'**
  String get enginesClaudeUsageStatusAllowedWarning;

  /// A rate-limit window at or over its limit
  ///
  /// In en, this message translates to:
  /// **'At the limit'**
  String get enginesClaudeUsageStatusRejected;

  /// A rate-limit window with no utilization reported yet
  ///
  /// In en, this message translates to:
  /// **'no reading'**
  String get enginesClaudeUsageNoReading;

  /// When a rate-limit window resets; {when} is an already-formatted date and time
  ///
  /// In en, this message translates to:
  /// **'Resets {when}'**
  String enginesClaudeUsageResetsAt(String when);

  /// When a rate-limit window was last observed; {when} is an already-formatted date and time
  ///
  /// In en, this message translates to:
  /// **'Seen {when}'**
  String enginesClaudeUsageSeenAt(String when);

  /// The 5-hour rate-limit window
  ///
  /// In en, this message translates to:
  /// **'Session (5 h)'**
  String get enginesClaudeUsageWindowFiveHour;

  /// The 7-day rate-limit window
  ///
  /// In en, this message translates to:
  /// **'Weekly (7 days)'**
  String get enginesClaudeUsageWindowSevenDay;

  /// The 7-day, Opus-only rate-limit window
  ///
  /// In en, this message translates to:
  /// **'Weekly — Opus'**
  String get enginesClaudeUsageWindowSevenDayOpus;

  /// The 7-day, Sonnet-only rate-limit window
  ///
  /// In en, this message translates to:
  /// **'Weekly — Sonnet'**
  String get enginesClaudeUsageWindowSevenDaySonnet;

  /// The 7-day rate-limit window that already includes overage
  ///
  /// In en, this message translates to:
  /// **'Weekly — overage included'**
  String get enginesClaudeUsageWindowSevenDayOverageIncluded;

  /// The 7-day, connected-apps rate-limit window
  ///
  /// In en, this message translates to:
  /// **'Weekly — connected apps'**
  String get enginesClaudeUsageWindowSevenDayOauthApps;

  /// The overage rate-limit window
  ///
  /// In en, this message translates to:
  /// **'Overage'**
  String get enginesClaudeUsageWindowOverage;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Copy the trace id'**
  String get commonErrorCopyTrace;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'See in the logs'**
  String get commonErrorSeeInLogs;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Trace id copied.'**
  String get commonErrorTraceCopied;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The list of allowed folders reads, and its {roots} folders exist.'**
  String diagnosticsCheckAllowlist(String roots);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The audit trail is kept within its retention window.'**
  String get diagnosticsCheckAudit;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The last cut of the audit trail to its retention window failed.'**
  String get diagnosticsCheckAuditFailed;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The retention job of the audit trail is off: only pnpm db purge cuts it back.'**
  String get diagnosticsCheckAuditOff;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The audit trail has not been cut back since the backend started. That runs a minute after the start, then on its schedule.'**
  String get diagnosticsCheckAuditPending;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The backend reaches its database.'**
  String get diagnosticsCheckDatabase;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{freeMegabytes} MB free where the backend keeps its files.'**
  String diagnosticsCheckDisk(String freeMegabytes);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{agent} {version} is installed and signed in.'**
  String diagnosticsCheckEngine(String agent, String version);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{agent} {version} is installed. Whether it is signed in is known once a session, or the connection test, asks it.'**
  String diagnosticsCheckEngineLoginUnknown(String agent, String version);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{agent} is unavailable on this installation.'**
  String diagnosticsCheckEngineUnavailable(String agent);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{connections} connections open to the backend.'**
  String diagnosticsCheckGateway(String connections);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Whether the file of allowed folders reads, and whether each folder still exists. A folder that disappeared cannot be opened. Failing: fix the file (RC_WORKSPACE_ALLOWLIST_FILE). Warning: create the folder, or take it out of the file. Only your own folders are named to you.'**
  String get diagnosticsCheckHelpAllowlist;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Whether the audit trail is being cut back to its retention window. A failure is a warning: whoever operates finds it in the logs.'**
  String get diagnosticsCheckHelpAudit;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Whether the backend reaches PostgreSQL. Without it nothing is saved and nobody signs in to a device. Failing: start the database, check DATABASE_URL, then check again.'**
  String get diagnosticsCheckHelpDatabase;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The free space where the backend keeps its files — the snapshots that make an undo possible. Low: saving a file or undoing a change may fail; free space on that disk.'**
  String get diagnosticsCheckHelpDisk;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'For each agent this installation drives: whether it is installed and runs, its version, and whether it is signed in. Failing: the item says how to install it or sign in to it, on the machine.'**
  String get diagnosticsCheckHelpEngine;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'How many live connections — browsers and phones — the backend has open. Only informative.'**
  String get diagnosticsCheckHelpGateway;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Whether the backend reaches the sign-in provider. Without it, a new sign-in and a renewal fail. Failing: make sure the provider runs and is reachable from the machine (OIDC_ISSUER).'**
  String get diagnosticsCheckHelpIdentity;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'How much of the backend’s log is kept in memory for the Logs screen, and whether old lines leave too fast. Warning: raise RC_LOG_BUFFER_BYTES, or put the level of the log back.'**
  String get diagnosticsCheckHelpLogBuffer;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The level the backend logs at, against the configured one. A raised level stays until somebody puts it back or the backend restarts; past the threshold it becomes a warning — put it back from the Logs screen if nobody is investigating.'**
  String get diagnosticsCheckHelpLogLevel;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Whether the database has exactly the changes this backend knows. Missing ones: restart the backend, which applies them as it starts. Changes it does not know: the database is newer than the backend — update the backend.'**
  String get diagnosticsCheckHelpMigrations;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Whether the backend runs well: its version, Node’s, how long it has been up, its memory and how late its event loop answers. It matters because everything else waits on it. Warning: it is slow or nearly out of memory — close sessions you no longer need, and restart it if it stays that way.'**
  String get diagnosticsCheckHelpProcess;

  /// Plan 37, F1 — the mail check of the health report
  ///
  /// In en, this message translates to:
  /// **'Whether the SMTP server workflows mail through is set, and its password file reads. This check never connects to the server; the test mail in Settings does.'**
  String get diagnosticsCheckHelpMail;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Whether the credential that sends notifications to phones is configured. Without it, a phone is not told that a session waits for an approval; everything else works.'**
  String get diagnosticsCheckHelpPush;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'How many sessions run, against the most this machine holds — a number that comes from its memory. At the limit, a new session is refused: close one you no longer need.'**
  String get diagnosticsCheckHelpSessions;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'How many terminals are open, against the most this installation allows. Absent when the terminal is off.'**
  String get diagnosticsCheckHelpTerminals;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'How many folders are being watched for changes on disk, for the explorers that are open. Only informative.'**
  String get diagnosticsCheckHelpWatchers;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The sign-in provider answers.'**
  String get diagnosticsCheckIdentity;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The memory of the backend’s log holds the last {minutes} minutes.'**
  String diagnosticsCheckLogBuffer(String minutes);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{failures} lines could not be kept in the memory of the log. The backend’s own output still has them.'**
  String diagnosticsCheckLogBufferFailures(String failures);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The backend keeps no log in memory: RC_LOG_BUFFER_BYTES is 0.'**
  String get diagnosticsCheckLogBufferOff;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The backend logs at its configured level, {level}.'**
  String diagnosticsCheckLogLevel(String level);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The backend logs at {level}, above its configured {configured}, for {minutes} minutes.'**
  String diagnosticsCheckLogLevelRaised(String level, String configured, String minutes);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The database has every change this backend knows ({count}).'**
  String diagnosticsCheckMigrations(String count);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The backend is running — version {version}, on Node {node}.'**
  String diagnosticsCheckProcess(String version, String node);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The backend is under strain: its event loop answers late, or its memory is nearly full.'**
  String get diagnosticsCheckProcessStrained;

  /// Plan 37, F1 — the mail check of the health report
  ///
  /// In en, this message translates to:
  /// **'Mail is not set up: workflows cannot send mail. Everything else works.'**
  String get diagnosticsCheckMailOff;

  /// Plan 37, F1 — the mail check of the health report
  ///
  /// In en, this message translates to:
  /// **'Mail is configured, and its password file reads.'**
  String get diagnosticsCheckMail;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Notifications to phones are configured.'**
  String get diagnosticsCheckPush;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{live} of {limit} sessions in use.'**
  String diagnosticsCheckSessions(String live, String limit);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{count} of {limit} terminals open.'**
  String diagnosticsCheckTerminals(String count, String limit);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Every terminal this installation allows is open ({limit}).'**
  String diagnosticsCheckTerminalsAtLimit(String limit);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Allowed folders'**
  String get diagnosticsCheckTitleAllowlist;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Audit trail retention'**
  String get diagnosticsCheckTitleAudit;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Database'**
  String get diagnosticsCheckTitleDatabase;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Disk space'**
  String get diagnosticsCheckTitleDisk;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{agent}'**
  String diagnosticsCheckTitleEngine(String agent);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Live connections'**
  String get diagnosticsCheckTitleGateway;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Sign-in provider'**
  String get diagnosticsCheckTitleIdentity;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Memory of the log'**
  String get diagnosticsCheckTitleLogBuffer;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Level of the log'**
  String get diagnosticsCheckTitleLogLevel;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Database changes'**
  String get diagnosticsCheckTitleMigrations;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The backend process'**
  String get diagnosticsCheckTitleProcess;

  /// Plan 37, F1 — the mail check of the health report
  ///
  /// In en, this message translates to:
  /// **'Mail'**
  String get diagnosticsCheckTitleMail;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Phone notifications'**
  String get diagnosticsCheckTitlePush;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Sessions'**
  String get diagnosticsCheckTitleSessions;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Terminals'**
  String get diagnosticsCheckTitleTerminals;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Check {id}'**
  String diagnosticsCheckTitleUnknown(String id);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Watched folders'**
  String get diagnosticsCheckTitleWatchers;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{count} folders watched for changes.'**
  String diagnosticsCheckWatchers(String count);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'App version'**
  String get diagnosticsDeviceAppVersion;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Backend version'**
  String get diagnosticsDeviceBackendVersion;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Server clock'**
  String get diagnosticsDeviceClock;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{ms} ms from this phone’s'**
  String diagnosticsDeviceClockOffset(String ms);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Connected since'**
  String get diagnosticsDeviceConnectedSince;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Language'**
  String get diagnosticsDeviceLanguage;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Last replay with a hole'**
  String get diagnosticsDeviceLastGap;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Limits the server announced'**
  String get diagnosticsDeviceLimits;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{frames} frames a second · {sessions} sessions · {bytes} bytes a frame · replay of {replay}'**
  String diagnosticsDeviceLimitsValue(String frames, String sessions, String bytes, String replay);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'never'**
  String get diagnosticsDeviceNever;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'not announced yet'**
  String get diagnosticsDeviceNotAnnounced;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Diagnostics of this phone — its own debug'**
  String get diagnosticsDeviceOpenDiagnostics;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Protocol'**
  String get diagnosticsDeviceProtocol;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'What this side knows of itself and of its connection — read it to whoever helps you.'**
  String get diagnosticsDevicePurpose;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Reconnections'**
  String get diagnosticsDeviceReconnections;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Connection state'**
  String get diagnosticsDeviceStatus;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'This phone'**
  String get diagnosticsDeviceTitle;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'not known yet'**
  String get diagnosticsDeviceUnknown;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The log is being followed by too many screens right now ({limit} at most). The list stays readable, but it will not update by itself.'**
  String diagnosticsErrorFollowLimit(String limit);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'This position in the log could not be read. Reload the logs.'**
  String get diagnosticsErrorInvalidCursor;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Only whoever operates this installation can do this. Operators are declared in the backend’s configuration.'**
  String get diagnosticsErrorOperatorRequired;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The audit trail is unavailable, so this was not done. Try again in a moment.'**
  String get diagnosticsErrorTrailUnavailable;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Fix the file of allowed folders (RC_WORKSPACE_ALLOWLIST_FILE), then check again.'**
  String get diagnosticsFixAllowlistInvalid;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Create the folder, or take it out of the file of allowed folders.'**
  String get diagnosticsFixAllowlistRootMissing;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Check again. Whoever operates the installation finds the error in the logs.'**
  String get diagnosticsFixCheckCrashed;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Check again. If it keeps running out of time, whoever operates the installation finds it in the logs.'**
  String get diagnosticsFixCheckTimeout;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Make sure PostgreSQL is running and that DATABASE_URL points to it, then check again.'**
  String get diagnosticsFixDatabaseUnreachable;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Free space on that disk. Saving a file or undoing a change may fail until then.'**
  String get diagnosticsFixDiskLow;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Make sure the sign-in provider is running and reachable from this machine (OIDC_ISSUER).'**
  String get diagnosticsFixIdentityUnreachable;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Raise RC_LOG_BUFFER_BYTES, or put the backend’s level back to the configured one.'**
  String get diagnosticsFixLogBufferEvicting;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'If nobody is investigating anything, put the level back from the Logs screen. It also goes back when the backend restarts.'**
  String get diagnosticsFixLogLevelElevated;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Update the backend to the version that wrote those changes.'**
  String get diagnosticsFixMigrationsAhead;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Restart the backend: it applies what is missing as it starts.'**
  String get diagnosticsFixMigrationsPending;

  /// Plan 37, F1 — the mail check of the health report
  ///
  /// In en, this message translates to:
  /// **'Put the password in the file RC_MAIL_SMTP_PASSWORD_FILE names, readable by the backend. Every mail fails until it reads.'**
  String get diagnosticsFixMailPasswordUnreadable;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Set the push credential (RC_PUSH_CREDENTIALS_FILE) and restart the backend. Everything else works without it.'**
  String get diagnosticsFixPushUnconfigured;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Close a session you no longer need. The ceiling comes from the memory of the machine.'**
  String get diagnosticsFixSessionsAtLimit;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'All is well'**
  String get diagnosticsHealthAllWell;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Access'**
  String get diagnosticsHealthCategoryAccess;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Database'**
  String get diagnosticsHealthCategoryDatabase;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Phone'**
  String get diagnosticsHealthCategoryMobile;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Resources'**
  String get diagnosticsHealthCategoryResources;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Server'**
  String get diagnosticsHealthCategoryServer;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Check again'**
  String get diagnosticsHealthCheckAgain;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Checked at {time}'**
  String diagnosticsHealthCheckedAt(String time);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Checked at {time} — the backend keeps a check for 30 seconds'**
  String diagnosticsHealthCheckedAtCached(String time);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Checking…'**
  String get diagnosticsHealthChecking;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Check only “{name}” again'**
  String diagnosticsHealthCheckOne(String name);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Help of the health screen'**
  String get diagnosticsHealthHelpOpen;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Checking the installation'**
  String get diagnosticsHealthLoading;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'This version of the app cannot show what this check says. Its id and its state are above.'**
  String get diagnosticsHealthNoText;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Not checked yet'**
  String get diagnosticsHealthNotYet;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Problems found: {count}'**
  String diagnosticsHealthProblems(String count);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Whether the installation is well — and whether this browser reaches it, and how fast.'**
  String get diagnosticsHealthPurpose;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Checked too often. Try again in {seconds} seconds.'**
  String diagnosticsHealthRateLimited(String seconds);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'See this check in the logs'**
  String get diagnosticsHealthSeeLogs;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Failing'**
  String get diagnosticsHealthStatusFail;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'OK'**
  String get diagnosticsHealthStatusOk;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Not checked'**
  String get diagnosticsHealthStatusSkipped;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'No answer'**
  String get diagnosticsHealthStatusTimeout;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Unknown'**
  String get diagnosticsHealthStatusUnknown;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Warning'**
  String get diagnosticsHealthStatusWarn;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Summary of the health'**
  String get diagnosticsHealthSummaryLabel;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Health'**
  String get diagnosticsHealthTitle;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The backend does not answer. This screen keeps trying on its own, waiting a little longer each time.'**
  String get diagnosticsHealthUnreachable;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The backend does not answer. Below is the last check that came, at {time}; this screen keeps trying on its own, waiting a little longer each time.'**
  String diagnosticsHealthUnreachableLast(String time);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'What to do:'**
  String get diagnosticsHealthWhatToDo;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Each agent'**
  String get diagnosticsHelpAnyAgent;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The versions of this app and of the backend, the protocol, since when the connection is up and how many times it came back, the last replay that came with a hole, the limits the server announced and how far its clock is from this phone’s. “Diagnostics of this phone” is where this app’s own debug is switched on — it goes back to the build’s level when you leave that screen.'**
  String get diagnosticsHelpDeviceBody;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'This phone'**
  String get diagnosticsHelpDeviceHeading;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'This screen checks the installation that is running. To check a development environment — Node, pnpm, Docker, the tools — run pnpm doctor in a terminal of the repository.'**
  String get diagnosticsHelpDoctorBody;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The development environment'**
  String get diagnosticsHelpDoctorHeading;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Nothing here reads your conversations or files. Somebody who does not operate the installation does not see what reveals the machine — other people’s folders, the process, other people’s sessions, the sign-in provider’s details. A round trip is counted on the server, and nothing else is kept.'**
  String get diagnosticsHelpNotRecorded;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'What this screen does not see'**
  String get diagnosticsHelpNotRecordedHeading;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Whoever operates the installation (RC_OPERATOR_SUBS) also sees the details that reveal the machine, “see this check in the logs” with the lines of the run, the end-to-end test of an agent, and the backend’s last warnings in the report.'**
  String get diagnosticsHelpOperatorBody;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'What whoever operates sees more'**
  String get diagnosticsHelpOperatorHeading;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The public GET /health is for the scripts that start the backend: it says only whether it is up and reaches its database, to anybody, with no sign-in. This screen is the detailed report, for whoever is signed in, filtered by role — it never becomes public.'**
  String get diagnosticsHelpPublicBody;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'This screen and GET /health'**
  String get diagnosticsHelpPublicHeading;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'“Share as text” hands the versions and every check to the system’s share sheet as markdown; “Share as JSON” hands the same as a file. Secrets are removed by their shape before anything leaves the phone, a folder that is not yours never reached it, and the backend’s log lines go only in the report of whoever operates the installation.'**
  String get diagnosticsHelpReportBodyApp;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The diagnostic report'**
  String get diagnosticsHelpReportHeading;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Each check is OK, Warning (works, but asks for attention), Failing (does not work), No answer (did not answer in time), Not checked or Unknown. The summary counts warnings and failures, and the items with a problem come first, with the explanation and what to do. The screen checks again every minute while it is on screen; when the backend does not answer, it says so, keeps the last check that came, and tries again a little later each time.'**
  String get diagnosticsHelpStates;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'What each state means'**
  String get diagnosticsHelpStatesHeading;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Whether the installation is well now, item by item — the backend, the database, each agent, access, phones and resources —, and what to do when an item is not. Below the checks: the round trip through every layer, this browser and its connection, and a report to attach to a request for help.'**
  String get diagnosticsHelpWhat;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Every module'**
  String get diagnosticsLogsAllModules;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Every operation'**
  String get diagnosticsLogsAllOps;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Any level'**
  String get diagnosticsLogsAnyLevel;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Apply'**
  String get diagnosticsLogsApplyFilters;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The backend’s level'**
  String get diagnosticsLogsBackendLevel;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'This view keeps the last {count} lines; “Older lines” reads them back.'**
  String diagnosticsLogsCapped(String count);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Session {value}'**
  String diagnosticsLogsChipSession(String value);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Trace {value}'**
  String diagnosticsLogsChipTrace(String value);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'User {value}'**
  String diagnosticsLogsChipUser(String value);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Clear filters'**
  String get diagnosticsLogsClearFilters;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Copy the value of {path}'**
  String diagnosticsLogsCopyValue(String path);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'This installation keeps no line in memory: RC_LOG_BUFFER_BYTES is 0. The backend’s output still has every line; set it above 0 and restart to read them here.'**
  String get diagnosticsLogsDisabledBody;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The buffer of lines is off in this installation'**
  String get diagnosticsLogsDisabledTitle;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{at} — the buffer was switched off; nothing more arrives'**
  String diagnosticsLogsDividerDisabled(String at);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{at} — lines that left the buffer before they could be sent: {count}'**
  String diagnosticsLogsDividerGap(String at, String count);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{at} — the backend started again; the lines before it are only in its own output'**
  String diagnosticsLogsDividerRestarted(String at);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{ms} ms'**
  String diagnosticsLogsDuration(String ms);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Widen the period, take a filter out — or raise the backend’s level to debug: what it does not log is never here.'**
  String get diagnosticsLogsEmptyBody;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'No line matches this view'**
  String get diagnosticsLogsEmptyTitle;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Every operation of {agent}'**
  String diagnosticsLogsEngineOps(String agent);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Lines that left for lack of room: {count}'**
  String diagnosticsLogsEvicted(String count);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Export'**
  String get diagnosticsLogsExport;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{value} ({count})'**
  String diagnosticsLogsFacetOption(String value, String count);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Filters'**
  String get diagnosticsLogsFilters;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Follow live'**
  String get diagnosticsLogsFollow;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Stop following'**
  String get diagnosticsLogsFollowOff;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The lines here are kept in the backend’s memory since it last started, up to a ceiling: when it is full, the oldest leave first — an error is kept longer than a debug line. A restart empties it. The durable record is the backend’s own output, wherever the installation keeps it. A line longer than the ceiling per line is cut, and one that is not JSON is kept as text.'**
  String get diagnosticsLogsHelpBufferBody;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'What is kept, and for how long'**
  String get diagnosticsLogsHelpBufferHeading;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'This screen shows only the backend’s lines. The log of this browser and of the app stays in each of them, in their own console. What ties the two sides together is the trace id: an error shows it, and here it finds the backend’s side of the same click.'**
  String get diagnosticsLogsHelpClientsBody;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Why the web and the app are not here'**
  String get diagnosticsLogsHelpClientsHeading;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'This screen shows the backend’s log, never this app’s. The log of this app stays on this phone; its debug is switched on in “Diagnostics of this phone”, reached from “This phone” on the Health screen, and goes back to the build’s level when you leave it.'**
  String get diagnosticsLogsHelpDeviceBody;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'This phone’s debug'**
  String get diagnosticsLogsHelpDeviceHeading;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'“Export” downloads the lines of this view as JSON lines — the same file, the same redaction and the same entry in the audit trail as on the web — and opens the system’s share sheet. There is no link to copy in the app: a view of the app has no address another device could open.'**
  String get diagnosticsLogsHelpExportBody;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Exporting'**
  String get diagnosticsLogsHelpExportHeading;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'trace and debug say every step and every input and output — what you raise to reproduce a problem, and put back afterwards; info says what happened; warn, something that went wrong and was handled; error and fatal, what failed. The backend keeps only what its level lets through, so a view empty at info may be full at debug.'**
  String get diagnosticsLogsHelpLevelsBody;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The levels, and when to use debug'**
  String get diagnosticsLogsHelpLevelsHeading;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Secrets are removed before a line leaves the backend — by name and by shape — and what was removed never comes back. Reading the log does not write the lines it read into the log.'**
  String get diagnosticsLogsHelpNotRecorded;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Help of the logs screen'**
  String get diagnosticsLogsHelpOpen;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Who sees what'**
  String get diagnosticsLogsHelpOperatorHeading;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Before a line leaves the backend, tokens, passwords and keys are replaced by [REDACTED] — by the name of the field, and by the shape of the text. What was removed never comes back: it is not kept anywhere, and there is no way to reveal it. Searching for it finds nothing.'**
  String get diagnosticsLogsHelpRedactionBody;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'What the redaction removes'**
  String get diagnosticsLogsHelpRedactionHeading;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Only whoever operates this installation reads these lines, because they carry what every user sent; anybody else is told why. The lines are the ones kept since the backend last started, up to a ceiling — older ones are only in the backend’s own output. A filter in the link that cannot be read is left out, and the screen says which.'**
  String get diagnosticsLogsHelpStates;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'A trace id is born at the click, travels with the request through every layer — the edge, the use cases, the database, {agent} — and is written in every line of it. Opening a trace shows that chain, with how long each step took, the step still hanging and the errors. From an error anywhere in the app, “See in the logs” opens it.'**
  String diagnosticsLogsHelpTraceBody(String agent);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Following a failure by its trace'**
  String get diagnosticsLogsHelpTraceHeading;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The backend’s own log, read back from its memory: what it received, what it answered and what went wrong, line by line. The log of this browser and of the app stays in each of them — the trace id an error shows is what leads from one to the other.'**
  String get diagnosticsLogsHelpWhat;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Raised {ago} by {who}.'**
  String diagnosticsLogsLevelChanged(String ago, String who);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'There is no deadline: the level stays until somebody puts it back or the backend restarts.'**
  String get diagnosticsLogsLevelNoDeadline;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Now {current} — configured {configured}.'**
  String diagnosticsLogsLevelNow(String current, String configured);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Lines of the backend’s log'**
  String get diagnosticsLogsListLabel;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Reading the backend’s log'**
  String get diagnosticsLogsLoading;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'[REDACTED]'**
  String get diagnosticsLogsMarkRedacted;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Removed by the redaction — it cannot be recovered'**
  String get diagnosticsLogsMarkRedactedTip;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'cut'**
  String get diagnosticsLogsMarkTruncated;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The line was longer than the buffer keeps per line, and was cut — the backend’s output has it whole'**
  String get diagnosticsLogsMarkTruncatedTip;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'not JSON'**
  String get diagnosticsLogsMarkUnparsed;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The line was not JSON: it is kept as text, with the time it arrived'**
  String get diagnosticsLogsMarkUnparsedTip;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Copy the line'**
  String get diagnosticsLogsMenuCopyLine;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Open the chain of the trace'**
  String get diagnosticsLogsMenuOpenTrace;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Lowest level'**
  String get diagnosticsLogsMinLevel;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Module'**
  String get diagnosticsLogsModule;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'New lines: {count}'**
  String diagnosticsLogsNewLines(String count);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Nobody operates this installation yet: operators are declared in the backend’s configuration, in RC_OPERATOR_SUBS.'**
  String get diagnosticsLogsNoOperatorDeclared;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Ask whoever operates it — and hand them the trace id an error shows you.'**
  String get diagnosticsLogsNotOperatorAsk;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The backend’s log is for whoever operates this installation'**
  String get diagnosticsLogsNotOperatorTitle;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Its lines carry what every user sent — prompts, inputs of tools, paths. Showing them to everybody would make this screen the leak the redaction exists to prevent.'**
  String get diagnosticsLogsNotOperatorWhy;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Older lines'**
  String get diagnosticsLogsOlder;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Only these levels'**
  String get diagnosticsLogsOnlyLevels;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Operation'**
  String get diagnosticsLogsOp;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Period'**
  String get diagnosticsLogsPeriod;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Last 15 min'**
  String get diagnosticsLogsPeriodLast15m;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Last hour'**
  String get diagnosticsLogsPeriodLastHour;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Since the restart'**
  String get diagnosticsLogsPeriodSinceRestart;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Values removed by the redaction: {count}'**
  String diagnosticsLogsRedactedCount(String count);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Take {value} out of the filter'**
  String diagnosticsLogsRemoveChip(String value);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Back to configured ({level})'**
  String diagnosticsLogsRevertLevel(String level);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Set the level'**
  String get diagnosticsLogsSetLevel;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Kept since the backend started, at {time}'**
  String diagnosticsLogsSince(String time);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Following ended: the buffer is off.'**
  String get diagnosticsLogsTailEnded;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The connection dropped — following again once it is back.'**
  String get diagnosticsLogsTailInterrupted;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Following live.'**
  String get diagnosticsLogsTailLive;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Starting to follow…'**
  String get diagnosticsLogsTailStarting;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Search'**
  String get diagnosticsLogsTerms;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Words separated by spaces; !word leaves out the lines with it.'**
  String get diagnosticsLogsTermsHint;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Logs'**
  String get diagnosticsLogsTitle;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Older lines that left this view: {count}'**
  String diagnosticsLogsTrimmed(String count);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Logs and diagnostics'**
  String get diagnosticsNavLabel;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Logs'**
  String get diagnosticsNavLogs;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Send ping'**
  String get diagnosticsPingAction;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'One command across every layer — the gateway, the use case, the rule, the database — and back as an event.'**
  String get diagnosticsPingDescription;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Send a ping to see the whole chain answer, and how long it takes.'**
  String get diagnosticsPingEmpty;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'No round trip yet'**
  String get diagnosticsPingEmptyTitle;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The connection is down, so a ping cannot leave. Reconnect below, or wait for it to come back on its own.'**
  String get diagnosticsPingOffline;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Waiting for the answer…'**
  String get diagnosticsPingPending;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Pong {count} at {at}'**
  String diagnosticsPingResult(String count, String at);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{ms} ms there and back'**
  String diagnosticsPingRoundTrip(String ms);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Round trip'**
  String get diagnosticsPingTitle;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{agent} is not signed in on this machine.'**
  String diagnosticsReasonAgentNotAuthenticated(String agent);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{agent} is not installed on this machine, or does not run.'**
  String diagnosticsReasonAgentNotInstalled(String agent);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The list of folders the backend may open cannot be read.'**
  String get diagnosticsReasonAllowlistInvalid;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'A folder of the list of allowed folders does not exist, or is not a folder.'**
  String get diagnosticsReasonAllowlistRootMissing;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'This check failed on its own, before it could say anything.'**
  String get diagnosticsReasonCheckCrashed;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'This check did not answer in time.'**
  String get diagnosticsReasonCheckTimeout;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The backend cannot reach its database.'**
  String get diagnosticsReasonDatabaseUnreachable;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The disk where the backend keeps its files is almost full.'**
  String get diagnosticsReasonDiskLow;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The sign-in provider cannot be reached from the backend.'**
  String get diagnosticsReasonIdentityUnreachable;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The memory that keeps the backend’s log holds only a short window: older lines leave it quickly.'**
  String get diagnosticsReasonLogBufferEvicting;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The backend has been logging above its configured level for a long time.'**
  String get diagnosticsReasonLogLevelElevated;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The database has changes this backend does not know: it is newer than the backend.'**
  String get diagnosticsReasonMigrationsAhead;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The database is missing changes this backend needs.'**
  String get diagnosticsReasonMigrationsPending;

  /// Plan 37, F1 — the mail check of the health report
  ///
  /// In en, this message translates to:
  /// **'The password file of the mail server is missing or cannot be read.'**
  String get diagnosticsReasonMailPasswordUnreadable;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Notifications to phones are not configured.'**
  String get diagnosticsReasonPushUnconfigured;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Every session this machine can hold is in use.'**
  String get diagnosticsReasonSessionsAtLimit;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Checks'**
  String get diagnosticsReportChecks;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Generated at {at}'**
  String diagnosticsReportGenerated(String at);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Diagnostic report'**
  String get diagnosticsReportHeading;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Last warnings and errors of the backend'**
  String get diagnosticsReportLines;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The backend’s log lines go in the report of whoever operates the installation only.'**
  String get diagnosticsReportNoLines;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'What to attach to a request for help instead of a screenshot: the versions and every check, with secrets removed.'**
  String get diagnosticsReportPurpose;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Share as JSON'**
  String get diagnosticsReportShareJson;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Share as text'**
  String get diagnosticsReportShareText;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Health: {status}, checked at {at}'**
  String diagnosticsReportSummary(String status, String at);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Diagnostic report'**
  String get diagnosticsReportTitle;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'App {app} · backend {backend}'**
  String diagnosticsReportVersionsApp(String app, String backend);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The system could not open the share sheet.'**
  String get diagnosticsShareFailed;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The backend logs at {level}, above what it was configured with'**
  String diagnosticsStatusBackendLevel(String level);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Operations of the chain'**
  String get diagnosticsTraceBars;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The buffer holds no line of this trace — it may have left for lack of room, or be from before the last restart.'**
  String get diagnosticsTraceEmpty;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Filter the list by this trace'**
  String get diagnosticsTraceFilter;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Use cases'**
  String get diagnosticsTraceLayerApplication;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Database'**
  String get diagnosticsTraceLayerDatabase;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'HTTP and socket'**
  String get diagnosticsTraceLayerEdge;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{agent}'**
  String diagnosticsTraceLayerEngine(String agent);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Reading the chain'**
  String get diagnosticsTraceLoading;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'hanging — no answer yet'**
  String get diagnosticsTracePending;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'{ms} ms from the first line to the last · errors: {errors} · hanging: {pending}'**
  String diagnosticsTraceSummary(String ms, String errors, String pending);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The chain of a trace'**
  String get diagnosticsTraceTitle;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Claude Code installation'**
  String get enginesClaudeDiagnosticsInstallationTitle;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Run the test'**
  String get enginesClaudeDiagnosticsProbeAction;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Sends one fixed sentence to the model and waits for one word back: it spends a little of the quota of the account of this machine. Only one runs at a time.'**
  String get enginesClaudeDiagnosticsProbeCost;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Model: {model} · {latency} ms · US\$ {cost} · {reason}'**
  String enginesClaudeDiagnosticsProbeDetails(
    String model,
    String latency,
    String cost,
    String reason,
  );

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The model did not answer as expected.'**
  String get enginesClaudeDiagnosticsProbeFailed;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The checks of this screen never spend anything. The end-to-end test of Claude Code does: it sends one real, minimal prompt with no tool allowed, under the same protections as every session, and spends a little of the quota of the account of this machine. That is why only whoever operates the installation may run it, one at a time, never too often — and every run is recorded in the audit trail, with its result and duration, never its text.'**
  String get enginesClaudeDiagnosticsProbeHelp;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'A test of Claude Code is already running. Wait for its result.'**
  String get enginesClaudeDiagnosticsProbeInProgress;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Not now'**
  String get enginesClaudeDiagnosticsProbeKeep;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Claude Code is not signed in on this machine.'**
  String get enginesClaudeDiagnosticsProbeNotLoggedIn;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The model answered.'**
  String get enginesClaudeDiagnosticsProbeOk;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The plan of this account hit its usage limit.'**
  String get enginesClaudeDiagnosticsProbeRateLimited;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Testing…'**
  String get enginesClaudeDiagnosticsProbeRunning;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Test Claude Code end to end'**
  String get enginesClaudeDiagnosticsProbeTitle;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Install Claude Code on this machine, for the user the backend runs as, then check again.'**
  String get enginesClaudeHealthFixInstall;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Run claude in a terminal of this machine, as the user the backend runs as, and sign in. Then check again.'**
  String get enginesClaudeHealthFixLogin;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Claude Code: SDK {sdk}, CLI {cli}.'**
  String enginesClaudeHealthInstallation(String sdk, String cli);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Details ({ms} ms)'**
  String diagnosticsHealthDetails(String ms);

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'Copied.'**
  String get diagnosticsLogsCopied;

  /// Plan 18, F4 — logs and health in the app
  ///
  /// In en, this message translates to:
  /// **'The backend’s level is raised'**
  String get diagnosticsStatusBadgeBackend;

  /// Title of the decision box
  ///
  /// In en, this message translates to:
  /// **'Decisions'**
  String get decisionsTitle;

  /// The entry of the decision box in the side menu
  ///
  /// In en, this message translates to:
  /// **'Decisions'**
  String get decisionsMenuEntry;

  /// How many decisions wait
  ///
  /// In en, this message translates to:
  /// **'{count} decisions waiting'**
  String decisionsBadge(int count);

  /// Opens the help of the decision box
  ///
  /// In en, this message translates to:
  /// **'What is this?'**
  String get decisionsHelpOpen;

  /// Help of the decision box
  ///
  /// In en, this message translates to:
  /// **'The decision box gathers everything waiting for you: the questions, plans and permission requests of every live session, and the decisions a piece of work opened for you. First what holds a whole run, then the requests of the sessions by how soon they expire, then what holds one item, then the rest. A request of a session opens its own card, in its session; every other decision is answered here, one question at a time. A notification only says that something waits — never what it asks. {agent} goes on once you answer.'**
  String decisionsHelpBody(String agent);

  /// While the box loads
  ///
  /// In en, this message translates to:
  /// **'Loading the decisions…'**
  String get decisionsLoading;

  /// The box is empty
  ///
  /// In en, this message translates to:
  /// **'Nothing waits for you'**
  String get decisionsEmptyTitle;

  /// What an empty box means
  ///
  /// In en, this message translates to:
  /// **'When a session asks you something, shows a plan or asks for permission — or a piece of work needs your choice — it appears here, whatever screen you are on.'**
  String get decisionsEmptyBody;

  /// A link to a decision that is not there
  ///
  /// In en, this message translates to:
  /// **'This decision is not here'**
  String get decisionsMissingTitle;

  /// Why a decision may be missing
  ///
  /// In en, this message translates to:
  /// **'It may have been answered or withdrawn long ago, or the link is wrong.'**
  String get decisionsMissingBody;

  /// Group of decisions that hold a run
  ///
  /// In en, this message translates to:
  /// **'Holding a run ({count})'**
  String decisionsGroupRun(int count);

  /// Group of pending requests of sessions
  ///
  /// In en, this message translates to:
  /// **'Sessions waiting for you ({count})'**
  String decisionsGroupSession(int count);

  /// Group of decisions that hold an item
  ///
  /// In en, this message translates to:
  /// **'Holding an item ({count})'**
  String decisionsGroupItem(int count);

  /// Group of the other decisions
  ///
  /// In en, this message translates to:
  /// **'Other decisions ({count})'**
  String decisionsGroupOther(int count);

  /// A projected question
  ///
  /// In en, this message translates to:
  /// **'A question of a session'**
  String get decisionsSourceQuestion;

  /// A projected plan
  ///
  /// In en, this message translates to:
  /// **'A plan of a session'**
  String get decisionsSourcePlan;

  /// A projected permission request
  ///
  /// In en, this message translates to:
  /// **'A permission request of a session'**
  String get decisionsSourcePermission;

  /// Marks the recommended option
  ///
  /// In en, this message translates to:
  /// **'Recommended'**
  String get decisionsCardRecommended;

  /// Why the recommendation
  ///
  /// In en, this message translates to:
  /// **'Why: {why} (confidence: {confidence})'**
  String decisionsCardWhy(String why, String confidence);

  /// How sure a recommendation is, when it gives no why
  ///
  /// In en, this message translates to:
  /// **'Confidence: {confidence}'**
  String decisionsCardSure(String confidence);

  /// Low confidence
  ///
  /// In en, this message translates to:
  /// **'low'**
  String get decisionsCardConfidenceLow;

  /// Medium confidence
  ///
  /// In en, this message translates to:
  /// **'medium'**
  String get decisionsCardConfidenceMedium;

  /// High confidence
  ///
  /// In en, this message translates to:
  /// **'high'**
  String get decisionsCardConfidenceHigh;

  /// The free answer field
  ///
  /// In en, this message translates to:
  /// **'Other answer'**
  String get decisionsCardOther;

  /// The text field of a question
  ///
  /// In en, this message translates to:
  /// **'Your text'**
  String get decisionsCardText;

  /// Yes of a confirm question
  ///
  /// In en, this message translates to:
  /// **'Yes'**
  String get decisionsCardConfirmYes;

  /// No of a confirm question
  ///
  /// In en, this message translates to:
  /// **'No'**
  String get decisionsCardConfirmNo;

  /// A kind of question this build does not know
  ///
  /// In en, this message translates to:
  /// **'This version cannot show this kind of question. Answer it from another screen.'**
  String get decisionsCardUnknownKind;

  /// Sends the answer
  ///
  /// In en, this message translates to:
  /// **'Answer'**
  String get decisionsCardAnswer;

  /// While the answer goes
  ///
  /// In en, this message translates to:
  /// **'Answering…'**
  String get decisionsCardAnswering;

  /// Opens the session that backs a decision
  ///
  /// In en, this message translates to:
  /// **'Open the session'**
  String get decisionsCardOpenSession;

  /// Which question is on screen
  ///
  /// In en, this message translates to:
  /// **'Question {index} of {count}'**
  String decisionsCardProgress(int index, int count);

  /// Goes to the next question
  ///
  /// In en, this message translates to:
  /// **'Next'**
  String get decisionsCardNext;

  /// Goes to the previous question
  ///
  /// In en, this message translates to:
  /// **'Back'**
  String get decisionsCardBack;

  /// A phone that may not decide
  ///
  /// In en, this message translates to:
  /// **'This phone is not approved to decide. Approve it in the browser to answer from here.'**
  String get decisionsCardReadOnly;

  /// Answered from this or another phone
  ///
  /// In en, this message translates to:
  /// **'Answered by you.'**
  String get decisionsOutcomeByYou;

  /// Answered from the browser
  ///
  /// In en, this message translates to:
  /// **'Answered by you, in the browser.'**
  String get decisionsOutcomeByYouOnWeb;

  /// Answered by the deadline
  ///
  /// In en, this message translates to:
  /// **'Answered by its deadline, with the recommendation.'**
  String get decisionsOutcomeByDeadline;

  /// A withdrawn decision
  ///
  /// In en, this message translates to:
  /// **'Withdrawn: it no longer waits for an answer.'**
  String get decisionsOutcomeGoneSuperseded;

  /// A cancelled decision
  ///
  /// In en, this message translates to:
  /// **'Cancelled: it no longer waits for an answer.'**
  String get decisionsOutcomeGoneCancelled;

  /// An expired decision
  ///
  /// In en, this message translates to:
  /// **'Expired: its deadline passed with no answer.'**
  String get decisionsOutcomeGoneExpired;

  /// DECISION_NOT_FOUND
  ///
  /// In en, this message translates to:
  /// **'This decision is not here any more.'**
  String get decisionErrorNotFound;

  /// DECISION_NOT_OWNED
  ///
  /// In en, this message translates to:
  /// **'This decision is not yours to answer.'**
  String get decisionErrorNotOwned;

  /// DECISION_ANSWER_INVALID
  ///
  /// In en, this message translates to:
  /// **'That answer does not fit the question. Check each one and send again.'**
  String get decisionErrorAnswerInvalid;

  /// DECISION_ALREADY_ANSWERED
  ///
  /// In en, this message translates to:
  /// **'This decision was already answered.'**
  String get decisionErrorAlreadyAnswered;

  /// DECISION_GONE
  ///
  /// In en, this message translates to:
  /// **'This decision is no longer waiting for an answer.'**
  String get decisionErrorGone;

  /// DECISION_NOT_ANSWERABLE_HERE
  ///
  /// In en, this message translates to:
  /// **'This request is answered in its session.'**
  String get decisionErrorNotAnswerableHere;

  /// WORKFLOW_NOT_FOUND
  ///
  /// In en, this message translates to:
  /// **'This workflow does not exist.'**
  String get workflowErrorNotFound;

  /// FORBIDDEN on a run of somebody else
  ///
  /// In en, this message translates to:
  /// **'That run belongs to somebody else.'**
  String get workflowErrorRunForbidden;

  /// UNSUPPORTED_MEDIA_TYPE of a workflow import
  ///
  /// In en, this message translates to:
  /// **'This is not a workflow file: send a .yaml, or a .zip of them.'**
  String get workflowErrorImportMediaType;

  /// WORKFLOW_RUN_NOT_FOUND
  ///
  /// In en, this message translates to:
  /// **'This run does not exist.'**
  String get workflowErrorRunNotFound;

  /// WORKFLOW_CHANGED
  ///
  /// In en, this message translates to:
  /// **'Another version of this workflow was saved meanwhile.'**
  String get workflowErrorChanged;

  /// WORKFLOW_INVALID
  ///
  /// In en, this message translates to:
  /// **'This version has errors and cannot be activated.'**
  String get workflowErrorInvalid;

  /// WORKFLOW_NOT_ACTIVE
  ///
  /// In en, this message translates to:
  /// **'This workflow is not active.'**
  String get workflowErrorNotActive;

  /// WORKFLOW_ALREADY_RUNNING
  ///
  /// In en, this message translates to:
  /// **'This workflow is already running as many times as it allows.'**
  String get workflowErrorAlreadyRunning;

  /// WORKFLOW_HELD_QUEUE_FULL
  ///
  /// In en, this message translates to:
  /// **'Workflows are paused, and this one has too many runs waiting.'**
  String get workflowErrorHeldQueueFull;

  /// WORKFLOW_WATCH_LIMIT
  ///
  /// In en, this message translates to:
  /// **'This installation watches no more folders.'**
  String get workflowErrorWatchLimit;

  /// WORKFLOW_ACTIVATION_STALE
  ///
  /// In en, this message translates to:
  /// **'This is not the version you reviewed.'**
  String get workflowErrorActivationStale;

  /// WORKFLOW_RUN_STATE_CONFLICT
  ///
  /// In en, this message translates to:
  /// **'This run cannot do that in the state it is in now.'**
  String get workflowErrorRunStateConflict;

  /// WORKFLOW_REMEDIATION_STALE
  ///
  /// In en, this message translates to:
  /// **'This error was already handled on another screen.'**
  String get workflowErrorRemediationStale;

  /// WORKFLOW_IMPORT_UNSUPPORTED
  ///
  /// In en, this message translates to:
  /// **'This file cannot be read as a workflow.'**
  String get workflowErrorImportUnsupported;

  /// Plan 32, F4 — the engine of the workflows
  ///
  /// In en, this message translates to:
  /// **'{active} workflow runs in course, {parked} of them parked waiting for a person; {discarded} triggers refused since the backend started.'**
  String diagnosticsCheckWorkflows(String active, String discarded, String parked);

  /// Plan 32, F4 — the engine of the workflows
  ///
  /// In en, this message translates to:
  /// **'Workflow runs'**
  String get diagnosticsCheckTitleWorkflows;

  /// Plan 32, F4 — the engine of the workflows
  ///
  /// In en, this message translates to:
  /// **'How many runs of workflows are in course — running, waiting, paused or interrupted — and how many triggers were refused by a limit (the rate, the depth, the concurrency) since the backend started. Only informative: a refusal is a limit doing its work.'**
  String get diagnosticsCheckHelpWorkflows;

  /// Plan 32, F8 — Side-menu entry of the workflows (plan 32, B-41)
  ///
  /// In en, this message translates to:
  /// **'Workflows'**
  String get workflowsMenuEntry;

  /// Plan 32, F8 — Title of the workflows screen
  ///
  /// In en, this message translates to:
  /// **'Workflows'**
  String get workflowsTitle;

  /// Plan 32, F8 — Opens the help of a workflow screen
  ///
  /// In en, this message translates to:
  /// **'What is this?'**
  String get workflowsHelpOpen;

  /// Plan 32, F8 — Help of the workflows screen
  ///
  /// In en, this message translates to:
  /// **'A workflow is a text that says what {agent} does, in which order and when. Only its active version runs. Here you see each workflow and its state: active, inactive, invalid, or a new version waiting for review. From the phone you turn a workflow off, turn on again the version that was already active, run it by hand and pause or resume them all. A version that was never active is read and turned on on the web, where its text and its changes can be reviewed.'**
  String workflowsHelpBody(String agent);

  /// Plan 32, F8 — While the workflows load
  ///
  /// In en, this message translates to:
  /// **'Loading workflows…'**
  String get workflowsLoading;

  /// Plan 32, F8 — No workflow
  ///
  /// In en, this message translates to:
  /// **'No workflow yet'**
  String get workflowsEmptyTitle;

  /// Plan 32, F8 — What an empty list means
  ///
  /// In en, this message translates to:
  /// **'Workflows are written and imported on the web; once one is there, it shows here.'**
  String get workflowsEmptyBody;

  /// Plan 32, F8 — Opens the runs of the workflows
  ///
  /// In en, this message translates to:
  /// **'Runs'**
  String get workflowsRunsAction;

  /// Plan 32, F8 — A workflow whose latest version is active
  ///
  /// In en, this message translates to:
  /// **'Active'**
  String get workflowsStateActive;

  /// Plan 32, F8 — A newer version waits for review
  ///
  /// In en, this message translates to:
  /// **'Version {version} waits for review'**
  String workflowsStatePending(int version);

  /// Plan 32, F8 — A workflow with nothing active
  ///
  /// In en, this message translates to:
  /// **'Inactive'**
  String get workflowsStateInactive;

  /// Plan 32, F8 — A workflow whose latest version has errors
  ///
  /// In en, this message translates to:
  /// **'Invalid'**
  String get workflowsStateInvalid;

  /// Plan 32, F8 — The last run of a workflow
  ///
  /// In en, this message translates to:
  /// **'Last run: {status}'**
  String workflowsLastRun(String status);

  /// Plan 32, F8 — A workflow that never ran
  ///
  /// In en, this message translates to:
  /// **'Never ran'**
  String get workflowsNeverRan;

  /// Plan 32, F8 — The global switch is on
  ///
  /// In en, this message translates to:
  /// **'Workflows are on'**
  String get workflowsSwitchOn;

  /// Plan 32, F8 — The global switch is off
  ///
  /// In en, this message translates to:
  /// **'Workflows are paused — {held} runs waiting'**
  String workflowsSwitchOff(int held);

  /// Plan 32, F8 — Turns the global switch off
  ///
  /// In en, this message translates to:
  /// **'Pause all'**
  String get workflowsPauseAll;

  /// Plan 32, F8 — Turns the global switch on again
  ///
  /// In en, this message translates to:
  /// **'Resume all'**
  String get workflowsResumeAll;

  /// Plan 32, F8 — Asks before the global switch
  ///
  /// In en, this message translates to:
  /// **'Pause all workflows?'**
  String get workflowsPauseTitle;

  /// Plan 32, F8 — What pausing all does
  ///
  /// In en, this message translates to:
  /// **'The runs in course ({count}) stop at their next step, and new ones wait in a queue until you resume.'**
  String workflowsPauseBody(int count);

  /// Plan 32, F8 — Leaves a question as it was
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get workflowsCancel;

  /// Plan 32, F8 — While a workflow's sheet loads
  ///
  /// In en, this message translates to:
  /// **'Reading the workflow…'**
  String get workflowsSheetLoading;

  /// Plan 32, F8 — Runs a workflow by hand
  ///
  /// In en, this message translates to:
  /// **'Run'**
  String get workflowsRun;

  /// Plan 32, F8 — Turns a workflow off
  ///
  /// In en, this message translates to:
  /// **'Turn off'**
  String get workflowsDeactivate;

  /// Plan 32, F8 — Asks before turning a workflow off
  ///
  /// In en, this message translates to:
  /// **'Turn {name} off?'**
  String workflowsDeactivateTitle(String name);

  /// Plan 32, F8 — What turning a workflow off does
  ///
  /// In en, this message translates to:
  /// **'Its triggers stop starting runs; the runs in course go on. The same version can be turned on again from here.'**
  String get workflowsDeactivateBody;

  /// Plan 32, F8 — Turns the version that was active on again (D-34)
  ///
  /// In en, this message translates to:
  /// **'Turn version {version} on again'**
  String workflowsReactivate(int version);

  /// Plan 32, F8 — Asks before turning a workflow on again
  ///
  /// In en, this message translates to:
  /// **'Turn {name} on again?'**
  String workflowsReactivateTitle(String name);

  /// Plan 32, F8 — What turning a version on again does
  ///
  /// In en, this message translates to:
  /// **'Version {version} was already reviewed and active; its triggers start runs again.'**
  String workflowsReactivateBody(int version);

  /// Plan 32, F8 — Confirms turning a version on again
  ///
  /// In en, this message translates to:
  /// **'Turn on'**
  String get workflowsReactivateConfirm;

  /// Plan 32, F8 — Why the phone does not turn on a version never active (D-34)
  ///
  /// In en, this message translates to:
  /// **'Review it on the web: a version that was never active is read and turned on there, where its text and its changes can be seen.'**
  String get workflowsReviewOnWeb;

  /// Plan 32, F8 — Opens the last run of a workflow
  ///
  /// In en, this message translates to:
  /// **'Open the last run'**
  String get workflowsOpenLastRun;

  /// Plan 32, F8 — Title of the runs screen
  ///
  /// In en, this message translates to:
  /// **'Workflow runs'**
  String get workflowRunsTitle;

  /// Plan 32, F8 — Help of the runs screen
  ///
  /// In en, this message translates to:
  /// **'A run is one time a workflow was carried out: each step with its prompt, its output and its cost, the decisions it asked for and the errors it met. The ones in course come first; open one to follow it step by step, pause, stop or answer an error. A run follows the version of the workflow that was active when it began, and {agent} works in the sessions it opens.'**
  String workflowRunsHelpBody(String agent);

  /// Plan 32, F8 — While the runs load
  ///
  /// In en, this message translates to:
  /// **'Loading runs…'**
  String get workflowRunsLoading;

  /// Plan 32, F8 — No run
  ///
  /// In en, this message translates to:
  /// **'No runs here'**
  String get workflowRunsEmptyTitle;

  /// Plan 32, F8 — What an empty list of runs means
  ///
  /// In en, this message translates to:
  /// **'Runs appear here when a workflow starts — by its trigger or by Run.'**
  String get workflowRunsEmptyBody;

  /// Plan 32, F8 — A run that has not started
  ///
  /// In en, this message translates to:
  /// **'Not started'**
  String get workflowRunsNotStarted;

  /// Plan 32, F8 — When a run started
  ///
  /// In en, this message translates to:
  /// **'Started {when}'**
  String workflowRunsStarted(String when);

  /// Plan 32, F8 — What a run spent
  ///
  /// In en, this message translates to:
  /// **'{amount} {unit}'**
  String workflowRunCost(String amount, String unit);

  /// Plan 32, F8 — What a run spent, against its budget
  ///
  /// In en, this message translates to:
  /// **'{amount} of {budget} {unit}'**
  String workflowRunCostOf(String amount, String budget, String unit);

  /// Plan 32, F8 — A duration of hours
  ///
  /// In en, this message translates to:
  /// **'{hours}h {minutes}m'**
  String workflowDurationHours(String hours, String minutes);

  /// Plan 32, F8 — A duration of minutes
  ///
  /// In en, this message translates to:
  /// **'{minutes}m {seconds}s'**
  String workflowDurationMinutes(String minutes, String seconds);

  /// Plan 32, F8 — A duration of seconds
  ///
  /// In en, this message translates to:
  /// **'{seconds}s'**
  String workflowDurationSeconds(String seconds);

  /// Plan 32, F8 — A run waiting its turn
  ///
  /// In en, this message translates to:
  /// **'Queued'**
  String get workflowRunStatusQueued;

  /// Plan 32, F8 — A run in course
  ///
  /// In en, this message translates to:
  /// **'Running'**
  String get workflowRunStatusRunning;

  /// Plan 32, F8 — A run waiting
  ///
  /// In en, this message translates to:
  /// **'Waiting'**
  String get workflowRunStatusWaiting;

  /// Plan 32, F8 — A paused run
  ///
  /// In en, this message translates to:
  /// **'Paused'**
  String get workflowRunStatusPaused;

  /// Plan 32, F8 — A run that ended well
  ///
  /// In en, this message translates to:
  /// **'Succeeded'**
  String get workflowRunStatusSucceeded;

  /// Plan 32, F8 — A run that failed
  ///
  /// In en, this message translates to:
  /// **'Failed'**
  String get workflowRunStatusFailed;

  /// Plan 32, F8 — A stopped run
  ///
  /// In en, this message translates to:
  /// **'Stopped'**
  String get workflowRunStatusStopped;

  /// Plan 32, F8 — An interrupted run
  ///
  /// In en, this message translates to:
  /// **'Interrupted'**
  String get workflowRunStatusInterrupted;

  /// Plan 32, F8 — A status this build does not know
  ///
  /// In en, this message translates to:
  /// **'Unknown'**
  String get workflowRunStatusUnknown;

  /// Plan 32, F8 — A step not started
  ///
  /// In en, this message translates to:
  /// **'Pending'**
  String get workflowStepStatusPending;

  /// Plan 32, F8 — A step in course
  ///
  /// In en, this message translates to:
  /// **'Running'**
  String get workflowStepStatusRunning;

  /// Plan 32, F8 — A waiting step
  ///
  /// In en, this message translates to:
  /// **'Waiting'**
  String get workflowStepStatusWaiting;

  /// Plan 32, F8 — A step that ended well
  ///
  /// In en, this message translates to:
  /// **'Succeeded'**
  String get workflowStepStatusSucceeded;

  /// Plan 32, F8 — A step that failed
  ///
  /// In en, this message translates to:
  /// **'Failed'**
  String get workflowStepStatusFailed;

  /// Plan 32, F8 — A skipped step
  ///
  /// In en, this message translates to:
  /// **'Skipped'**
  String get workflowStepStatusSkipped;

  /// Plan 32, F8 — A cancelled step
  ///
  /// In en, this message translates to:
  /// **'Cancelled'**
  String get workflowStepStatusCancelled;

  /// Plan 32, F8 — A step status this build does not know
  ///
  /// In en, this message translates to:
  /// **'Unknown'**
  String get workflowStepStatusUnknown;

  /// Plan 32, F8 — Pauses a run
  ///
  /// In en, this message translates to:
  /// **'Pause'**
  String get workflowControlPause;

  /// Plan 32, F8 — Resumes a run
  ///
  /// In en, this message translates to:
  /// **'Resume'**
  String get workflowControlResume;

  /// Plan 32, F8 — Stops a run
  ///
  /// In en, this message translates to:
  /// **'Stop'**
  String get workflowControlStop;

  /// Plan 32, F8 — Aborts a run
  ///
  /// In en, this message translates to:
  /// **'Abort'**
  String get workflowControlAbort;

  /// Plan 32, F8 — Continues a stopped run
  ///
  /// In en, this message translates to:
  /// **'Continue'**
  String get workflowControlContinue;

  /// Plan 32, F8 — Asks before aborting
  ///
  /// In en, this message translates to:
  /// **'Abort this run?'**
  String get workflowAbortTitle;

  /// Plan 32, F8 — What aborting does
  ///
  /// In en, this message translates to:
  /// **'The step in course is interrupted now, and the run ends as stopped. This cannot be undone.'**
  String get workflowAbortBody;

  /// Plan 32, F8 — Asks before stopping
  ///
  /// In en, this message translates to:
  /// **'Stop this run?'**
  String get workflowStopTitle;

  /// Plan 32, F8 — What stopping does
  ///
  /// In en, this message translates to:
  /// **'The run ends at its next safe point, and no further step starts.'**
  String get workflowStopBody;

  /// Plan 32, F8 — Leaves the run as it is
  ///
  /// In en, this message translates to:
  /// **'Keep running'**
  String get workflowKeepRunning;

  /// Plan 32, F8 — Remediation: retry
  ///
  /// In en, this message translates to:
  /// **'Try again'**
  String get workflowRemediationRetry;

  /// Plan 32, F8 — Remediation: stop
  ///
  /// In en, this message translates to:
  /// **'Stop the run'**
  String get workflowRemediationStop;

  /// Plan 32, F8 — Remediation: raise the limit
  ///
  /// In en, this message translates to:
  /// **'Raise the limit and continue'**
  String get workflowRemediationRaiseLimit;

  /// Plan 32, F8 — Remediation: resume the conversation
  ///
  /// In en, this message translates to:
  /// **'Resume the conversation'**
  String get workflowRemediationResumeConversation;

  /// Plan 32, F8 — Remediation: the old version
  ///
  /// In en, this message translates to:
  /// **'Go on with the old version'**
  String get workflowRemediationOldVersion;

  /// Plan 32, F8 — A remediation this build does not know
  ///
  /// In en, this message translates to:
  /// **'Unknown remedy'**
  String get workflowRemediationUnknown;

  /// Plan 32, F8 — Title of a run's screen
  ///
  /// In en, this message translates to:
  /// **'Workflow run'**
  String get workflowRunTitle;

  /// Plan 32, F8 — Help of a run's screen
  ///
  /// In en, this message translates to:
  /// **'Each step of this run, as it happens. The controls follow its state: pause only while it runs, resume only while paused; stop and abort ask first. An error shows what it offers as buttons; the one you choose is applied once, even if another screen chooses at the same time — then this screen says so and reads the run again. The sessions {agent} works in are in the timeline.'**
  String workflowRunHelpBody(String agent);

  /// Plan 32, F8 — While a run loads
  ///
  /// In en, this message translates to:
  /// **'Loading the run…'**
  String get workflowRunLoading;

  /// Plan 32, F8 — The status of a run
  ///
  /// In en, this message translates to:
  /// **'Status'**
  String get workflowRunStatus;

  /// Plan 32, F8 — The duration of a run
  ///
  /// In en, this message translates to:
  /// **'Duration'**
  String get workflowRunDuration;

  /// Plan 32, F8 — What a run spent
  ///
  /// In en, this message translates to:
  /// **'Spent'**
  String get workflowRunSpent;

  /// Plan 32, F8 — How many decisions of a run wait
  ///
  /// In en, this message translates to:
  /// **'{count} decisions waiting'**
  String workflowRunWaiting(int count);

  /// Plan 32, F8 — The steps of a run
  ///
  /// In en, this message translates to:
  /// **'Timeline'**
  String get workflowRunTimeline;

  /// Plan 32, F8 — A run with no step
  ///
  /// In en, this message translates to:
  /// **'No step started yet.'**
  String get workflowRunNoSteps;

  /// Plan 32, F8 — One step of the timeline
  ///
  /// In en, this message translates to:
  /// **'#{seq} {step} — {status}'**
  String workflowRunStep(int seq, String step, String status);

  /// Plan 32, F8 — What a step asked
  ///
  /// In en, this message translates to:
  /// **'Prompt'**
  String get workflowRunPrompt;

  /// Plan 32, F8 — What a step answered
  ///
  /// In en, this message translates to:
  /// **'Output'**
  String get workflowRunOutput;

  /// Plan 32, F8 — The errors of a run
  ///
  /// In en, this message translates to:
  /// **'Errors'**
  String get workflowRunErrors;

  /// Plan 32, F8 — A run with no error
  ///
  /// In en, this message translates to:
  /// **'No error in this run.'**
  String get workflowRunNoErrors;

  /// Plan 32, F8 — The decisions of a run
  ///
  /// In en, this message translates to:
  /// **'Decisions'**
  String get workflowRunDecisions;

  /// Plan 32, F8 — A run with no decision
  ///
  /// In en, this message translates to:
  /// **'This run asked for no decision.'**
  String get workflowRunNoDecisions;

  /// Plan 32, F8 — A decision that waits
  ///
  /// In en, this message translates to:
  /// **'{title} — waiting for an answer'**
  String workflowRunDecisionWaiting(String title);

  /// Plan 32, F8 — A decision answered on the web
  ///
  /// In en, this message translates to:
  /// **'{title} — answered on the web'**
  String workflowRunDecisionAnsweredWeb(String title);

  /// Plan 32, F8 — A decision answered on the phone
  ///
  /// In en, this message translates to:
  /// **'{title} — answered on the phone'**
  String workflowRunDecisionAnsweredMobile(String title);

  /// Plan 32, F8 — A remediation applied on the web
  ///
  /// In en, this message translates to:
  /// **'Applied on the web: {action}'**
  String workflowRunAppliedWeb(String action);

  /// Plan 32, F8 — A remediation applied on the phone
  ///
  /// In en, this message translates to:
  /// **'Applied on the phone: {action}'**
  String workflowRunAppliedMobile(String action);

  /// Plan 32, F8 — Run error: sessionFailed
  ///
  /// In en, this message translates to:
  /// **'The session of this step ended with a failure or dropped.'**
  String get workflowRunErrorSessionFailed;

  /// Plan 32, F8 — Run error: invalidOutput
  ///
  /// In en, this message translates to:
  /// **'What the agent answered did not have the shape this step asks for.'**
  String get workflowRunErrorInvalidOutput;

  /// Plan 32, F8 — Run error: permissionDenied
  ///
  /// In en, this message translates to:
  /// **'A tool was denied, and the session could not go on.'**
  String get workflowRunErrorPermissionDenied;

  /// Plan 32, F8 — Run error: limitExceeded
  ///
  /// In en, this message translates to:
  /// **'The run reached its limit ({limit}: {max}).'**
  String workflowRunErrorLimitExceeded(String limit, String max);

  /// Plan 32, F8 — Run error: timeout
  ///
  /// In en, this message translates to:
  /// **'This step ran past its time.'**
  String get workflowRunErrorTimeout;

  /// Plan 32, F8 — Run error: interrupted
  ///
  /// In en, this message translates to:
  /// **'The backend restarted in the middle of this step.'**
  String get workflowRunErrorInterrupted;

  /// Plan 32, F8 — Run error: noCapacity
  ///
  /// In en, this message translates to:
  /// **'There was no room for one more session on this machine.'**
  String get workflowRunErrorNoCapacity;

  /// Plan 32, F8 — Run error: deliveryFailed
  ///
  /// In en, this message translates to:
  /// **'What this step sends could not be delivered.'**
  String get workflowRunErrorDeliveryFailed;

  /// Plan 32, F8 — Run error: definitionChanged
  ///
  /// In en, this message translates to:
  /// **'This step does not run on this installation as the workflow was written ({action}).'**
  String workflowRunErrorDefinitionChanged(String action);

  /// Plan 34, F2 — Run error: verificationFailed
  ///
  /// In en, this message translates to:
  /// **'The command of the project did not pass (exit code {exitCode}).'**
  String workflowRunErrorVerificationFailed(String exitCode);

  /// Plan 34, F3 — Run error: noProgress
  ///
  /// In en, this message translates to:
  /// **'The same failure came back, and trying again would learn nothing.'**
  String get workflowRunErrorNoProgress;

  /// Plan 35, F2 — Run error: invalidAnswer
  ///
  /// In en, this message translates to:
  /// **'The answer did not fit the question asked, and it went to you.'**
  String get workflowRunErrorInvalidAnswer;

  /// Plan 32, F8 — A run error this build does not know
  ///
  /// In en, this message translates to:
  /// **'This step ended with an error this version of the app does not know.'**
  String get workflowRunErrorUnknown;

  /// Plan 32, F8 — Title of a run by hand
  ///
  /// In en, this message translates to:
  /// **'Run {name}'**
  String workflowStartTitle(String name);

  /// Plan 32, F8 — Help of a run by hand
  ///
  /// In en, this message translates to:
  /// **'A run by hand starts the active version of this workflow now, with what you fill in here — never a newer version still waiting for review. A field left empty takes its default. If the workflows are paused, the run waits in the queue until they are resumed. {agent} works in the sessions the run opens.'**
  String workflowStartHelpBody(String agent);

  /// Plan 32, F8 — While the form of a run loads
  ///
  /// In en, this message translates to:
  /// **'Reading what it asks for…'**
  String get workflowStartLoading;

  /// Plan 32, F8 — What the form of a run is
  ///
  /// In en, this message translates to:
  /// **'Fill in what this workflow asks for to start.'**
  String get workflowStartDescription;

  /// Plan 32, F8 — A run with no input
  ///
  /// In en, this message translates to:
  /// **'This workflow asks for nothing: it starts as it is.'**
  String get workflowStartNoInputs;

  /// Plan 32, F8 — A required input
  ///
  /// In en, this message translates to:
  /// **'{label} (required)'**
  String workflowStartRequired(String label);

  /// Plan 32, F8 — The example of an input
  ///
  /// In en, this message translates to:
  /// **'For example: {example}'**
  String workflowStartExample(String example);

  /// Plan 32, F8 — No choice made yet
  ///
  /// In en, this message translates to:
  /// **'Choose…'**
  String get workflowStartChoose;

  /// Plan 32, F8 — Yes
  ///
  /// In en, this message translates to:
  /// **'Yes'**
  String get workflowStartYes;

  /// Plan 32, F8 — No
  ///
  /// In en, this message translates to:
  /// **'No'**
  String get workflowStartNo;

  /// Plan 32, F8 — Hint of a folder input
  ///
  /// In en, this message translates to:
  /// **'The path of a folder on the machine'**
  String get workflowStartPathHint;

  /// Plan 32, F8 — Hint of a list input
  ///
  /// In en, this message translates to:
  /// **'One per line'**
  String get workflowStartListHint;

  /// Plan 32, F8 — Starts the run
  ///
  /// In en, this message translates to:
  /// **'Run'**
  String get workflowStartConfirm;

  /// Plan 32, F8 — A run held by the global switch
  ///
  /// In en, this message translates to:
  /// **'The workflows are paused: this run waits in the queue until they are resumed.'**
  String get workflowStartHeld;

  /// Plan 32, F8 — A required input left empty
  ///
  /// In en, this message translates to:
  /// **'This is required.'**
  String get workflowRuleRequired;

  /// Plan 32, F8 — An input of the wrong type
  ///
  /// In en, this message translates to:
  /// **'This is not the kind of value this field takes.'**
  String get workflowRuleType;

  /// Plan 32, F8 — An input the workflow does not have
  ///
  /// In en, this message translates to:
  /// **'This workflow does not ask for this.'**
  String get workflowRuleUnknown;

  /// Plan 32, F8 — A session a workflow opened (S-218)
  ///
  /// In en, this message translates to:
  /// **'Opened by the workflow {name}'**
  String workflowBadgeOpened(String name);

  /// Plan 32, F8 — A session a workflow opened, its name unknown
  ///
  /// In en, this message translates to:
  /// **'Opened by a workflow'**
  String get workflowBadgeUnnamed;

  /// Plan 33, F4 — workflowRunImportedBadge
  ///
  /// In en, this message translates to:
  /// **'Imported'**
  String get workflowRunImportedBadge;

  /// Plan 33, F4 — workflowRunWasInCourse
  ///
  /// In en, this message translates to:
  /// **'It was in course when it was exported.'**
  String get workflowRunWasInCourse;

  /// Plan 33, F4 — workflowRunOpenAtOrigin
  ///
  /// In en, this message translates to:
  /// **'{title} — open at the origin'**
  String workflowRunOpenAtOrigin(String title);

  /// Plan 33, F4 — workflowRunConversationElsewhere
  ///
  /// In en, this message translates to:
  /// **'The conversation is available only on the machine it came from.'**
  String get workflowRunConversationElsewhere;

  /// Plan 33, F4 — workflowRunRetentionNextRun
  ///
  /// In en, this message translates to:
  /// **'This run leaves with the next run of this workflow.'**
  String get workflowRunRetentionNextRun;

  /// Plan 33, F4 — workflowRunRetentionDays
  ///
  /// In en, this message translates to:
  /// **'This run leaves in {count} day(s).'**
  String workflowRunRetentionDays(int count);

  /// Plan 33, F4 — workflowErrorRunImported
  ///
  /// In en, this message translates to:
  /// **'This run was imported: it is history and takes no controls.'**
  String get workflowErrorRunImported;

  /// Plan 33, F4 — workflowRunShareWarning
  ///
  /// In en, this message translates to:
  /// **'The file carries the prompts, the summaries, the output and the logs of commands — which may have printed a secret — and the names of who decided. Exporting is written to the audit trail.'**
  String get workflowRunShareWarning;

  /// Plan 33, F4 — workflowErrorRunExportUnrecorded
  ///
  /// In en, this message translates to:
  /// **'The export could not be recorded in the trail, so nothing was exported. Try again in a moment.'**
  String get workflowErrorRunExportUnrecorded;

  /// Plan 33, F4 — workflowRunImportedFrom
  ///
  /// In en, this message translates to:
  /// **'from {file}, on {at}'**
  String workflowRunImportedFrom(String file, String at);

  /// Plan 33, F4 — workflowRunShareMenu
  ///
  /// In en, this message translates to:
  /// **'Share'**
  String get workflowRunShareMenu;

  /// Plan 33, F4 — workflowRunShareReport
  ///
  /// In en, this message translates to:
  /// **'Share the report'**
  String get workflowRunShareReport;

  /// Plan 33, F4 — workflowRunSharePackage
  ///
  /// In en, this message translates to:
  /// **'Share the package'**
  String get workflowRunSharePackage;

  /// Plan 33, F4 — workflowRunShareTitle
  ///
  /// In en, this message translates to:
  /// **'Share this run?'**
  String get workflowRunShareTitle;

  /// Plan 33, F4 — workflowRunShareConfirm
  ///
  /// In en, this message translates to:
  /// **'Share'**
  String get workflowRunShareConfirm;

  /// Plan 33, F4 — workflowRunShareKeep
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get workflowRunShareKeep;

  /// Plan 33, F4 — workflowRunSharing
  ///
  /// In en, this message translates to:
  /// **'Getting the file of the run…'**
  String get workflowRunSharing;

  /// Plan 33, F4 — workflowRunShareStop
  ///
  /// In en, this message translates to:
  /// **'Stop'**
  String get workflowRunShareStop;

  /// Plan 33, F4 — workflowRunShareSaved
  ///
  /// In en, this message translates to:
  /// **'The file of the run was saved.'**
  String get workflowRunShareSaved;

  /// Plan 33, F4 — workflowRunShareUnavailable
  ///
  /// In en, this message translates to:
  /// **'Nothing on this phone can receive the file.'**
  String get workflowRunShareUnavailable;

  /// Plan 33, F4 — workflowRunRetentionShare
  ///
  /// In en, this message translates to:
  /// **'Share the package'**
  String get workflowRunRetentionShare;

  /// Plan 34, F8 — workflowAutonomySupervised
  ///
  /// In en, this message translates to:
  /// **'Supervised'**
  String get workflowAutonomySupervised;

  /// Plan 34, F8 — workflowAutonomySupervisedMeaning
  ///
  /// In en, this message translates to:
  /// **'Every decision and every error waits for you.'**
  String get workflowAutonomySupervisedMeaning;

  /// Plan 34, F8 — workflowAutonomyBalanced
  ///
  /// In en, this message translates to:
  /// **'Balanced'**
  String get workflowAutonomyBalanced;

  /// Plan 34, F8 — workflowAutonomyBalancedMeaning
  ///
  /// In en, this message translates to:
  /// **'The run fixes what it can — one retry with the diagnosis — and asks you about the rest.'**
  String get workflowAutonomyBalancedMeaning;

  /// Plan 34, F8 — workflowAutonomyAutonomous
  ///
  /// In en, this message translates to:
  /// **'Autonomous'**
  String get workflowAutonomyAutonomous;

  /// Plan 34, F8 — workflowAutonomyAutonomousMeaning
  ///
  /// In en, this message translates to:
  /// **'The run decides as its profile says and only stops for what it cannot decide; you read it all in the report.'**
  String get workflowAutonomyAutonomousMeaning;

  /// Plan 34, F8 — workflowCommitPerItem
  ///
  /// In en, this message translates to:
  /// **'One commit per batch'**
  String get workflowCommitPerItem;

  /// Plan 34, F8 — workflowCommitAtEnd
  ///
  /// In en, this message translates to:
  /// **'One commit at the end'**
  String get workflowCommitAtEnd;

  /// Plan 34, F8 — workflowCommitNever
  ///
  /// In en, this message translates to:
  /// **'No commits'**
  String get workflowCommitNever;

  /// Plan 34, F8 — workflowBatchesTitle
  ///
  /// In en, this message translates to:
  /// **'Batches'**
  String get workflowBatchesTitle;

  /// Plan 34, F8 — workflowBatchesParked
  ///
  /// In en, this message translates to:
  /// **'This batch is waiting for you: its session was closed and comes back when you answer.'**
  String get workflowBatchesParked;

  /// Plan 34, F8 — workflowBatchesVerification
  ///
  /// In en, this message translates to:
  /// **'Verification'**
  String get workflowBatchesVerification;

  /// Plan 34, F8 — workflowNoteDone
  ///
  /// In en, this message translates to:
  /// **'done'**
  String get workflowNoteDone;

  /// Plan 34, F8 — workflowNotePartial
  ///
  /// In en, this message translates to:
  /// **'partial'**
  String get workflowNotePartial;

  /// Plan 34, F8 — workflowNoteBlocked
  ///
  /// In en, this message translates to:
  /// **'blocked'**
  String get workflowNoteBlocked;

  /// Plan 34, F8 — workflowNoteFiles
  ///
  /// In en, this message translates to:
  /// **'Files changed'**
  String get workflowNoteFiles;

  /// Plan 34, F8 — workflowNoteDecided
  ///
  /// In en, this message translates to:
  /// **'Decided alone'**
  String get workflowNoteDecided;

  /// Plan 34, F8 — workflowNoteRemaining
  ///
  /// In en, this message translates to:
  /// **'Left to do'**
  String get workflowNoteRemaining;

  /// Plan 34, F8 — workflowNoteIssues
  ///
  /// In en, this message translates to:
  /// **'Open issues'**
  String get workflowNoteIssues;

  /// Plan 34, F8 — workflowNotesTitle
  ///
  /// In en, this message translates to:
  /// **'Notes'**
  String get workflowNotesTitle;

  /// Plan 34, F8 — workflowNotesNone
  ///
  /// In en, this message translates to:
  /// **'No batch left a note yet.'**
  String get workflowNotesNone;

  /// Plan 34, F8 — workflowEvidenceEmpty
  ///
  /// In en, this message translates to:
  /// **'(empty)'**
  String get workflowEvidenceEmpty;

  /// Plan 34, F8 — workflowEvidenceLoading
  ///
  /// In en, this message translates to:
  /// **'Reading…'**
  String get workflowEvidenceLoading;

  /// Plan 34, F8 — workflowEvidenceTruncated
  ///
  /// In en, this message translates to:
  /// **'This log was cut: only its start and its end were kept.'**
  String get workflowEvidenceTruncated;

  /// Plan 36, B-29 — a decision of a run opens its flow, the step in relief
  ///
  /// In en, this message translates to:
  /// **'See in the flow'**
  String get decisionSeeInFlow;

  /// Plan 34, F8 — workflowEvidenceSeeLog
  ///
  /// In en, this message translates to:
  /// **'See the log'**
  String get workflowEvidenceSeeLog;

  /// Plan 34, F8 — workflowEvidenceSeeDiff
  ///
  /// In en, this message translates to:
  /// **'See the diff'**
  String get workflowEvidenceSeeDiff;

  /// Plan 34, F8 — workflowItemControlSkip
  ///
  /// In en, this message translates to:
  /// **'Skip the batch'**
  String get workflowItemControlSkip;

  /// Plan 34, F8 — workflowItemControlRetry
  ///
  /// In en, this message translates to:
  /// **'Repeat the batch'**
  String get workflowItemControlRetry;

  /// Plan 34, F8 — workflowItemControlTakeover
  ///
  /// In en, this message translates to:
  /// **'Take it over'**
  String get workflowItemControlTakeover;

  /// Plan 34, F8 — workflowItemControlHandback
  ///
  /// In en, this message translates to:
  /// **'Hand it back'**
  String get workflowItemControlHandback;

  /// Plan 34, F8 — workflowItemKeep
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get workflowItemKeep;

  /// Plan 34, F8 — workflowItemSkipBody
  ///
  /// In en, this message translates to:
  /// **'The batches that wait for this one are skipped too.'**
  String get workflowItemSkipBody;

  /// Plan 34, F8 — workflowItemRetryBody
  ///
  /// In en, this message translates to:
  /// **'The batch runs again from the start when the run goes on.'**
  String get workflowItemRetryBody;

  /// Plan 34, F8 — workflowRemediationRetryWithGuidance
  ///
  /// In en, this message translates to:
  /// **'Retry with guidance'**
  String get workflowRemediationRetryWithGuidance;

  /// Plan 34, F8 — workflowRemediationSkipItem
  ///
  /// In en, this message translates to:
  /// **'Skip the batch'**
  String get workflowRemediationSkipItem;

  /// Plan 34, F8 — workflowRemediationResumeFrom
  ///
  /// In en, this message translates to:
  /// **'Resume from a step'**
  String get workflowRemediationResumeFrom;

  /// Plan 34, F8 — workflowRemediationGrantRule
  ///
  /// In en, this message translates to:
  /// **'Allow and retry'**
  String get workflowRemediationGrantRule;

  /// Plan 34, F8 — workflowRemediationTakeOver
  ///
  /// In en, this message translates to:
  /// **'Take it over'**
  String get workflowRemediationTakeOver;

  /// Plan 34, F8 — workflowRemediationEditAndResume
  ///
  /// In en, this message translates to:
  /// **'Edit the workflow and resume'**
  String get workflowRemediationEditAndResume;

  /// Plan 34, F8 — workflowConsequenceRetry
  ///
  /// In en, this message translates to:
  /// **'One more session for the step that failed.'**
  String get workflowConsequenceRetry;

  /// Plan 34, F8 — workflowConsequenceStop
  ///
  /// In en, this message translates to:
  /// **'The run stops here; what is done stays.'**
  String get workflowConsequenceStop;

  /// Plan 34, F8 — workflowConsequenceRaiseLimit
  ///
  /// In en, this message translates to:
  /// **'The limit goes up and the run goes on.'**
  String get workflowConsequenceRaiseLimit;

  /// Plan 34, F8 — workflowConsequenceResumeConversation
  ///
  /// In en, this message translates to:
  /// **'The same conversation goes on, with what it knew.'**
  String get workflowConsequenceResumeConversation;

  /// Plan 34, F8 — workflowConsequenceOldVersion
  ///
  /// In en, this message translates to:
  /// **'The run goes on in the version it started with.'**
  String get workflowConsequenceOldVersion;

  /// Plan 34, F8 — workflowConsequenceRetryWithGuidance
  ///
  /// In en, this message translates to:
  /// **'One more session, with your guidance in its prompt.'**
  String get workflowConsequenceRetryWithGuidance;

  /// Plan 34, F8 — workflowConsequenceSkipItem
  ///
  /// In en, this message translates to:
  /// **'The batch is skipped, and the ones that wait for it; the next one starts.'**
  String get workflowConsequenceSkipItem;

  /// Plan 34, F8 — workflowConsequenceResumeFrom
  ///
  /// In en, this message translates to:
  /// **'The run goes back to the step and batch you choose.'**
  String get workflowConsequenceResumeFrom;

  /// Plan 34, F8 — workflowConsequenceGrantRule
  ///
  /// In en, this message translates to:
  /// **'A rule is granted, and the step runs again.'**
  String get workflowConsequenceGrantRule;

  /// Plan 34, F8 — workflowConsequenceTakeOver
  ///
  /// In en, this message translates to:
  /// **'The run waits, paused, while you work on the batch.'**
  String get workflowConsequenceTakeOver;

  /// Plan 34, F8 — workflowConsequenceEditAndResume
  ///
  /// In en, this message translates to:
  /// **'The run goes on in a newer version of its workflow.'**
  String get workflowConsequenceEditAndResume;

  /// Plan 37, F4 — what ignoring a failed delivery does
  ///
  /// In en, this message translates to:
  /// **'The step ends as skipped, nothing is sent, and the run goes on to the next step.'**
  String get workflowConsequenceIgnoreAndContinue;

  /// Plan 34, F8 — workflowDecisionAuthorizeDuringRun
  ///
  /// In en, this message translates to:
  /// **'Allow during this run'**
  String get workflowDecisionAuthorizeDuringRun;

  /// Plan 34, F8 — workflowDecisionAuthorizeAlways
  ///
  /// In en, this message translates to:
  /// **'Always allow in this project'**
  String get workflowDecisionAuthorizeAlways;

  /// Plan 34, F8 — workflowDecisionAuthorizeNo
  ///
  /// In en, this message translates to:
  /// **'Do not allow'**
  String get workflowDecisionAuthorizeNo;

  /// Plan 34, F8 — workflowDecisionEscalatedPrompt
  ///
  /// In en, this message translates to:
  /// **'What should the run do?'**
  String get workflowDecisionEscalatedPrompt;

  /// Plan 34, F8 — workflowParkedApprove
  ///
  /// In en, this message translates to:
  /// **'Approve'**
  String get workflowParkedApprove;

  /// Plan 34, F8 — workflowParkedReject
  ///
  /// In en, this message translates to:
  /// **'Reject'**
  String get workflowParkedReject;

  /// Plan 34, F8 — workflowParkedPlanPrompt
  ///
  /// In en, this message translates to:
  /// **'The batch proposes this plan. Go on with it?'**
  String get workflowParkedPlanPrompt;

  /// Plan 34, F8 — workflowPreflightOptionContinue
  ///
  /// In en, this message translates to:
  /// **'Go on as it is'**
  String get workflowPreflightOptionContinue;

  /// Plan 34, F8 — workflowPreflightOptionWorktree
  ///
  /// In en, this message translates to:
  /// **'Work in a worktree of its own'**
  String get workflowPreflightOptionWorktree;

  /// Plan 34, F8 — workflowPreflightOptionCancel
  ///
  /// In en, this message translates to:
  /// **'Cancel the run'**
  String get workflowPreflightOptionCancel;

  /// Plan 34, F8 — workflowPreflightOptionReuse
  ///
  /// In en, this message translates to:
  /// **'Use the branch that exists'**
  String get workflowPreflightOptionReuse;

  /// Plan 34, F8 — workflowPreflightOptionSuffix
  ///
  /// In en, this message translates to:
  /// **'Create another branch'**
  String get workflowPreflightOptionSuffix;

  /// Plan 34, F8 — workflowPreflightOptionRaise
  ///
  /// In en, this message translates to:
  /// **'Raise the budget'**
  String get workflowPreflightOptionRaise;

  /// Plan 34, F8 — workflowRemedyApply
  ///
  /// In en, this message translates to:
  /// **'Apply'**
  String get workflowRemedyApply;

  /// Plan 34, F8 — workflowRemedyCancel
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get workflowRemedyCancel;

  /// Plan 34, F8 — workflowRemedyGuidance
  ///
  /// In en, this message translates to:
  /// **'Guidance for the next attempt'**
  String get workflowRemedyGuidance;

  /// Plan 34, F8 — workflowRemedyPattern
  ///
  /// In en, this message translates to:
  /// **'Rule'**
  String get workflowRemedyPattern;

  /// Plan 34, F8 — workflowRuleMaxItems
  ///
  /// In en, this message translates to:
  /// **'There are more items than a run takes.'**
  String get workflowRuleMaxItems;

  /// Plan 34, F8 — workflowRunFormAutonomy
  ///
  /// In en, this message translates to:
  /// **'Autonomy'**
  String get workflowRunFormAutonomy;

  /// Plan 34, F8 — workflowRunFormBudget
  ///
  /// In en, this message translates to:
  /// **'Budget (US\$)'**
  String get workflowRunFormBudget;

  /// Plan 34, F8 — workflowRunFormChooseFolderFirst
  ///
  /// In en, this message translates to:
  /// **'Choose the folder first: the spec is a file or a folder inside it.'**
  String get workflowRunFormChooseFolderFirst;

  /// Plan 34, F8 — workflowRunFormCommit
  ///
  /// In en, this message translates to:
  /// **'Commits'**
  String get workflowRunFormCommit;

  /// Plan 34, F8 — workflowRunFormFolder
  ///
  /// In en, this message translates to:
  /// **'Folder'**
  String get workflowRunFormFolder;

  /// Plan 34, F8 — workflowRunFormRun
  ///
  /// In en, this message translates to:
  /// **'Run'**
  String get workflowRunFormRun;

  /// Plan 34, F8 — workflowRunFormStarting
  ///
  /// In en, this message translates to:
  /// **'Starting…'**
  String get workflowRunFormStarting;

  /// Plan 34, F8 — workflowRunFormTimeout
  ///
  /// In en, this message translates to:
  /// **'Maximum time'**
  String get workflowRunFormTimeout;

  /// Plan 32, D-84 — the budget left empty
  ///
  /// In en, this message translates to:
  /// **'Empty, no limit'**
  String get workflowRunFormBudgetHint;

  /// Plan 34, F8 — workflowRunFormTimeoutHint
  ///
  /// In en, this message translates to:
  /// **'For example 2h or 90m — empty, no limit'**
  String get workflowRunFormTimeoutHint;

  /// Plan 34, F8 — workflowTemplatesTitle
  ///
  /// In en, this message translates to:
  /// **'Run a model'**
  String get workflowTemplatesTitle;

  /// Plan 34, F8 — workflowTemplatesLoading
  ///
  /// In en, this message translates to:
  /// **'Loading the models…'**
  String get workflowTemplatesLoading;

  /// Plan 34, F8 — workflowTemplatesUnavailable
  ///
  /// In en, this message translates to:
  /// **'The agent of this installation cannot run this model: it has no structured output.'**
  String get workflowTemplatesUnavailable;

  /// Plan 34, F8 — workflowListAdd
  ///
  /// In en, this message translates to:
  /// **'Add'**
  String get workflowListAdd;

  /// Plan 34, F8 — workflowListAddHint
  ///
  /// In en, this message translates to:
  /// **'A new item'**
  String get workflowListAddHint;

  /// Plan 34, F8 — decisionsListApprove
  ///
  /// In en, this message translates to:
  /// **'Approve the list as it is'**
  String get decisionsListApprove;

  /// Plan 34, F8 — decisionsListReject
  ///
  /// In en, this message translates to:
  /// **'Reject'**
  String get decisionsListReject;

  /// Plan 34, F8 — decisionsListEmpty
  ///
  /// In en, this message translates to:
  /// **'The proposed list is empty: add what should run, or reject it.'**
  String get decisionsListEmpty;

  /// Plan 34, F8 — workflowErrorEvidenceNotFound
  ///
  /// In en, this message translates to:
  /// **'There is nothing to show here: the run kept no such log, works outside git, or left no commit.'**
  String get workflowErrorEvidenceNotFound;

  /// Plan 34, F8 — workflowTemplateBatchesTitle
  ///
  /// In en, this message translates to:
  /// **'Implement in batches'**
  String get workflowTemplateBatchesTitle;

  /// Plan 34, F8 — workflowTemplateBatchesDescription
  ///
  /// In en, this message translates to:
  /// **'One session per batch you list, each verified by the command of the project, fixed up to three times and diagnosed before you are asked.'**
  String get workflowTemplateBatchesDescription;

  /// Plan 34, F8 — workflowTemplateUntilDoneTitle
  ///
  /// In en, this message translates to:
  /// **'Implement until done'**
  String get workflowTemplateUntilDoneTitle;

  /// Plan 34, F8 — workflowTemplateUntilDoneDescription
  ///
  /// In en, this message translates to:
  /// **'A session at a time takes the next part of the spec, until the notes say nothing is left.'**
  String get workflowTemplateUntilDoneDescription;

  /// Plan 34, F8 — workflowTemplateWorkItemTitle
  ///
  /// In en, this message translates to:
  /// **'Run a work item'**
  String get workflowTemplateWorkItemTitle;

  /// Plan 34, F8 — workflowTemplateWorkItemDescription
  ///
  /// In en, this message translates to:
  /// **'A session breaks the item into batches; you approve the list, and each batch runs as in \"Implement in batches\".'**
  String get workflowTemplateWorkItemDescription;

  /// Plan 34, F8 — workflowTemplateInputSpec
  ///
  /// In en, this message translates to:
  /// **'Spec or plan'**
  String get workflowTemplateInputSpec;

  /// Plan 34, F8 — workflowTemplateInputBatches
  ///
  /// In en, this message translates to:
  /// **'Batches'**
  String get workflowTemplateInputBatches;

  /// Plan 34, F8 — workflowTemplateInputVerify
  ///
  /// In en, this message translates to:
  /// **'Verification command'**
  String get workflowTemplateInputVerify;

  /// Plan 34, F8 — workflowTemplateInputSize
  ///
  /// In en, this message translates to:
  /// **'Size of a batch'**
  String get workflowTemplateInputSize;

  /// Plan 34, F8 — workflowTemplateInputItem
  ///
  /// In en, this message translates to:
  /// **'Work item'**
  String get workflowTemplateInputItem;

  /// Plan 34, F8 — workflowTemplateWorkItemApproveTitle
  ///
  /// In en, this message translates to:
  /// **'Approve the batches of the work item'**
  String get workflowTemplateWorkItemApproveTitle;

  /// Plan 34, F8 — workflowTemplateWorkItemApprovePrompt
  ///
  /// In en, this message translates to:
  /// **'Run these batches, in this order?'**
  String get workflowTemplateWorkItemApprovePrompt;

  /// Plan 34, F8 — workflowDecisionAuthorizeTitle
  ///
  /// In en, this message translates to:
  /// **'Run the verification “{command}”?'**
  String workflowDecisionAuthorizeTitle(String command);

  /// Plan 34, F8 — workflowDecisionAuthorizePrompt
  ///
  /// In en, this message translates to:
  /// **'The run wants to run “{command}” in {folder}. No rule allows it yet.'**
  String workflowDecisionAuthorizePrompt(String command, String folder);

  /// Plan 34, F8 — workflowDecisionEscalatedTitle
  ///
  /// In en, this message translates to:
  /// **'{item} failed at {step}'**
  String workflowDecisionEscalatedTitle(String item, String step);

  /// Plan 34, F8 — workflowDecisionParkedTitle
  ///
  /// In en, this message translates to:
  /// **'A batch is waiting for you at {step}'**
  String workflowDecisionParkedTitle(String step);

  /// Plan 34, F8 — workflowDecisionPreflightTitle
  ///
  /// In en, this message translates to:
  /// **'Before the run: {count} question(s)'**
  String workflowDecisionPreflightTitle(String count);

  /// Plan 34, F8 — workflowParkedPermissionPrompt
  ///
  /// In en, this message translates to:
  /// **'The batch asked to use {kind}: {subject}'**
  String workflowParkedPermissionPrompt(String kind, String subject);

  /// Plan 34, F8 — workflowPreflightDirtyPrompt
  ///
  /// In en, this message translates to:
  /// **'The folder has {count} change(s) not committed.'**
  String workflowPreflightDirtyPrompt(String count);

  /// Plan 34, F8 — workflowPreflightBranchPrompt
  ///
  /// In en, this message translates to:
  /// **'The branch {branch} already exists.'**
  String workflowPreflightBranchPrompt(String branch);

  /// Plan 34, F8 — workflowPreflightIdentityPrompt
  ///
  /// In en, this message translates to:
  /// **'Git in {folder} has no name or e-mail to sign the commits.'**
  String workflowPreflightIdentityPrompt(String folder);

  /// Plan 34, F8 — workflowPreflightBudgetPrompt
  ///
  /// In en, this message translates to:
  /// **'The estimate is {estimate} for {batches} batch(es), above the budget of {budget}.'**
  String workflowPreflightBudgetPrompt(String estimate, String batches, String budget);

  /// Plan 34, F8 — workflowBatchesProgress
  ///
  /// In en, this message translates to:
  /// **'{done} of {total} batches done'**
  String workflowBatchesProgress(int done, int total);

  /// Plan 34, F8 — workflowBatchesAttempts
  ///
  /// In en, this message translates to:
  /// **'{count} fix(es)'**
  String workflowBatchesAttempts(int count);

  /// Plan 34, F8 — workflowBatchesCost
  ///
  /// In en, this message translates to:
  /// **'{amount} {unit}'**
  String workflowBatchesCost(String amount, String unit);

  /// Plan 34, F8 — workflowNoteTitle
  ///
  /// In en, this message translates to:
  /// **'Handoff note · {status}'**
  String workflowNoteTitle(String status);

  /// Plan 34, F8 — workflowEvidenceLogTitle
  ///
  /// In en, this message translates to:
  /// **'Log {name}'**
  String workflowEvidenceLogTitle(String name);

  /// Plan 34, F8 — workflowEvidenceDiffTitle
  ///
  /// In en, this message translates to:
  /// **'Diff of {batch}'**
  String workflowEvidenceDiffTitle(String batch);

  /// Plan 34, F8 — workflowEvidenceWrap
  ///
  /// In en, this message translates to:
  /// **'Wrap the lines'**
  String get workflowEvidenceWrap;

  /// Plan 34, F8 — workflowEvidenceNoWrap
  ///
  /// In en, this message translates to:
  /// **'Scroll the lines sideways'**
  String get workflowEvidenceNoWrap;

  /// Plan 34, F8 — workflowItemSkipTitle
  ///
  /// In en, this message translates to:
  /// **'Skip “{name}”?'**
  String workflowItemSkipTitle(String name);

  /// Plan 34, F8 — workflowItemRetryTitle
  ///
  /// In en, this message translates to:
  /// **'Repeat “{name}”?'**
  String workflowItemRetryTitle(String name);

  /// Plan 34, F8 — workflowItemRevertTitle
  ///
  /// In en, this message translates to:
  /// **'Revert its commit first?'**
  String get workflowItemRevertTitle;

  /// Plan 34, F8 — workflowItemRevertBody
  ///
  /// In en, this message translates to:
  /// **'The batch left a commit on the branch of the run. Reverting it undoes its work before it runs again.'**
  String get workflowItemRevertBody;

  /// Plan 34, F8 — workflowItemRevertKeep
  ///
  /// In en, this message translates to:
  /// **'Keep the commit'**
  String get workflowItemRevertKeep;

  /// Plan 34, F8 — workflowItemRevertConfirm
  ///
  /// In en, this message translates to:
  /// **'Revert'**
  String get workflowItemRevertConfirm;

  /// Plan 34, F8 — workflowItemStatusPending
  ///
  /// In en, this message translates to:
  /// **'Waiting'**
  String get workflowItemStatusPending;

  /// Plan 34, F8 — workflowItemStatusRunning
  ///
  /// In en, this message translates to:
  /// **'Working'**
  String get workflowItemStatusRunning;

  /// Plan 34, F8 — workflowItemStatusVerifying
  ///
  /// In en, this message translates to:
  /// **'Verifying'**
  String get workflowItemStatusVerifying;

  /// Plan 34, F8 — workflowItemStatusFixing
  ///
  /// In en, this message translates to:
  /// **'Fixing'**
  String get workflowItemStatusFixing;

  /// Plan 34, F8 — workflowItemStatusBlocked
  ///
  /// In en, this message translates to:
  /// **'Blocked'**
  String get workflowItemStatusBlocked;

  /// Plan 34, F8 — workflowItemStatusDone
  ///
  /// In en, this message translates to:
  /// **'Done'**
  String get workflowItemStatusDone;

  /// Plan 34, F8 — workflowItemStatusSkipped
  ///
  /// In en, this message translates to:
  /// **'Skipped'**
  String get workflowItemStatusSkipped;

  /// Plan 34, F8 — workflowItemStatusFailed
  ///
  /// In en, this message translates to:
  /// **'Failed'**
  String get workflowItemStatusFailed;

  /// Plan 34, F8 — workflowItemStatusUnknown
  ///
  /// In en, this message translates to:
  /// **'Unknown state'**
  String get workflowItemStatusUnknown;

  /// Plan 34, F8 — workflowListItemNumbered
  ///
  /// In en, this message translates to:
  /// **'{number}. {item}'**
  String workflowListItemNumbered(int number, String item);

  /// Plan 34, F8 — workflowListUp
  ///
  /// In en, this message translates to:
  /// **'Move item {number} up'**
  String workflowListUp(int number);

  /// Plan 34, F8 — workflowListDown
  ///
  /// In en, this message translates to:
  /// **'Move item {number} down'**
  String workflowListDown(int number);

  /// Plan 34, F8 — workflowListRemove
  ///
  /// In en, this message translates to:
  /// **'Remove item {number}'**
  String workflowListRemove(int number);

  /// Plan 34, F8 — workflowListRename
  ///
  /// In en, this message translates to:
  /// **'Rename item {number}'**
  String workflowListRename(int number);

  /// Plan 34, F8 — workflowListRenameConfirm
  ///
  /// In en, this message translates to:
  /// **'Rename'**
  String get workflowListRenameConfirm;

  /// Plan 34, F8 — workflowRemedyOnWeb
  ///
  /// In en, this message translates to:
  /// **'{action}: open this run on the web — it is done there.'**
  String workflowRemedyOnWeb(String action);

  /// Plan 34, F8 — workflowRunDiagnosis
  ///
  /// In en, this message translates to:
  /// **'Probable cause: {cause}'**
  String workflowRunDiagnosis(String cause);

  /// Plan 34, F8 — workflowRunFormNoFolder
  ///
  /// In en, this message translates to:
  /// **'Choose a folder'**
  String get workflowRunFormNoFolder;

  /// Plan 34, F8 — workflowRunFormPickSpec
  ///
  /// In en, this message translates to:
  /// **'Pick the spec'**
  String get workflowRunFormPickSpec;

  /// Plan 34, F8 — workflowTemplatesBack
  ///
  /// In en, this message translates to:
  /// **'The models'**
  String get workflowTemplatesBack;

  /// Plan 34, F8 — workflowTemplatesEmpty
  ///
  /// In en, this message translates to:
  /// **'There is no model to run.'**
  String get workflowTemplatesEmpty;

  /// Plan 34, F8 — workflowTemplatesMenuEntry
  ///
  /// In en, this message translates to:
  /// **'Run a model'**
  String get workflowTemplatesMenuEntry;

  /// Plan 34, F8 — workflowTemplatesHelpBody
  ///
  /// In en, this message translates to:
  /// **'Each model is a workflow of the product: you fill in its form and it runs on the folder you chose, batch after batch, each one verified and committed on a branch of its own. The same form sent twice starts one run only. Nothing is ever pushed — pushing is yours. {agent} works in the sessions the run opens.'**
  String workflowTemplatesHelpBody(String agent);

  /// Plan 34, F8 — decisionsCardConsequence
  ///
  /// In en, this message translates to:
  /// **'What it does: {consequence}'**
  String decisionsCardConsequence(String consequence);

  /// Plan 34, F8 — decisionsListTooMany
  ///
  /// In en, this message translates to:
  /// **'The proposed list has more than {max} items: cut it to run.'**
  String decisionsListTooMany(String max);

  /// Plan 34, F8 — decisionsListCount
  ///
  /// In en, this message translates to:
  /// **'{count} item(s)'**
  String decisionsListCount(int count);

  /// Plan 34, F8 — decisionsListCountOf
  ///
  /// In en, this message translates to:
  /// **'{count} of at most {max} item(s)'**
  String decisionsListCountOf(int count, int max);

  /// Plan 35, F5 — what an answer step came to, and a workflow in conflict
  ///
  /// In en, this message translates to:
  /// **'Answered by the workflow, with the answer it was written with.'**
  String get workflowAnsweredFixed;

  /// Plan 35, F5 — what an answer step came to, and a workflow in conflict
  ///
  /// In en, this message translates to:
  /// **'Answered by the responder of the workflow.'**
  String get workflowAnsweredResponder;

  /// Plan 35, F5 — what an answer step came to, and a workflow in conflict
  ///
  /// In en, this message translates to:
  /// **'The person answered first: the step had nothing left to do.'**
  String get workflowAnsweredPerson;

  /// Plan 35, F5 — what an answer step came to, and a workflow in conflict
  ///
  /// In en, this message translates to:
  /// **'Handed back to the person: {reason}'**
  String workflowAnsweredHandedOver(String reason);

  /// Plan 35, F5 — what an answer step came to, and a workflow in conflict
  ///
  /// In en, this message translates to:
  /// **'In conflict with {workflows} — narrow a trigger on the web.'**
  String workflowConflictBadge(String workflows);

  /// Plan 36, F5 — The title of the flow screen
  ///
  /// In en, this message translates to:
  /// **'Flow'**
  String get workflowFlowTitle;

  /// Plan 36, F5 — The entry of the run screen that opens its flow
  ///
  /// In en, this message translates to:
  /// **'Flow'**
  String get workflowFlowOpen;

  /// Plan 36, F5 — The choice of a workflow's sheet that draws its flow
  ///
  /// In en, this message translates to:
  /// **'View the flow'**
  String get workflowFlowView;

  /// Plan 36, F5 — The help of a run's flow
  ///
  /// In en, this message translates to:
  /// **'The steps of this run drawn as a flow, in the places the web draws them. Each step says what it is and where the run stands on it — in colour, icon and words; the legend explains them. Pinch and drag to move around, and “Fit” brings the whole flow back. Tap a step to see its executions and, when it failed, what can be done about it. The drawing follows the run as it goes.'**
  String get workflowFlowHelpBody;

  /// Plan 36, F5 — The help of a workflow's flow
  ///
  /// In en, this message translates to:
  /// **'The steps of this workflow drawn as a flow — the active version, or the latest when none is active. Read only: the flow is edited on the web. Pinch and drag to move around, and “Fit” brings the whole flow back; the legend explains what each shape and line means.'**
  String get workflowFlowWorkflowHelpBody;

  /// Plan 36, F5 — Under the flow of a workflow
  ///
  /// In en, this message translates to:
  /// **'Read only — the flow is edited on the web.'**
  String get workflowFlowReadOnly;

  /// Plan 36, F5 — While the flow loads
  ///
  /// In en, this message translates to:
  /// **'Loading the drawing…'**
  String get workflowFlowLoading;

  /// Plan 36, F5 — A flow with nothing to draw
  ///
  /// In en, this message translates to:
  /// **'Nothing to draw yet.'**
  String get workflowFlowEmpty;

  /// Plan 36, F5 — Why a flow has nothing to draw
  ///
  /// In en, this message translates to:
  /// **'This version has no flow to draw — its text does not read as a workflow. Open it on the web to fix it.'**
  String get workflowFlowEmptyBody;

  /// Plan 36, F5 — The flow kept while offline
  ///
  /// In en, this message translates to:
  /// **'Offline — this is the last drawing. It is read again when the connection returns.'**
  String get workflowFlowOffline;

  /// Plan 36, F5 — The button that zooms the flow back to the whole drawing
  ///
  /// In en, this message translates to:
  /// **'Fit the whole flow'**
  String get workflowFlowFit;

  /// Plan 36, F5 — The button and the title of the legend
  ///
  /// In en, this message translates to:
  /// **'Legend'**
  String get workflowFlowLegend;

  /// Plan 36, F5 — A section of the legend
  ///
  /// In en, this message translates to:
  /// **'Kinds of step'**
  String get workflowFlowLegendKinds;

  /// Plan 36, F5 — A section of the legend
  ///
  /// In en, this message translates to:
  /// **'Kinds of link'**
  String get workflowFlowLegendEdges;

  /// Plan 36, F5 — A section of the legend
  ///
  /// In en, this message translates to:
  /// **'States in a run'**
  String get workflowFlowLegendStates;

  /// Plan 36, F5 — Legend: what a next link means
  ///
  /// In en, this message translates to:
  /// **'the step that follows'**
  String get workflowFlowLegendNext;

  /// Plan 36, F5 — Legend: what a branch means
  ///
  /// In en, this message translates to:
  /// **'taken when its condition holds'**
  String get workflowFlowLegendBranch;

  /// Plan 36, F5 — Legend: what an otherwise link means
  ///
  /// In en, this message translates to:
  /// **'taken when no condition before it holds'**
  String get workflowFlowLegendElse;

  /// Plan 36, F5 — Legend: what a loop back means
  ///
  /// In en, this message translates to:
  /// **'goes back, at most the number of visits shown'**
  String get workflowFlowLegendLoopBack;

  /// Plan 36, F5 — Legend: what an error link means
  ///
  /// In en, this message translates to:
  /// **'taken when the step fails'**
  String get workflowFlowLegendError;

  /// Plan 36, F5 — Legend: what an exhausted link means
  ///
  /// In en, this message translates to:
  /// **'taken when the step used up its visits'**
  String get workflowFlowLegendExhausted;

  /// Plan 36, F5 — Kind of node
  ///
  /// In en, this message translates to:
  /// **'Trigger'**
  String get workflowFlowKindTrigger;

  /// Plan 36, F5 — Kind of node
  ///
  /// In en, this message translates to:
  /// **'Session'**
  String get workflowFlowKindSession;

  /// Plan 36, F5 — Kind of node
  ///
  /// In en, this message translates to:
  /// **'Decision'**
  String get workflowFlowKindHuman;

  /// Plan 36, F5 — Kind of node
  ///
  /// In en, this message translates to:
  /// **'Notice'**
  String get workflowFlowKindNotify;

  /// Plan 36, F5 — Kind of node
  ///
  /// In en, this message translates to:
  /// **'Wait'**
  String get workflowFlowKindWait;

  /// Plan 36, F5 — Kind of node
  ///
  /// In en, this message translates to:
  /// **'Check'**
  String get workflowFlowKindCheck;

  /// Plan 36, F5 — Kind of node
  ///
  /// In en, this message translates to:
  /// **'Child run'**
  String get workflowFlowKindRun;

  /// Plan 36, F5 — Kind of node
  ///
  /// In en, this message translates to:
  /// **'Answer'**
  String get workflowFlowKindAnswer;

  /// Plan 36, F5 — Kind of node
  ///
  /// In en, this message translates to:
  /// **'Group'**
  String get workflowFlowKindGroup;

  /// Plan 36, F5 — Kind of node
  ///
  /// In en, this message translates to:
  /// **'End'**
  String get workflowFlowKindEnd;

  /// Plan 36, F5 — Kind of node
  ///
  /// In en, this message translates to:
  /// **'Failure'**
  String get workflowFlowKindFail;

  /// Plan 36, F5 — Kind of node
  ///
  /// In en, this message translates to:
  /// **'Missing step'**
  String get workflowFlowKindMissing;

  /// Plan 36, F5 — Kind of node
  ///
  /// In en, this message translates to:
  /// **'Step'**
  String get workflowFlowKindStep;

  /// Plan 36, F5 — State of a node in a run (D-15)
  ///
  /// In en, this message translates to:
  /// **'Done'**
  String get workflowFlowStateDone;

  /// Plan 36, F5 — State of a node in a run (D-15)
  ///
  /// In en, this message translates to:
  /// **'Running'**
  String get workflowFlowStateRunning;

  /// Plan 36, F5 — State of a node in a run (D-15)
  ///
  /// In en, this message translates to:
  /// **'Waiting for you'**
  String get workflowFlowStateWaiting;

  /// Plan 36, F5 — State of a node in a run (D-15)
  ///
  /// In en, this message translates to:
  /// **'Failed'**
  String get workflowFlowStateFailed;

  /// Plan 36, F5 — State of a node in a run (D-15)
  ///
  /// In en, this message translates to:
  /// **'Skipped'**
  String get workflowFlowStateSkipped;

  /// Plan 36, F5 — State of a node in a run (D-15)
  ///
  /// In en, this message translates to:
  /// **'Not run'**
  String get workflowFlowStateNotRun;

  /// Plan 36, F5 — Kind of link
  ///
  /// In en, this message translates to:
  /// **'next'**
  String get workflowFlowEdgeNext;

  /// Plan 36, F5 — Kind of link
  ///
  /// In en, this message translates to:
  /// **'if'**
  String get workflowFlowEdgeBranch;

  /// Plan 36, F5 — Kind of link
  ///
  /// In en, this message translates to:
  /// **'otherwise'**
  String get workflowFlowEdgeElse;

  /// Plan 36, F5 — Kind of link
  ///
  /// In en, this message translates to:
  /// **'back'**
  String get workflowFlowEdgeLoopBack;

  /// Plan 36, F5 — Kind of link
  ///
  /// In en, this message translates to:
  /// **'on error'**
  String get workflowFlowEdgeError;

  /// Plan 36, F5 — Kind of link
  ///
  /// In en, this message translates to:
  /// **'when exhausted'**
  String get workflowFlowEdgeExhausted;

  /// Plan 36, F5 — What a screen reader says of a node without a run
  ///
  /// In en, this message translates to:
  /// **'{name} — {kind}'**
  String workflowFlowNodeLabel(String name, String kind);

  /// Plan 36, F5 — What a screen reader says of a node in a run
  ///
  /// In en, this message translates to:
  /// **'{name} — {kind}, {state}'**
  String workflowFlowNodeLabelState(String name, String kind, String state);

  /// Plan 36, F5 — The validation errors of a node
  ///
  /// In en, this message translates to:
  /// **'Errors: {count}'**
  String workflowFlowNodeErrors(int count);

  /// Plan 36, F5 — A closed group
  ///
  /// In en, this message translates to:
  /// **'{count} steps inside'**
  String workflowFlowNodeSteps(int count);

  /// Plan 36, F5 — A node no run reaches
  ///
  /// In en, this message translates to:
  /// **'No run reaches this step'**
  String get workflowFlowNodeUnreachable;

  /// Plan 36, F5 — The node the run is at
  ///
  /// In en, this message translates to:
  /// **'Is here'**
  String get workflowFlowNodeHere;

  /// Plan 36, F5 — How many times the run went through a node
  ///
  /// In en, this message translates to:
  /// **'×{count}'**
  String workflowFlowNodeVisits(int count);

  /// Plan 36, F5 — The batch selector of a run's flow
  ///
  /// In en, this message translates to:
  /// **'Batch'**
  String get workflowFlowBatch;

  /// Plan 36, F5 — One batch in the selector
  ///
  /// In en, this message translates to:
  /// **'{label} — {status}'**
  String workflowFlowBatchItem(String label, String status);

  /// Plan 36, F5 — A batch of a repeat, which has no label
  ///
  /// In en, this message translates to:
  /// **'Iteration {index}'**
  String workflowFlowBatchIteration(int index);

  /// Plan 36, F5 — The executions of a node, in its sheet
  ///
  /// In en, this message translates to:
  /// **'Executions'**
  String get workflowFlowExecutions;

  /// Plan 36, F5 — A node with no execution
  ///
  /// In en, this message translates to:
  /// **'This step has not run.'**
  String get workflowFlowNoExecutions;

  /// Plan 36, F5 — The remediations of a failed node
  ///
  /// In en, this message translates to:
  /// **'What can be done'**
  String get workflowFlowRemediations;

  /// Plan 36, F5 — The question before a destructive remediation
  ///
  /// In en, this message translates to:
  /// **'{action}?'**
  String workflowFlowConfirmTitle(String action);

  /// Plan 36, F5 — A node of an imported run
  ///
  /// In en, this message translates to:
  /// **'An imported run: its history only — nothing to remedy here.'**
  String get workflowFlowImported;

  /// Plan 36, F5 — A remediation another screen applied first (409)
  ///
  /// In en, this message translates to:
  /// **'Already applied: {action}, by you, {from}, {ago} ago. The run was read again.'**
  String workflowFlowStaleApplied(String action, String from, String ago);

  /// Plan 36, F5 — Where a remediation was applied from
  ///
  /// In en, this message translates to:
  /// **'on the web'**
  String get workflowFlowStaleFromWeb;

  /// Plan 36, F5 — Where a remediation was applied from
  ///
  /// In en, this message translates to:
  /// **'on the phone'**
  String get workflowFlowStaleFromMobile;

  /// Plan 36, F5 — Where a remediation was applied from
  ///
  /// In en, this message translates to:
  /// **'by the profile of the run'**
  String get workflowFlowStaleFromProfile;

  /// Plan 36, F5 — Where a remediation was applied from
  ///
  /// In en, this message translates to:
  /// **'on another screen'**
  String get workflowFlowStaleFromElsewhere;

  /// A live session the workflow assistant of the web editor opened (plan 38)
  ///
  /// In en, this message translates to:
  /// **'Workflow assistant'**
  String get folderSessionAssistant;

  /// Plan 41, B-14 — Opens the panel of a failed run in the browser, where it is fixed
  ///
  /// In en, this message translates to:
  /// **'Open on the web'**
  String get workflowRunOpenOnWeb;

  /// Plan 41, B-14 — Nothing on the phone opens a page of the web
  ///
  /// In en, this message translates to:
  /// **'No app on this phone opens this address.'**
  String get openOnWebFailed;

  /// Plan 37, F4 — the heading of the schedule in a workflow sheet
  ///
  /// In en, this message translates to:
  /// **'Schedule'**
  String get workflowScheduleHeading;

  /// Plan 37, F4 — the next time of a schedule, in the viewer zone
  ///
  /// In en, this message translates to:
  /// **'Next: {time}'**
  String workflowScheduleNext(String time);

  /// Plan 37, F4 — no next time while every workflow is paused
  ///
  /// In en, this message translates to:
  /// **'Nothing is scheduled while your workflows are paused.'**
  String get workflowSchedulePaused;

  /// Plan 37, F4 — the last time a schedule fired
  ///
  /// In en, this message translates to:
  /// **'Last: {time}'**
  String workflowScheduleLast(String time);

  /// Plan 37, F4 — a schedule that never fired
  ///
  /// In en, this message translates to:
  /// **'Has not run on schedule yet'**
  String get workflowScheduleNeverFired;

  /// Plan 37, F4 — how many times of a schedule did not run
  ///
  /// In en, this message translates to:
  /// **'Missed: {count}'**
  String workflowScheduleMissed(int count);

  /// Plan 37, F4 — the list of the missed times
  ///
  /// In en, this message translates to:
  /// **'Times that did not run'**
  String get workflowScheduleMissedTitle;

  /// Plan 37, F4 — what a missed time means
  ///
  /// In en, this message translates to:
  /// **'A time that could not run is skipped, never caught up. The newest first; the 20 most recent are kept here, every one in the audit trail.'**
  String get workflowScheduleMissedHelp;

  /// Plan 37, F4 — how many earlier times a miss skipped
  ///
  /// In en, this message translates to:
  /// **'and {count} more'**
  String workflowScheduleAndMore(int count);

  /// Plan 37, F4 — the zone of the workflow; the times are in the viewer zone
  ///
  /// In en, this message translates to:
  /// **'The time zone of the workflow is {zone}; the times are shown in yours.'**
  String workflowScheduleZoneTip(String zone);

  /// Plan 37, F4 — why a scheduled time did not run
  ///
  /// In en, this message translates to:
  /// **'The server was off'**
  String get workflowMissReasonBackendDown;

  /// Plan 37, F4 — why a scheduled time did not run
  ///
  /// In en, this message translates to:
  /// **'A run was still going'**
  String get workflowMissReasonConcurrency;

  /// Plan 37, F4 — why a scheduled time did not run
  ///
  /// In en, this message translates to:
  /// **'Workflows were paused'**
  String get workflowMissReasonPaused;

  /// Plan 37, F4 — why a scheduled time did not run
  ///
  /// In en, this message translates to:
  /// **'The runs of the hour were used up'**
  String get workflowMissReasonRate;

  /// Plan 37, F4 — why a scheduled time did not run
  ///
  /// In en, this message translates to:
  /// **'Another run held the folder'**
  String get workflowMissReasonWorkspaceBusy;

  /// Plan 37, F4 — a reason this build does not know
  ///
  /// In en, this message translates to:
  /// **'Another reason'**
  String get workflowMissReasonUnknown;

  /// Plan 37, F4 — the remediation that ignores a failed delivery
  ///
  /// In en, this message translates to:
  /// **'Ignore and continue'**
  String get workflowRemediationIgnoreAndContinue;

  /// Plan 37, F4 — the channel of a failed delivery, and what happened
  ///
  /// In en, this message translates to:
  /// **'{channel}: {outcome}'**
  String workflowDeliveryVia(String channel, String outcome);

  /// Plan 37, F4 — the mail channel of a delivery
  ///
  /// In en, this message translates to:
  /// **'Email'**
  String get workflowDeliveryMail;

  /// Plan 37, F4 — the webhook channel of a delivery
  ///
  /// In en, this message translates to:
  /// **'Webhook'**
  String get workflowDeliveryWebhook;

  /// Plan 37, F4 — a channel this build does not know
  ///
  /// In en, this message translates to:
  /// **'Delivery'**
  String get workflowDeliveryChannel;

  /// Plan 37, F4 — what happened to a delivery
  ///
  /// In en, this message translates to:
  /// **'the server refused it'**
  String get workflowDeliveryOutcomeRefused;

  /// Plan 37, F4 — what happened to a delivery
  ///
  /// In en, this message translates to:
  /// **'the server could not be reached'**
  String get workflowDeliveryOutcomeUnreachable;

  /// Plan 37, F4 — what happened to a delivery
  ///
  /// In en, this message translates to:
  /// **'no answer in time'**
  String get workflowDeliveryOutcomeTimeout;

  /// Plan 37, F4 — what happened to a delivery
  ///
  /// In en, this message translates to:
  /// **'the server answered {status}'**
  String workflowDeliveryOutcomeStatus(String status);

  /// Plan 37, F4 — what happened to a delivery
  ///
  /// In en, this message translates to:
  /// **'whether it arrived is not known'**
  String get workflowDeliveryOutcomeUnknown;

  /// Plan 37, F4 — what happened to a delivery
  ///
  /// In en, this message translates to:
  /// **'refused before sending — the address, the mail settings or the allowlist changed'**
  String get workflowDeliveryOutcomeRefusedByPolicy;

  /// Plan 37, F4 — what happened to a delivery
  ///
  /// In en, this message translates to:
  /// **'the answer was larger than this installation accepts'**
  String get workflowDeliveryOutcomeResponseTooLarge;

  /// Plan 37, F4 — an outcome this build does not know
  ///
  /// In en, this message translates to:
  /// **'another failure ({outcome})'**
  String workflowDeliveryOutcomeOther(String outcome);

  /// Plan 37, F4 — the server has no mail server
  ///
  /// In en, this message translates to:
  /// **'Mail is not set up on this server, so nothing can be sent. Whoever runs the server sets the mail server in Settings → Environment variables.'**
  String get mailErrorNotConfigured;

  /// Plan 37, F4 — the server knows no verified address of the person
  ///
  /// In en, this message translates to:
  /// **'The server has not seen your verified email address yet. Sign out and sign in again, then try once more.'**
  String get mailErrorNoAddress;

  /// Plan 37, F4 — the mail server did not take the mail
  ///
  /// In en, this message translates to:
  /// **'The mail server did not take the mail ({outcome}). Check the mail server settings, then try again in a moment.'**
  String mailErrorSendFailed(String outcome);

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'Email'**
  String get mailSettingsTitle;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'Where the mail of your workflows goes, and a test to see it arrive.'**
  String get mailSettingsPurpose;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'Reading the mail settings…'**
  String get mailSettingsLoading;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'Mail on this server'**
  String get mailSettingsStateLabel;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'Whether this server has a mail server to send through. Without one the backend still runs, and every workflow that sends mail is invalid.'**
  String get mailSettingsStateTip;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'On'**
  String get mailSettingsOn;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'Off'**
  String get mailSettingsOff;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'This server has a mail server: your workflows can mail you.'**
  String get mailSettingsOnHelp;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'No mail server is set. Whoever runs this machine sets it in Environment variables, in the group “Email and webhooks”; until then, every workflow that sends mail is invalid.'**
  String get mailSettingsMissingServer;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'Your address'**
  String get mailSettingsAddressLabel;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'The address your identity provider verified for you, from your most recent sign-in.'**
  String get mailSettingsAddressTip;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'It is the only possible destination: a workflow mails you and nobody else.'**
  String get mailSettingsOnlyDestination;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'Not known yet'**
  String get mailSettingsNoAddress;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'The server has not seen a verified email address of yours. Sign out and sign in again; if it stays empty, your identity provider does not say your address is verified.'**
  String get mailSettingsMissingAddress;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'Last test'**
  String get mailSettingsLastTestLabel;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'When you last sent yourself a test email from this screen or from the app.'**
  String get mailSettingsLastTestTip;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'Never sent'**
  String get mailSettingsNeverTested;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'Send a test email'**
  String get mailSettingsTestSend;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'Sending…'**
  String get mailSettingsTestSending;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'Again in {seconds} s'**
  String mailSettingsTestWait(String seconds);

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'Sends one short email to your address, in the language on screen — one every 30 seconds.'**
  String get mailSettingsTestTip;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'The server took the test email to {address}. It should arrive in a moment — look in the spam folder too.'**
  String mailSettingsTestSent(String address);

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'One test every 30 seconds. Again in {seconds} s.'**
  String mailSettingsTestRateLimited(String seconds);

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'A workflow step “Send an email” mails the owner of the workflow, and nobody else: the address is the one your identity provider verified, never one written in the workflow. The body is Markdown, sent as safe HTML with a plain-text copy.'**
  String get mailSettingsHelpWhat;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'On: this server has a mail server. Off: it has none — the mail server is set in Environment variables, group “Email and webhooks”, by whoever runs the machine. Your address appears after a sign-in that carried a verified email.'**
  String get mailSettingsHelpStates;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'Every email sent and every test is written to the audit trail with a digest of the address, never the address itself. The password of the mail server stays in a file on the server.'**
  String get mailSettingsHelpNotRecorded;

  /// Plan 37, F4 — the email screen
  ///
  /// In en, this message translates to:
  /// **'Help'**
  String get mailSettingsHelpOpen;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'Webhooks'**
  String get webhookSettingsTitle;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'The addresses your workflows may call with the step “Call a webhook”.'**
  String get webhookSettingsPurpose;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'The list comes from the allowlist file of the installation: only whoever runs this machine changes it.'**
  String get webhookSettingsSource;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'Read-only'**
  String get webhookSettingsReadOnly;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'Changing a webhook is editing the webhooks: section of the allowlist file on the machine; the server reads it again on SIGHUP.'**
  String get webhookSettingsReadOnlyTip;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'Reading the webhooks…'**
  String get webhookSettingsLoading;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'Webhooks you may call'**
  String get webhookSettingsCaption;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'{count} webhooks'**
  String webhookSettingsCount(int count);

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'Name'**
  String get webhookSettingsLabel;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'The name the installation gave the webhook.'**
  String get webhookSettingsLabelTip;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'Origin'**
  String get webhookSettingsOrigin;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'Scheme, host and port: an address of this webhook starts with exactly this.'**
  String get webhookSettingsOriginTip;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'Path prefix'**
  String get webhookSettingsPathPrefix;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'The path of an address of this webhook has to be under this prefix.'**
  String get webhookSettingsPathPrefixTip;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'Fixed headers'**
  String get webhookSettingsHeaders;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'Headers the server adds to every call. Only their names are shown: the values, secrets included, never leave the server.'**
  String get webhookSettingsHeadersTip;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'None'**
  String get webhookSettingsNoHeaders;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'No webhook for you'**
  String get webhookSettingsEmpty;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'Whoever runs this machine lists webhooks in the webhooks: section of the allowlist file, naming who may use each one. Until one names you, a workflow cannot call any address.'**
  String get webhookSettingsEmptyHelp;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'A workflow step “Call a webhook” sends a POST or a PUT to an address inside one of these entries — the origin exactly, the path under its prefix. Any other address makes the workflow invalid.'**
  String get webhookSettingsHelpWhat;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'The list shows only the entries that name you. A redirect is followed only to another address of the list, and the fixed headers are not sent after one.'**
  String get webhookSettingsHelpStates;

  /// Plan 37, F4 — the webhooks list of the email screen
  ///
  /// In en, this message translates to:
  /// **'Every call is written to the audit trail with the entry, the status and the size of the answer — never the body nor a header value.'**
  String get webhookSettingsHelpNotRecorded;

  /// Plan 37, F4 — the title of the email screen, and its entry in the side menu
  ///
  /// In en, this message translates to:
  /// **'Email and webhooks'**
  String get mailScreenTitle;
}

class _AppLocalizationsDelegate extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) => <String>['en', 'pt'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'en':
      return AppLocalizationsEn();
    case 'pt':
      return AppLocalizationsPt();
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}

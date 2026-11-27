# remote-claude — shell integration for bash (plan 12, B-15, D-12).
#
# Started as `bash --init-file <this> -i`: bash then reads this file instead of ~/.bashrc, so it
# reads the user's own startup files first — the login ones when the profile asked for a login
# shell — and only then marks each command with OSC 633 sequences. The marks are cooperative: they
# serve the screen (command decorations, navigation, the current directory) and never the trail.
# The backend does not read them.

if [ -n "${__rc_si_loaded-}" ]; then
  return
fi
__rc_si_loaded=1

if [ "${REMOTE_CLAUDE_SHELL_LOGIN-}" = "1" ]; then
  unset REMOTE_CLAUDE_SHELL_LOGIN
  if [ -r /etc/profile ]; then . /etc/profile; fi
  if [ -r "$HOME/.bash_profile" ]; then
    . "$HOME/.bash_profile"
  elif [ -r "$HOME/.bash_login" ]; then
    . "$HOME/.bash_login"
  elif [ -r "$HOME/.profile" ]; then
    . "$HOME/.profile"
  fi
else
  if [ -r "$HOME/.bashrc" ]; then . "$HOME/.bashrc"; fi
fi

# A value inside a mark: backslash, `;` and control characters escaped as `\xHH`.
__rc_si_escape() {
  local value="${1//\\/\\\\}"
  value="${value//;/\\x3b}"
  value="${value//$'\n'/\\x0a}"
  value="${value//$'\r'/\\x0d}"
  value="${value//$'\e'/\\x1b}"
  value="${value//$'\a'/\\x07}"
  builtin printf '%s' "$value"
}

__rc_si_at_prompt=0
__rc_si_ran=0
__rc_si_user_prompt_command="${PROMPT_COMMAND-}"

__rc_si_restore_status() {
  return "$1"
}

__rc_si_precmd() {
  local status=$?
  if [ "$__rc_si_ran" = 1 ]; then
    builtin printf '\e]633;D;%s\a' "$status"
  fi
  __rc_si_ran=0
  if [ -n "$__rc_si_user_prompt_command" ]; then
    __rc_si_restore_status "$status"
    eval "$__rc_si_user_prompt_command"
  fi
  case "$PS1" in
    *'633;A'*) ;;
    *) PS1='\[\e]633;A\a\]'"$PS1"'\[\e]633;B\a\]' ;;
  esac
  builtin printf '\e]633;P;Cwd=%s\a' "$(__rc_si_escape "$PWD")"
  __rc_si_at_prompt=1
}

__rc_si_preexec() {
  if [ "$__rc_si_at_prompt" != 1 ] || [ "$BASH_COMMAND" = "__rc_si_precmd" ]; then
    return
  fi
  __rc_si_at_prompt=0
  __rc_si_ran=1
  local line
  line="$(HISTTIMEFORMAT='' builtin history 1)"
  line="${line#"${line%%[![:space:]]*}"}"
  line="${line#*[[:space:]]}"
  line="${line#"${line%%[![:space:]]*}"}"
  builtin printf '\e]633;E;%s\a\e]633;C\a' "$(__rc_si_escape "${line:-$BASH_COMMAND}")"
}

# A DEBUG trap the user already set is theirs: without ours, the screen gets prompts and the
# directory, and no per-command marks — never a broken trap.
if [ -z "$(trap -p DEBUG)" ]; then
  trap '__rc_si_preexec' DEBUG
fi
PROMPT_COMMAND='__rc_si_precmd'

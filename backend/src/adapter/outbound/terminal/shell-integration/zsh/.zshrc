# remote-claude — see .zshenv. The user's .zshrc first, then the marks.
ZDOTDIR="$__rc_si_user_zdotdir"
[[ -r "$ZDOTDIR/.zshrc" ]] && source "$ZDOTDIR/.zshrc"
__rc_si_user_zdotdir="$ZDOTDIR"
ZDOTDIR="$__rc_si_zdotdir"

if [[ -z "${__rc_si_loaded-}" ]]; then
  __rc_si_loaded=1
  __rc_si_ran=0
  __rc_si_status=0

  __rc_si_escape() {
    local value="${1//\\/\\\\}"
    value="${value//;/\\x3b}"
    value="${value//$'\n'/\\x0a}"
    value="${value//$'\r'/\\x0d}"
    value="${value//$'\e'/\\x1b}"
    print -rn -- "$value"
  }
  __rc_si_capture_status() {
    __rc_si_status=$?
  }
  __rc_si_precmd() {
    if (( __rc_si_ran )); then
      print -rn -- $'\e]633;D;'"$__rc_si_status"$'\a'
    fi
    __rc_si_ran=0
    print -rn -- $'\e]633;P;Cwd='"$(__rc_si_escape "$PWD")"$'\a'
    [[ "$PS1" == *'633;A'* ]] || PS1=$'%{\e]633;A\a%}'"$PS1"$'%{\e]633;B\a%}'
  }
  __rc_si_preexec() {
    __rc_si_ran=1
    print -rn -- $'\e]633;E;'"$(__rc_si_escape "$1")"$'\a\e]633;C\a'
  }
  precmd_functions=(__rc_si_capture_status $precmd_functions __rc_si_precmd)
  preexec_functions+=(__rc_si_preexec)
fi

if [[ ! -o login ]]; then
  ZDOTDIR="$__rc_si_user_zdotdir"
fi

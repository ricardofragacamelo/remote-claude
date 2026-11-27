# remote-claude — see .zshenv.
ZDOTDIR="$__rc_si_user_zdotdir"
[[ -r "$ZDOTDIR/.zprofile" ]] && source "$ZDOTDIR/.zprofile"
__rc_si_user_zdotdir="$ZDOTDIR"
ZDOTDIR="$__rc_si_zdotdir"

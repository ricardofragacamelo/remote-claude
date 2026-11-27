# remote-claude — see .zshenv. The last file of a login shell: ZDOTDIR goes back to the user's.
ZDOTDIR="$__rc_si_user_zdotdir"
[[ -r "$ZDOTDIR/.zlogin" ]] && source "$ZDOTDIR/.zlogin"
unset __rc_si_zdotdir __rc_si_user_zdotdir

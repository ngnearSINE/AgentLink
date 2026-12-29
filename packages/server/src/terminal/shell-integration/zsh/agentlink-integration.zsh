if [[ -n "${_AGENTLINK_ZSH_INTEGRATION_LOADED-}" ]]; then
  return
fi
typeset -g _AGENTLINK_ZSH_INTEGRATION_LOADED=1

autoload -Uz add-zsh-hook

typeset -g _AGENTLINK_ZSH_COMMAND_ACTIVE=0

function _agentlink_osc633() {
  printf '\e]633;%s\a' "$1"
}

function _agentlink_precmd() {
  local command_status=$?
  if [[ "$_AGENTLINK_ZSH_COMMAND_ACTIVE" == "1" ]]; then
    _agentlink_osc633 "D;${command_status}"
    _AGENTLINK_ZSH_COMMAND_ACTIVE=0
  fi
  printf '\e]2;%s\a' "${PWD/#$HOME/~}"
  _agentlink_osc633 "A"
}

function _agentlink_preexec() {
  _AGENTLINK_ZSH_COMMAND_ACTIVE=1
  _agentlink_osc633 "B"
  _agentlink_osc633 "C"
  printf '\e]2;%s\a' "$1"
}

add-zsh-hook precmd _agentlink_precmd
add-zsh-hook preexec _agentlink_preexec

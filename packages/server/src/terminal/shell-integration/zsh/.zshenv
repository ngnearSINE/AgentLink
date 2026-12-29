typeset -g AGENTLINK_SHELL_INTEGRATION_DIR="${${(%):-%N}:A:h}"

if [[ -n "${AGENTLINK_ZSH_ZDOTDIR-}" ]]; then
  export ZDOTDIR="${AGENTLINK_ZSH_ZDOTDIR}"
else
  unset ZDOTDIR
fi

if [[ -n "${ZDOTDIR-}" ]]; then
  if [[ -f "${ZDOTDIR}/.zshenv" ]]; then
    source "${ZDOTDIR}/.zshenv"
  fi
elif [[ -f "${HOME}/.zshenv" ]]; then
  source "${HOME}/.zshenv"
fi

source "${AGENTLINK_SHELL_INTEGRATION_DIR}/agentlink-integration.zsh"

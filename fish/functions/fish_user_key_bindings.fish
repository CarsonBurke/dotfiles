function fish_user_key_bindings
    # fish 4 binds these to the *-token commands, which delete a whole shell
    # token (an entire path or URL). Delete by word instead, stopping at
    # punctuation like / - . _ the way other editors do.
    bind ctrl-delete kill-word
    bind ctrl-backspace backward-kill-word
end

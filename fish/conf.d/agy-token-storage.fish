# Keep the Antigravity CLI sign-in in its own file store instead of the login keyring,
# which stays locked on a headless boot with no graphical login. Mirrors
# ~/.config/environment.d/30-agy-file-token.conf for services and the daemon.
set -gx AGY_CLI_FORCE_FILE_TOKEN_STORAGE 1

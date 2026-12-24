; The server the app unpacked for itself goes with the program; the app brings it again. The collection beside it
; and the music are left where they are.
!macro NSIS_HOOK_POSTUNINSTALL
  SetShellVarContext current
  RMDir /r "$LOCALAPPDATA\${BUNDLEID}\server"
!macroend

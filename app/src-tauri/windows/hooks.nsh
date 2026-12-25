; A new version is put beside the old one, and gets its name as the last thing done: that is one step for Windows, so an
; installer that is cut off, by a full disk or a power cut, leaves a Seedee that opens. Tauri's installer would write
; over the program in place. It is kept from that by its own rule: a file with the same date is left alone.
; The packed server is named after its version, so the new one doesn't touch the old one's, which goes last of all.
Var SeedeeBusy
Var SeedeeFile
Var SeedeeDate
Var SeedeeDone
Var SeedeeTries
Var SeedeeFind
Var SeedeeName

!macro NSIS_HOOK_PREINSTALL
  ; a Seedee that is opened meanwhile sees this name and leaves the installer to it (src/update.rs)
  System::Call 'kernel32::CreateMutexW(p 0, i 0, w "${BUNDLEID}-installing") p .s'
  Pop $SeedeeBusy
  ${If} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
    SetOverwrite on
    File "/oname=${MAINBINARYNAME}.new" "${MAINBINARYSRCPATH}"
    System::Call 'kernel32::CreateFileW(w "$INSTDIR\${MAINBINARYNAME}.new", i 0x80, i 7, p 0, i 3, i 0, p 0) p .s'
    Pop $SeedeeFile
    System::Call 'kernel32::GetFileTime(p $SeedeeFile, p 0, p 0, *l .s)'
    Pop $SeedeeDate
    System::Call 'kernel32::CloseHandle(p $SeedeeFile)'
    System::Call 'kernel32::CreateFileW(w "$INSTDIR\${MAINBINARYNAME}.exe", i 0x100, i 7, p 0, i 3, i 0, p 0) p .s'
    Pop $SeedeeFile
    System::Call 'kernel32::SetFileTime(p $SeedeeFile, p 0, p 0, *l $SeedeeDate)'
    System::Call 'kernel32::CloseHandle(p $SeedeeFile)'
  ${EndIf}
  SetOverwrite ifdiff
!macroend

!macro NSIS_HOOK_POSTINSTALL
  SetOverwrite on
  ${If} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.new"
    !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
    StrCpy $SeedeeTries 0
    ${Do}
      System::Call 'kernel32::MoveFileExW(w "$INSTDIR\${MAINBINARYNAME}.new", w "$INSTDIR\${MAINBINARYNAME}.exe", i 9) i .s'
      Pop $SeedeeDone
      ${If} $SeedeeDone <> 0
        ${ExitDo}
      ${EndIf}
      ; a virus scanner may be reading it
      IntOp $SeedeeTries $SeedeeTries + 1
      ${If} $SeedeeTries > 40
        Delete "$INSTDIR\${MAINBINARYNAME}.new"
        MessageBox MB_OK|MB_ICONSTOP "The new version could not take the place of the old one, which still works. Restart the computer and try again." /SD IDOK
        Abort
      ${EndIf}
      Sleep 250
    ${Loop}
  ${EndIf}
  Delete "$INSTDIR\server.tar.gz" ; as it was called up to 0.5.0
  FindFirst $SeedeeFind $SeedeeName "$INSTDIR\server-*.tar.gz"
  ${DoWhile} $SeedeeName != ""
    ${If} $SeedeeName != "server-${VERSION}.tar.gz"
      Delete "$INSTDIR\$SeedeeName"
    ${EndIf}
    FindNext $SeedeeFind $SeedeeName
  ${Loop}
  FindClose $SeedeeFind
  ; before the new Seedee is opened, which would take this for an installer still at work
  System::Call 'kernel32::CloseHandle(p $SeedeeBusy)'
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  Delete "$INSTDIR\${MAINBINARYNAME}.new"
  Delete "$INSTDIR\server-*.tar.gz" ; also one that an update that was cut off left
!macroend

; The server the app unpacked for itself goes with the program; the app brings it again. The collection beside it
; and the music are left where they are.
!macro NSIS_HOOK_POSTUNINSTALL
  SetShellVarContext current
  RMDir /r "$LOCALAPPDATA\${BUNDLEID}\server"
!macroend

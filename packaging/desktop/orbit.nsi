Unicode true
Name "Orbit"
OutFile "${OUTPUT}"
Icon "orbit.ico"
UninstallIcon "orbit.ico"
InstallDir "$LOCALAPPDATA\Programs\Orbit"
RequestExecutionLevel user
SetCompressor /SOLID lzma
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Orbit"
VIAddVersionKey "LegalCopyright" "Copyright (c) Orbit contributors"
VIAddVersionKey "FileDescription" "Orbit Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"

!include "MUI2.nsh"
!include "x64.nsh"
!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

!define UNINSTALL "Software\Microsoft\Windows\CurrentVersion\Uninstall\Orbit"
!define PROTOCOL "Software\Classes\orbit"
Var stage
Var previous

Function .onInit
  ${IfNot} ${RunningX64}
    Abort "Orbit requires 64-bit Windows."
  ${EndIf}
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Orbit"
  SetRegView 64
FunctionEnd

Section "Orbit"
  SetShellVarContext current
  CreateDirectory "$LOCALAPPDATA\Programs"
  ClearErrors
  GetTempFileName $stage "$LOCALAPPDATA\Programs"
  IfErrors failed
  Delete "$stage"
  StrCpy $previous "$stage.previous"
  ClearErrors
  SetOutPath "$stage"
  File /r "${PAYLOAD}\*"
  WriteUninstaller "$stage\Uninstall.exe"
  FileOpen $0 "$stage\resources\managed-install" w
  IfErrors failed
  FileWrite $0 "Windows Setup"
  FileClose $0
  IfErrors failed

  SetOutPath "$LOCALAPPDATA\Programs"
  IfFileExists "$INSTDIR\*.*" 0 install
  IfFileExists "$INSTDIR\resources\managed-install" 0 occupied
  ClearErrors
  Rename "$INSTDIR" "$previous"
  IfErrors occupied

  install:
    ClearErrors
    Rename "$stage" "$INSTDIR"
    IfErrors restore
    IfFileExists "$previous\Uninstall.exe" 0 +2
    RMDir /r "$previous"
    SetOutPath "$INSTDIR"
    CreateShortcut "$SMPROGRAMS\Orbit.lnk" "$INSTDIR\Orbit.exe"
    WriteRegStr HKCU "${PROTOCOL}" "" "URL:Orbit"
    WriteRegStr HKCU "${PROTOCOL}" "URL Protocol" ""
    WriteRegStr HKCU "${PROTOCOL}\DefaultIcon" "" "$INSTDIR\Orbit.exe,0"
    WriteRegStr HKCU "${PROTOCOL}\shell\open\command" "" '"$INSTDIR\Orbit.exe" "%1"'
    WriteRegStr HKCU "${UNINSTALL}" "DisplayName" "Orbit"
    WriteRegStr HKCU "${UNINSTALL}" "DisplayVersion" "${VERSION}"
    WriteRegStr HKCU "${UNINSTALL}" "DisplayIcon" "$INSTDIR\Orbit.exe"
    WriteRegStr HKCU "${UNINSTALL}" "InstallLocation" "$INSTDIR"
    WriteRegStr HKCU "${UNINSTALL}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
    WriteRegDWORD HKCU "${UNINSTALL}" "NoModify" 1
    WriteRegDWORD HKCU "${UNINSTALL}" "NoRepair" 1
    Goto done

  restore:
    IfFileExists "$previous\Uninstall.exe" 0 failed
    Rename "$previous" "$INSTDIR"
    Goto failed
  occupied:
    RMDir /r "$stage"
    SetErrorLevel 1
    Abort "Close Orbit first. If you placed a portable copy in the install folder, move that copy to another folder."
  failed:
    SetOutPath "$LOCALAPPDATA\Programs"
    StrCmp $stage "" +2
    RMDir /r "$stage"
    SetErrorLevel 1
    Abort "Orbit setup could not finish."
  done:
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  SetRegView 64
  StrCmp "$INSTDIR" "$LOCALAPPDATA\Programs\Orbit" 0 unsafe
  IfFileExists "$INSTDIR\resources\managed-install" 0 unsafe
  ClearErrors
  Delete "$INSTDIR\Orbit.exe"
  IfErrors inUse
  ReadRegStr $0 HKCU "${PROTOCOL}\shell\open\command" ""
  StrCmp $0 '"$INSTDIR\Orbit.exe" "%1"' 0 +2
  DeleteRegKey HKCU "${PROTOCOL}"
  Delete "$SMPROGRAMS\Orbit.lnk"
  DeleteRegKey HKCU "${UNINSTALL}"
  SetOutPath "$LOCALAPPDATA\Programs"
  RMDir /r "$INSTDIR"
  Goto done
  inUse:
    SetErrorLevel 1
    Abort "Close Orbit before uninstalling it."
  unsafe:
    SetErrorLevel 1
    Abort "Orbit Setup could not verify the installation folder."
  done:
SectionEnd

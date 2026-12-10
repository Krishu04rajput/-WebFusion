Unicode true
Name "WEBCORE Desktop Preview"
OutFile "webcore-windows-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\WEBCORE"
RequestExecutionLevel user
SetCompressor /SOLID lzma
Page directory
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

Section
  SetOutPath "$INSTDIR"
  File /r "dist\WEBCORE\*"
  File "..\..\LICENSE"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\WEBCORE"
  CreateShortcut "$SMPROGRAMS\WEBCORE\WEBCORE.lnk" "$INSTDIR\WEBCORE.exe"
  CreateShortcut "$SMPROGRAMS\WEBCORE\Uninstall.lnk" "$INSTDIR\Uninstall.exe"
SectionEnd

Section "Uninstall"
  Delete "$SMPROGRAMS\WEBCORE\WEBCORE.lnk"
  Delete "$SMPROGRAMS\WEBCORE\Uninstall.lnk"
  RMDir "$SMPROGRAMS\WEBCORE"
  Delete "$INSTDIR\WEBCORE.exe"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir /r "$INSTDIR\_internal"
  RMDir "$INSTDIR"
SectionEnd

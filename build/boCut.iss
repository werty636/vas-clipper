; Inno Setup Script для Vas Clipper v3.0.0 (закрытая коммерческая/бесплатная Windows-сборка)
#ifndef REPO_ROOT
  #define REPO_ROOT ".."
#endif
#ifndef BUILD_ROOT
  #define BUILD_ROOT "E:\narezka_data\release_build"
#endif

#define MyAppName "Vas Clipper"
#ifndef MyAppVersion
  #define MyAppVersion "3.1.0"
#endif
#define MyAppPublisher "boCut"
#define MyAppExeName "boCut.exe"

[Setup]
AppId={{8E92D9F4-3B76-4E53-9B2E-7C6413C7A901}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={localappdata}\Programs\boCut
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir={#BUILD_ROOT}\installer
OutputBaseFilename=Vas_Clipper_Setup_v{#MyAppVersion}
SetupIconFile={#REPO_ROOT}\assets\icon.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
Compression=lzma2/fast
SolidCompression=yes
WizardStyle=modern

[Languages]
Name: "russian"; MessagesFile: "compiler:Languages\Russian.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "{#BUILD_ROOT}\dist\desktop.dist\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\assets\icon.ico"
Name: "{group}\{cm:UninstallProgram,{#MyAppName}}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\assets\icon.ico"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

[Code]
const
  WebView2RegKey = 'SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';
  WebView2UserRegKey = 'Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';
  WebView2Url = 'https://go.microsoft.com/fwlink/p/?LinkId=2124703';

function HasWebView2Runtime(): Boolean;
var
  Ver: String;
begin
  Result := False;
  if RegQueryStringValue(HKEY_LOCAL_MACHINE, WebView2RegKey, 'pv', Ver) and (Ver <> '') and (Ver <> '0.0.0.0') then
  begin
    Result := True;
    exit;
  end;
  if RegQueryStringValue(HKEY_CURRENT_USER, WebView2UserRegKey, 'pv', Ver) and (Ver <> '') and (Ver <> '0.0.0.0') then
  begin
    Result := True;
    exit;
  end;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  BootstrapPath: String;
  ResultCode: Integer;
  DownloadOk: Boolean;
begin
  Result := '';
  if HasWebView2Runtime() then
    exit;

  if MsgBox(
    'Для интерфейса Vas Clipper требуется Microsoft Edge WebView2 Runtime.' + #13#10 +
    'Скачать и установить официальный компонент сейчас?',
    mbConfirmation, MB_YESNO) = IDNO then
  begin
    Result := 'Требуется Microsoft Edge WebView2 Runtime (' + WebView2Url + ').';
    exit;
  end;

  BootstrapPath := ExpandConstant('{tmp}\MicrosoftEdgeWebView2Setup.exe');
  DownloadOk := False;
  try
    DownloadTemporaryFile(WebView2Url, 'MicrosoftEdgeWebView2Setup.exe', '', nil);
    DownloadOk := FileExists(BootstrapPath);
  except
    DownloadOk := False;
  end;

  if not DownloadOk then
  begin
    Result := 'Не удалось скачать WebView2 Runtime автоматически. Установите вручную по ссылке: ' + WebView2Url;
    exit;
  end;

  if not Exec(BootstrapPath, '/silent /install', '', SW_SHOW, ewWaitUntilTerminated, ResultCode) or (ResultCode <> 0) then
  begin
    Result := 'Установка Microsoft Edge WebView2 Runtime завершилась с кодом ' + IntToStr(ResultCode) + '. Попробуйте установить вручную: ' + WebView2Url;
  end;
end;

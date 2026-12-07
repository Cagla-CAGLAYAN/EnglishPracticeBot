; Windows installer for English Practice (Inno Setup 6).
; Build the app first (pyinstaller desktop/EnglishPractice.spec), then:
;     ISCC /DAppVersion=2.1.0 desktop\installer.iss
; Output: dist\EnglishPractice-Setup.exe
;
; The voice models are not inside the installer: the "Voices" page lets the learner pick
; Kokoro and/or Supertonic, and the chosen ones are downloaded from their publishers
; (GitHub, Hugging Face) during setup, checked against the SHA-256 below, and stored where
; the app looks for them: %LOCALAPPDATA%\EnglishPractice\models.

#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif
#define AppName "English Practice"
#define AppExe "EnglishPractice.exe"

[Setup]
AppId={{5B373357-EF3F-570E-8CFA-72752A252E49}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher=Cagla-CAGLAYAN
AppPublisherURL=https://github.com/Cagla-CAGLAYAN/EnglishPracticeBot
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\dist
OutputBaseFilename=EnglishPractice-Setup
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
UninstallDisplayIcon={app}\{#AppExe}
UninstallDisplayName={#AppName}

[Messages]
WizardSelectComponents=Voices
SelectComponentsDesc=Which voices should Emma, Jake and Sarah speak with?
SelectComponentsLabel2=These natural voices run on this computer. Pick one or both; they are downloaded during setup. Without one, the app uses the voices built into Windows.
ComponentsDiskSpaceGBLabel=English Practice and the chosen voices need about [gb] GB of disk space.
ComponentsDiskSpaceMBLabel=English Practice and the chosen voices need about [mb] MB of disk space.

[Types]
Name: "voices"; Description: "Choose voices"; Flags: iscustom

[Components]
Name: "app"; Description: "English Practice"; Types: voices; Flags: fixed
Name: "kokoro"; Description: "Kokoro 1.0: 28 English voices, US and UK accents (338 MB download)"; Types: voices; ExtraDiskSpaceRequired: 354000000
Name: "supertonic"; Description: "Supertonic 3: 10 voices, a little more expressive (385 MB download)"; ExtraDiskSpaceRequired: 398000000

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "..\dist\EnglishPractice\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs; Components: app

[Icons]
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\{#AppExe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExe}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#AppExe}"; Description: "{cm:LaunchProgram,{#AppName}}"; Flags: nowait postinstall skipifsilent

[Code]
var
  DownloadPage: TDownloadWizardPage;
  Urls, Targets, Hashes, Temps: TArrayOfString;

function ModelsDir: String;
begin
  Result := ExpandConstant('{localappdata}\EnglishPractice\models');
end;

procedure AddFile(Url, Target, Sha: String);
var
  N: Integer;
begin
  if FileExists(ModelsDir + '\' + Target) then
    exit; { already there from an earlier install }
  N := GetArrayLength(Urls);
  SetArrayLength(Urls, N + 1);
  SetArrayLength(Targets, N + 1);
  SetArrayLength(Hashes, N + 1);
  SetArrayLength(Temps, N + 1);
  Urls[N] := Url;
  Targets[N] := Target;
  Hashes[N] := Sha;
  Temps[N] := 'voice-' + IntToStr(N) + '.part';
end;

procedure ChooseFiles;
begin
  SetArrayLength(Urls, 0);
  SetArrayLength(Targets, 0);
  SetArrayLength(Hashes, 0);
  SetArrayLength(Temps, 0);
  if WizardIsComponentSelected('kokoro') then
  begin
    AddFile('https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx', 'kokoro\kokoro-v1.0.onnx', '7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5');
    AddFile('https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin', 'kokoro\voices-v1.0.bin', 'bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d');
  end;
  if WizardIsComponentSelected('supertonic') then
  begin
    AddFile('https://huggingface.co/Supertone/supertonic-3/resolve/724fb5abbf5502583fb520898d45929e62f02c0b/config.json', 'supertonic-3\config.json', '4099082b107a9d4029849ac76b89eca65e03732660969c2babe5bf308c7357f2');
    AddFile('https://huggingface.co/Supertone/supertonic-3/resolve/724fb5abbf5502583fb520898d45929e62f02c0b/LICENSE', 'supertonic-3\LICENSE', '0d944a9110fed9a9602d60e0423a272903e7bd21ab060490774efc77c2275e9f');
    AddFile('https://huggingface.co/Supertone/supertonic-3/resolve/724fb5abbf5502583fb520898d45929e62f02c0b/onnx/duration_predictor.onnx', 'supertonic-3\onnx\duration_predictor.onnx', 'c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db');
    AddFile('https://huggingface.co/Supertone/supertonic-3/resolve/724fb5abbf5502583fb520898d45929e62f02c0b/onnx/text_encoder.onnx', 'supertonic-3\onnx\text_encoder.onnx', 'c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff');
    AddFile('https://huggingface.co/Supertone/supertonic-3/resolve/724fb5abbf5502583fb520898d45929e62f02c0b/onnx/vector_estimator.onnx', 'supertonic-3\onnx\vector_estimator.onnx', '883ac868ea0275ef0e991524dc64f16b3c0376efd7c320af6b53f5b780d7c61c');
    AddFile('https://huggingface.co/Supertone/supertonic-3/resolve/724fb5abbf5502583fb520898d45929e62f02c0b/onnx/vocoder.onnx', 'supertonic-3\onnx\vocoder.onnx', '085de76dd8e8d5836d6ca66826601f615939218f90e519f70ee8a36ed2a4c4ba');
    AddFile('https://huggingface.co/Supertone/supertonic-3/resolve/724fb5abbf5502583fb520898d45929e62f02c0b/onnx/tts.json', 'supertonic-3\onnx\tts.json', '42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09');
    AddFile('https://huggingface.co/Supertone/supertonic-3/resolve/724fb5abbf5502583fb520898d45929e62f02c0b/onnx/unicode_indexer.json', 'supertonic-3\onnx\unicode_indexer.json', '9bf7346e43883a81f8645c81224f786d43c5b57f3641f6e7671a7d6c493cb24f');
    AddFile('https://huggingface.co/Supertone/supertonic-3/resolve/724fb5abbf5502583fb520898d45929e62f02c0b/voice_styles/F1.json', 'supertonic-3\voice_styles\F1.json', 'bbdec6ee00231c2c742ad05483df5334cab3b52fda3ba38e6a07059c4563dbc2');
    AddFile('https://huggingface.co/Supertone/supertonic-3/resolve/724fb5abbf5502583fb520898d45929e62f02c0b/voice_styles/F2.json', 'supertonic-3\voice_styles\F2.json', '7c722c6a72707b1a77f035d67f0d1351ba187738e06f7683e8c72b1df3477fc6');
    AddFile('https://huggingface.co/Supertone/supertonic-3/resolve/724fb5abbf5502583fb520898d45929e62f02c0b/voice_styles/F3.json', 'supertonic-3\voice_styles\F3.json', '12f6ef2573baa2defa1128069cb59f203e3ab67c92af77b42df8a0e3a2f7c6ab');
    AddFile('https://huggingface.co/Supertone/supertonic-3/resolve/724fb5abbf5502583fb520898d45929e62f02c0b/voice_styles/F4.json', 'supertonic-3\voice_styles\F4.json', 'c2fa764c1225a76dfc3e2c73e8aa4f70d9ee48793860eb34c295fff01c2e032b');
    AddFile('https://huggingface.co/Supertone/supertonic-3/resolve/724fb5abbf5502583fb520898d45929e62f02c0b/voice_styles/F5.json', 'supertonic-3\voice_styles\F5.json', '45966e73316415626cf41a7d1c6f3b4c70dbc1ba2bee5c1978ef0ce33244fc8d');
    AddFile('https://huggingface.co/Supertone/supertonic-3/resolve/724fb5abbf5502583fb520898d45929e62f02c0b/voice_styles/M1.json', 'supertonic-3\voice_styles\M1.json', 'e35604687f5d23694b8e91593a93eec0e4eca6c0b02bb8ed69139ab2ea6b0a5b');
    AddFile('https://huggingface.co/Supertone/supertonic-3/resolve/724fb5abbf5502583fb520898d45929e62f02c0b/voice_styles/M2.json', 'supertonic-3\voice_styles\M2.json', 'b76cbf62bac707c710cf0ae5aba5e31eea1a6339a9734bfae33ab98499534a50');
    AddFile('https://huggingface.co/Supertone/supertonic-3/resolve/724fb5abbf5502583fb520898d45929e62f02c0b/voice_styles/M3.json', 'supertonic-3\voice_styles\M3.json', 'ea1ac35ccb91b0d7ecad533a2fbd0eec10c91513d8951e3b25fbba99954e159b');
    AddFile('https://huggingface.co/Supertone/supertonic-3/resolve/724fb5abbf5502583fb520898d45929e62f02c0b/voice_styles/M4.json', 'supertonic-3\voice_styles\M4.json', 'ca8eefad4fcd989c9379032ff3e50738adc547eeb5e221b82593a6d7b3bac303');
    AddFile('https://huggingface.co/Supertone/supertonic-3/resolve/724fb5abbf5502583fb520898d45929e62f02c0b/voice_styles/M5.json', 'supertonic-3\voice_styles\M5.json', 'dd22b92740314321f8ae11c5e87f8dd60d060f15dd3a632b5adf77f471f77af2');
  end;
end;

function OnDownloadProgress(const Url, FileName: String; const Progress, ProgressMax: Int64): Boolean;
begin
  Result := True;
end;

procedure InitializeWizard;
begin
  DownloadPage := CreateDownloadPage('Downloading voices', 'Getting the voices you chose. This can take a few minutes.', @OnDownloadProgress);
end;

function NextButtonClick(CurPageID: Integer): Boolean;
var
  I: Integer;
begin
  Result := True;
  if CurPageID = wpSelectComponents then
  begin
    // a silent install (also /SUPPRESSMSGBOXES) would answer No here and never get past the page
    if not WizardSilent and not WizardIsComponentSelected('kokoro') and not WizardIsComponentSelected('supertonic') then
      Result := MsgBox('No voice is selected.' + #13#10#13#10 +
        'If you continue, Emma, Jake and Sarah will speak with the robotic voices built into Windows. ' +
        'We recommend downloading at least one voice.' + #13#10#13#10 +
        'Continue without a natural voice?', mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES;
  end
  else if CurPageID = wpReady then
  begin
    ChooseFiles;
    if GetArrayLength(Urls) = 0 then
      exit;
    DownloadPage.Clear;
    for I := 0 to GetArrayLength(Urls) - 1 do
      DownloadPage.Add(Urls[I], Temps[I], Hashes[I]);
    DownloadPage.Show;
    try
      try
        DownloadPage.Download;
      except
        if DownloadPage.AbortedByUser then
          MsgBox('The voice download was stopped. English Practice will be installed anyway; ' +
            'a voice is downloaded the first time you choose it in Settings.', mbInformation, MB_OK)
        else
          MsgBox('A voice could not be downloaded:' + #13#10 + GetExceptionMessage + #13#10#13#10 +
            'English Practice will be installed anyway; a voice is downloaded the first time you choose it in Settings.',
            mbError, MB_OK);
      end;
    finally
      DownloadPage.Hide;
    end;
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  I: Integer;
  Source, Target: String;
begin
  if CurStep <> ssPostInstall then
    exit;
  for I := 0 to GetArrayLength(Urls) - 1 do
  begin
    Source := ExpandConstant('{tmp}\') + Temps[I];
    Target := ModelsDir + '\' + Targets[I];
    if FileExists(Source) then
    begin
      ForceDirectories(ExtractFileDir(Target));
      if not FileCopy(Source, Target, False) then
        Log('Could not copy ' + Source + ' to ' + Target);
    end;
  end;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  DataDir: String;
begin
  if CurUninstallStep <> usPostUninstall then
    exit;
  DataDir := ExpandConstant('{localappdata}\EnglishPractice');
  if DirExists(DataDir) and not UninstallSilent then
    if MsgBox('Also delete the downloaded voices, your Groq key and your lesson progress?' + #13#10 +
      '(' + DataDir + ')', mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES then
      DelTree(DataDir, True, True, True);
end;

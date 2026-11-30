#Requires -Version 5.1
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT') {
    throw 'Windows에서 실행하세요.'
}

$prototypeRoot = Join-Path (Split-Path -Parent $PSScriptRoot) 'prototypes'
$variants = [ordered]@{
    '웹판' = 'collapsed-passage'
    'Godot판' = 'collapsed-passage-godot'
    '연출 실험실' = 'collapsed-passage-fx-lab'
}
$targets = [ordered]@{}
foreach ($variant in $variants.GetEnumerator()) {
    $target = Get-Item -LiteralPath (Join-Path $prototypeRoot $variant.Value) -Force
    if (!$target.PSIsContainer -or ($target.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "프로젝트 폴더를 확인하세요. $($target.FullName)"
    }
    $targets[$variant.Key] = $target.FullName
}

$groupPath = Join-Path $prototypeRoot 'lucia-shortcuts'
if (!(Test-Path -LiteralPath $groupPath)) {
    New-Item -Path $groupPath -ItemType Directory | Out-Null
}
$group = Get-Item -LiteralPath $groupPath -Force
if (!$group.PSIsContainer -or ($group.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    throw "바로가기 폴더를 확인하세요. $groupPath"
}

$iniPath = Join-Path $groupPath 'desktop.ini'
$iniLines = '[.ShellClassInfo]', 'LocalizedResourceName=루치아 · 빈콜리의 등불'
if (!(Test-Path -LiteralPath $iniPath)) {
    $iniText = ($iniLines -join "`r`n") + "`r`n"
    [IO.File]::WriteAllText($iniPath, $iniText, [Text.Encoding]::Unicode)
}
if (((Get-Content -LiteralPath $iniPath) -join "`n") -cne ($iniLines -join "`n")) {
    throw "기존 탐색기 설정을 확인하세요. $iniPath"
}
$hiddenSystem = [IO.FileAttributes]::Hidden -bor [IO.FileAttributes]::System
[IO.File]::SetAttributes($iniPath, ([IO.File]::GetAttributes($iniPath) -bor $hiddenSystem))
[IO.File]::SetAttributes($groupPath, ($group.Attributes -bor [IO.FileAttributes]::ReadOnly))

$shell = New-Object -ComObject WScript.Shell
foreach ($target in $targets.GetEnumerator()) {
    $linkPath = Join-Path $groupPath "$($target.Key).lnk"
    $shortcut = $shell.CreateShortcut($linkPath)
    if ($shortcut.TargetPath -ne $target.Value -or $shortcut.WorkingDirectory -ne $target.Value) {
        $shortcut.TargetPath = $target.Value
        $shortcut.WorkingDirectory = $target.Value
        $shortcut.Save()
    }
}

foreach ($targetPath in $targets.Values) {
    $attributes = [IO.File]::GetAttributes($targetPath)
    [IO.File]::SetAttributes($targetPath, ($attributes -bor $hiddenSystem))
}

@echo off
chcp 65001 >nul
title Cai dat Diem danh Poly
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=[IO.File]::ReadAllText('%~f0',[Text.Encoding]::UTF8); $i=$s.LastIndexOf('#'+'#PS'+'#'); iex $s.Substring($i)"
echo.
pause
exit /b

##PS#
# Cài đặt / cập nhật extension "Trợ lý GV Poly" và bật nút cập nhật một chạm (chỉ cho tài khoản Windows hiện tại).
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ExtId = 'dajnfblofbjenlgknlnkijpdoniopohl'
$Zip = 'https://codeload.github.com/huyhoa308/fpoly-extension/zip/refs/heads/main'
$Base = Join-Path $env:LOCALAPPDATA 'TroLyGVPoly'
$Roots = @("$env:LOCALAPPDATA\Google\Chrome\User Data", "$env:LOCALAPPDATA\Microsoft\Edge\User Data", "$env:LOCALAPPDATA\Chromium\User Data", "$env:LOCALAPPDATA\CocCoc\Browser\User Data")
$Utf8Bom = New-Object Text.UTF8Encoding $true

function Find-ExtDir {
  foreach ($r in $Roots) {
    if (-not (Test-Path $r)) { continue }
    foreach ($f in (Get-ChildItem -Path $r -Directory -ErrorAction SilentlyContinue)) {
      foreach ($n in @('Secure Preferences', 'Preferences')) {
        $p = Join-Path $f.FullName $n
        if (-not (Test-Path $p)) { continue }
        try {
          $raw = Get-Content -Raw -Encoding UTF8 $p
          if ($raw -notmatch $ExtId) { continue }
          $s = ($raw | ConvertFrom-Json).extensions.settings.$ExtId
          if ($s -and $s.path -and (Test-Path (Join-Path $s.path 'manifest.json'))) { return [string]$s.path }
        } catch { }
      }
    }
  }
  return $null
}

Write-Host ''
Write-Host '  TRỢ LÝ GV POLY - cài đặt / cập nhật' -ForegroundColor Yellow
Write-Host '  ------------------------------------'
try {
  $dir = Find-ExtDir
  $isNew = -not $dir
  if ($isNew) { $dir = Join-Path $Base 'extension' }

  Write-Host '  Đang tải bản mới nhất từ GitHub...'
  $tmp = Join-Path $env:TEMP ('diemdanh-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp | Out-Null
  try {
    $z = Join-Path $tmp 'dd.zip'
    Invoke-WebRequest -Uri $Zip -OutFile $z -UseBasicParsing
    Expand-Archive -Path $z -DestinationPath (Join-Path $tmp 'x') -Force
    $src = Get-ChildItem (Join-Path $tmp 'x') -Directory | Where-Object { Test-Path (Join-Path $_.FullName 'manifest.json') } | Select-Object -First 1
    if (-not $src) { throw 'File tải về không đúng (thiếu manifest.json).' }
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
    foreach ($it in (Get-ChildItem $src.FullName -Force | Where-Object { $_.Name -notin @('docs', '.gitignore', '.github') })) {
      Copy-Item -Path $it.FullName -Destination $dir -Recurse -Force
    }
    $ver = (Get-Content -Raw -Encoding UTF8 (Join-Path $dir 'manifest.json') | ConvertFrom-Json).version
  } finally { Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue }

  # Bộ khởi chạy cập nhật một chạm: tìm thư mục cài rồi chạy updater\host.ps1 trong đó
  $hd = Join-Path $Base 'updater'
  New-Item -ItemType Directory -Path $hd -Force | Out-Null
  $launcher = @'
$ExtId = 'dajnfblofbjenlgknlnkijpdoniopohl'
$dir = $null
foreach ($r in @("$env:LOCALAPPDATA\Google\Chrome\User Data", "$env:LOCALAPPDATA\Microsoft\Edge\User Data", "$env:LOCALAPPDATA\Chromium\User Data", "$env:LOCALAPPDATA\CocCoc\Browser\User Data")) {
  if ($dir -or -not (Test-Path $r)) { continue }
  foreach ($f in (Get-ChildItem -Path $r -Directory -ErrorAction SilentlyContinue)) {
    foreach ($n in @('Secure Preferences', 'Preferences')) {
      $p = Join-Path $f.FullName $n
      if ($dir -or -not (Test-Path $p)) { continue }
      try {
        $raw = Get-Content -Raw -Encoding UTF8 $p
        if ($raw -notmatch $ExtId) { continue }
        $s = ($raw | ConvertFrom-Json).extensions.settings.$ExtId
        if ($s -and $s.path -and (Test-Path (Join-Path $s.path 'updater\host.ps1'))) { $dir = [string]$s.path }
      } catch { }
    }
  }
}
if ($dir) { & (Join-Path $dir 'updater\host.ps1'); exit }
$b = [Text.Encoding]::UTF8.GetBytes('{"ok":false,"error":"Khong tim thay thu muc cai extension"}')
$o = [Console]::OpenStandardOutput(); $o.Write([BitConverter]::GetBytes([int]$b.Length), 0, 4); $o.Write($b, 0, $b.Length); $o.Flush()
'@
  [IO.File]::WriteAllText((Join-Path $hd 'host.ps1'), $launcher, $Utf8Bom)
  [IO.File]::WriteAllText((Join-Path $hd 'host.bat'), "@echo off`r`npowershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"%~dp0host.ps1`"`r`n", (New-Object Text.ASCIIEncoding))
  $json = Join-Path $hd 'com.diemdanh.updater.json'
  $m = [ordered]@{ name = 'com.diemdanh.updater'; description = 'Cap nhat Tro ly GV Poly'; path = (Join-Path $hd 'host.bat'); type = 'stdio'; allowed_origins = @("chrome-extension://$ExtId/") }
  [IO.File]::WriteAllText($json, ($m | ConvertTo-Json), (New-Object Text.UTF8Encoding $false))
  foreach ($k in @('HKCU:\Software\Google\Chrome\NativeMessagingHosts', 'HKCU:\Software\Microsoft\Edge\NativeMessagingHosts', 'HKCU:\Software\Chromium\NativeMessagingHosts', 'HKCU:\Software\CocCoc\Browser\NativeMessagingHosts')) {
    $p = Join-Path $k 'com.diemdanh.updater'; New-Item -Path $p -Force | Out-Null; Set-Item -Path $p -Value $json
  }

  Write-Host ''
  if ($isNew) {
    Set-Clipboard -Value $dir
    Write-Host "  Đã tải bản $ver vào: $dir" -ForegroundColor Green
    Write-Host '  (Đường dẫn này đã được chép sẵn, chỉ việc dán)'
    Write-Host ''
    Write-Host '  Còn 3 bước trong trình duyệt (trang tiện ích sẽ tự mở):' -ForegroundColor Yellow
    Write-Host '   1. Bật "Chế độ dành cho nhà phát triển" ở góc trên bên phải.'
    Write-Host '   2. Bấm "Tải tiện ích đã giải nén".'
    Write-Host '   3. Bấm Ctrl+V vào ô đường dẫn trên cùng của cửa sổ chọn thư mục, Enter, rồi bấm "Chọn thư mục".'
    Write-Host ''
    Write-Host '  Xong! Mở gv.poly.edu.vn là extension tự chạy. Lần sau có bản mới chỉ cần bấm nút "Cập nhật" trong extension.'
    Write-Host '  Nếu máy đang có tiện ích coi thi e360 cũ, bấm "Xóa" tiện ích đó để không chạy trùng (cài đặt e360 vẫn giữ nguyên).' -ForegroundColor Yellow
    $opened = $false
    foreach ($b in @('chrome', 'msedge')) { if (-not $opened) { try { Start-Process $b 'chrome://extensions'; $opened = $true } catch { } } }
  } else {
    Write-Host "  Đã cập nhật lên bản $ver tại: $dir" -ForegroundColor Green
    Write-Host '  Đã bật nút "Cập nhật" một chạm. Vào chrome://extensions bấm tải lại (↻) ở Trợ lý GV Poly (chỉ lần này).'
  }
} catch {
  Write-Host ''
  Write-Host ('  Lỗi: ' + $_.Exception.Message) -ForegroundColor Red
}

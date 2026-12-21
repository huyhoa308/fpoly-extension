# Cập nhật một chạm cho extension Trợ lý GV Poly (native messaging host "com.diemdanh.updater").
# Chrome gọi qua bộ khởi chạy do CaiDat.bat cài: nhận/gửi tin nhắn (4 byte độ dài + JSON).
# Chỉ làm 1 việc: tải bản mới nhất trên GitHub rồi chép đè vào thư mục đang cài extension.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ExtId = 'dajnfblofbjenlgknlnkijpdoniopohl'
$Zip = 'https://codeload.github.com/huyhoa308/fpoly-extension/zip/refs/heads/main'

function Get-Ver($dir) { (Get-Content -Raw -Encoding UTF8 (Join-Path $dir 'manifest.json') | ConvertFrom-Json).version }

# Thư mục cài extension: đọc từ cấu hình Chrome/Edge (đúng ID của extension)
function Find-ExtDirs {
  $found = New-Object System.Collections.Generic.List[string]
  foreach ($r in @("$env:LOCALAPPDATA\Google\Chrome\User Data", "$env:LOCALAPPDATA\Microsoft\Edge\User Data", "$env:LOCALAPPDATA\Chromium\User Data", "$env:LOCALAPPDATA\CocCoc\Browser\User Data")) {
    if (-not (Test-Path $r)) { continue }
    foreach ($f in (Get-ChildItem -Path $r -Directory -ErrorAction SilentlyContinue)) {
      foreach ($n in @('Secure Preferences', 'Preferences')) {
        $p = Join-Path $f.FullName $n
        if (-not (Test-Path $p)) { continue }
        try {
          $raw = Get-Content -Raw -Encoding UTF8 $p
          if ($raw -notmatch $ExtId) { continue }
          $s = ($raw | ConvertFrom-Json).extensions.settings.$ExtId
          if ($s -and $s.path -and (Test-Path (Join-Path $s.path 'manifest.json'))) { $found.Add([string]$s.path) }
        } catch { }
      }
    }
  }
  return @($found | Select-Object -Unique)
}

function Update-Ext {
  $dirs = @(Find-ExtDirs)
  if (-not $dirs.Count) { throw 'Không tìm thấy thư mục cài extension.' }
  $tmp = Join-Path $env:TEMP ('diemdanh-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp | Out-Null
  try {
    $z = Join-Path $tmp 'dd.zip'
    Invoke-WebRequest -Uri $Zip -OutFile $z -UseBasicParsing
    Expand-Archive -Path $z -DestinationPath (Join-Path $tmp 'x') -Force
    $src = Get-ChildItem (Join-Path $tmp 'x') -Directory | Where-Object { Test-Path (Join-Path $_.FullName 'manifest.json') } | Select-Object -First 1
    if (-not $src) { throw 'File tải về không đúng (thiếu manifest.json).' }
    $old = Get-Ver $dirs[0]; $new = Get-Ver $src.FullName
    foreach ($d in $dirs) {
      foreach ($it in (Get-ChildItem $src.FullName -Force | Where-Object { $_.Name -notin @('docs', '.gitignore', '.github') })) {
        Copy-Item -Path $it.FullName -Destination $d -Recurse -Force
      }
    }
    return @{ ok = $true; from = $old; version = $new; dirs = $dirs }
  } finally { Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue }
}

$in = [Console]::OpenStandardInput()
$out = [Console]::OpenStandardOutput()
function Read-Msg {
  $lb = New-Object byte[] 4; $n = 0
  while ($n -lt 4) { $r = $in.Read($lb, $n, 4 - $n); if ($r -le 0) { return $null }; $n += $r }
  $len = [BitConverter]::ToInt32($lb, 0)
  $buf = New-Object byte[] $len; $n = 0
  while ($n -lt $len) { $r = $in.Read($buf, $n, $len - $n); if ($r -le 0) { break }; $n += $r }
  return ([Text.Encoding]::UTF8.GetString($buf, 0, $n) | ConvertFrom-Json)
}
function Send-Msg($obj) {
  $b = [Text.Encoding]::UTF8.GetBytes(($obj | ConvertTo-Json -Compress))
  $out.Write([BitConverter]::GetBytes([int]$b.Length), 0, 4); $out.Write($b, 0, $b.Length); $out.Flush()
}

$msg = Read-Msg
try {
  if (-not $msg -or $msg.cmd -eq 'ping') { $d = @(Find-ExtDirs); Send-Msg @{ ok = $true; dirs = $d } }
  elseif ($msg.cmd -eq 'update') { Send-Msg (Update-Ext) }
  elseif ($msg.cmd -eq 'open') { $d = @(Find-ExtDirs); if (-not $d.Count) { throw 'Không tìm thấy thư mục cài extension.' }; Start-Process explorer.exe $d[0]; Send-Msg @{ ok = $true; dir = $d[0] } }
  else { Send-Msg @{ ok = $false; error = 'Lệnh không hợp lệ' } }
} catch { Send-Msg @{ ok = $false; error = $_.Exception.Message } }

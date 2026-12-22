# 실사화 프롬프트 제작기 준비와 실행 (Windows 10/11)
# start.bat을 두 번 누르면 이 파일이 -Start로 실행된다: 필요한 프로그램과 AI 모델을 확인하고, 빠진 것은 물어본 뒤 설치하고, 서버를 켜서 브라우저를 연다.
# -Check: 묻지 않고 확인만 한다. Node.js가 없으면 1로 끝난다. AI가 없으면 기본 모드로 알린다.
# 이 파일은 Windows PowerShell 5.1이 한국어를 읽도록 UTF-8(BOM 포함)으로 저장한다.
param([switch]$Check, [switch]$Start)
Set-Location -LiteralPath $PSScriptRoot
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$Think = if ($env:THINK_MODEL) { $env:THINK_MODEL } else { 'qwen3:8b' }
$Eye = if ($env:VISION_MODEL) { $env:VISION_MODEL } else { 'qwen3-vl:8b-instruct' }
$Ollama = if ($env:OLLAMA_URL) { $env:OLLAMA_URL } else { 'http://127.0.0.1:11434' }
$script:fail = $false; $script:noai = $false

function Ok($t) { Write-Host "  [확인] $t" -ForegroundColor Green }
function Bad($t) { Write-Host "  [필요] $t" -ForegroundColor Yellow; $script:fail = $true }
# AI가 없어도 기본 기능은 쓴다
function Opt($t) { Write-Host "  [선택] $t" -ForegroundColor Cyan; $script:noai = $true }
function Ask($t) { if ($Check) { return $false }; return (Read-Host "  $t (y/N)") -match '^[yY]' }
function Has($c) { return [bool](Get-Command $c -ErrorAction SilentlyContinue) }
# 방금 설치한 프로그램을 이 창에서 바로 찾도록 PATH를 다시 읽는다
function Refresh { $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User') }
function Models { try { return ,@((Invoke-RestMethod "$Ollama/api/tags" -TimeoutSec 3).models | ForEach-Object { $_.name }) } catch { return $null } }
function Done($msg) { Write-Host ''; Write-Host $msg -ForegroundColor Yellow; exit 1 }

Write-Host '실사화 프롬프트 제작기 준비 상태를 확인합니다.'

# 1. Node.js 22 이상: 화면과 서버를 돌린다
$major = 0; if (Has node) { $major = [int](node -p "process.versions.node.split('.')[0]") }
if ($major -lt 22 -and (Has winget) -and (Ask 'Node.js(무료, 약 30MB)가 없거나 오래됐습니다. 지금 설치할까요?')) {
  winget install -e --id OpenJS.NodeJS.LTS; Refresh
  if (Has node) { $major = [int](node -p "process.versions.node.split('.')[0]") }
}
if ($major -ge 22) { Ok "Node.js $(node -v)" } else { Bad 'Node.js 22 이상이 필요합니다. https://nodejs.org 에서 LTS 버전을 설치한 뒤 다시 실행해 주세요.'; Done '준비가 끝나지 않았습니다.' }

$lowMemory = (node -p "require('./smart/providers.js').lowMemory") -eq 'true'
if ($lowMemory) { Ok '메모리 절약 모드입니다. 정밀 분석은 이미지 AI와 글쓰기 AI를 차례로 실행합니다.' }

# 2. Ollama: 이 컴퓨터 안에서 AI 모델을 돌린다(무료, 가입 없음)
$app = Join-Path $env:LOCALAPPDATA 'Programs\Ollama\ollama app.exe'
if (-not (Has ollama) -and -not (Test-Path $app) -and (Has winget) -and (Ask 'Ollama(무료, 약 1GB)가 없습니다. 지금 설치할까요?')) { winget install -e --id Ollama.Ollama; Refresh }
$names = Models
if ($null -eq $names -and (Test-Path $app)) { Start-Process -FilePath $app; foreach ($i in 1..15) { Start-Sleep 1; $names = Models; if ($null -ne $names) { break } } }
if ($null -ne $names) { Ok 'Ollama가 켜져 있습니다.' }
elseif ((Has ollama) -or (Test-Path $app)) { Opt 'Ollama가 설치되어 있지만 꺼져 있습니다. AI 자동 생성을 쓰려면 시작 메뉴에서 Ollama를 켠 뒤 다시 실행해 주세요.' }
else { Opt 'Ollama가 없습니다. AI 자동 생성을 쓰려면 https://ollama.com/download 에서 설치하고 한 번 연 뒤 다시 실행해 주세요.' }

# 3. AI 모델: 글을 쓰는 모델과, Apple 모델 대신 이미지를 보는 비전 모델
if ($null -ne $names) {
  Write-Host '  AI 자동 생성에 쓰는 모델입니다. 받지 않아도 기본 기능은 쓸 수 있습니다.'
  $models = @(@{ n = $Eye; s = '약 6GB' }, @{ n = $Think; s = '약 5GB' })
  foreach ($m in $models) {
    if ($lowMemory -and ($m.n -eq $Think) -and ($names -notcontains $Think)) {
      Write-Host '  기본 정밀 분석에는 다음 글쓰기 AI가 필요합니다. 이미 설치한 모델은 다시 받지 않습니다.'
    }
    $name = $m.n; $size = $m.s
    if (($names -contains $name) -or ($names -contains "$name`:latest")) { Ok "AI 모델 $name" }
    elseif (Ask "AI 모델 $name 이 없습니다. 지금 받을까요? ($size, 한 번만)") { ollama pull $name; if ($LASTEXITCODE -eq 0) { Ok "AI 모델 $name" } else { Opt "$name 을 받지 못했습니다. 인터넷 연결을 확인하고 다시 실행해 주세요." } }
    else { Opt "AI 모델 $name 이 없습니다. 나중에 start.bat을 다시 실행하면 받을 수 있습니다($size)." }
  }
}

# 4. SketchUp 파일은 브라우저 안에서 읽는다(처음 한 번 인터넷에서 약 10MB를 받음)
Ok 'SketchUp 파일은 브라우저 안에서 읽습니다.'

Write-Host ''
if ($script:fail) { Done '준비가 끝나지 않았습니다. 위의 [필요] 항목을 해결한 뒤 다시 실행해 주세요.' }
if ($script:noai) { Write-Host '일부 AI 기능이 준비되지 않았습니다. 직접 설정은 바로 쓸 수 있습니다. 필요한 모델은 나중에 start.bat에서 받을 수 있습니다.' -ForegroundColor Cyan }
if (-not $Start) { Write-Host '준비가 끝났습니다. start.bat을 두 번 눌러 실행하세요.' -ForegroundColor Green; exit 0 }

Write-Host '브라우저가 열립니다. 이 창을 닫거나 Ctrl+C를 누르면 프로그램이 끝납니다.' -ForegroundColor Green
$env:VISION = 'ollama' # Windows에는 Apple 모델이 없다
node smart\server.js --open

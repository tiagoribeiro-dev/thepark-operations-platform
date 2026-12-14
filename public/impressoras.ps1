# Impressoras The Park
#
# Vai buscar ao Office os talões por imprimir e manda-os para as impressoras da rede (Receção, Bar...).
# Da primeira vez: botão direito neste ficheiro, "Executar com o PowerShell". Instala-se e fica a correr escondido
# (sem janela, para ninguém o fechar sem querer); depois abre sozinho com o Windows. Vê-se se está ligado na página Impressoras do Office.
# Para o tirar: tecla Windows + R, escrever shell:startup e apagar "Impressoras The Park".

$guardado = "$env:LOCALAPPDATA\ThePark\impressoras.ps1"
$escondido = $PSCommandPath -eq $guardado # o que abre com o Windows: sem janela, ninguém carregaria em Enter

if ($ExecutionContext.SessionState.LanguageMode -ne 'FullLanguage') {
  Write-Host 'O Windows deste computador não deixa abrir este programa (Controlo Inteligente de Aplicações).'
  if (-not $escondido) { Read-Host 'Enter para fechar' }
  exit
}
$ErrorActionPreference = 'Stop'
trap { Write-Host "Não deu: $_" -ForegroundColor Red; if (-not $escondido) { Read-Host 'Enter para fechar' }; break }

$site = '__SITE__'
$chave = '__CHAVE__' # só serve para vir buscar talões
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
$Host.UI.RawUI.WindowTitle = 'Impressoras The Park'

# Guarda-se, passa a abrir com o Windows e arranca já escondido; esta janela fecha-se
if (-not $escondido) {
  New-Item -ItemType Directory -Force (Split-Path $guardado) | Out-Null
  Copy-Item -LiteralPath $PSCommandPath $guardado -Force
  $argumentos = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$guardado`""
  $atalho = (New-Object -ComObject WScript.Shell).CreateShortcut("$([Environment]::GetFolderPath('Startup'))\Impressoras The Park.lnk")
  $atalho.TargetPath = "$PSHOME\powershell.exe"
  $atalho.Arguments = $argumentos
  $atalho.WindowStyle = 7 # minimizado: o PowerShell esconde-se logo a seguir
  $atalho.Save()
  Start-Process "$PSHOME\powershell.exe" -ArgumentList $argumentos -WindowStyle Hidden
  Write-Host ''
  Write-Host '  Impressoras The Park: instalado.' -ForegroundColor Green
  Write-Host '  Fica a funcionar escondido e abre sozinho com o Windows. Esta janela fecha-se.'
  Write-Host '  Para ver se está ligado, abra a página Impressoras do Office.'
  Start-Sleep 10
  exit
}

# Um de cada vez (se havia um antigo, deixa de ter a chave certa e fecha-se)
$unico = New-Object Threading.Mutex($false, 'ImpressorasThePark')
try { $livre = $unico.WaitOne(30000) } catch { $livre = $true } # o outro foi fechado à força
if (-not $livre) { Write-Host 'Já está aberto noutra janela.'; Start-Sleep 5; exit }

# As impressoras de rede atendem na porta 9100: pergunta a todos os aparelhos da rede deste computador
function Find-Impressoras($redes) {
  $todos = foreach ($rede in $redes) {
    foreach ($n in 1..254) {
      $c = New-Object Net.Sockets.TcpClient
      [pscustomobject]@{ ip = "$rede$n"; c = $c; t = $c.ConnectAsync([Net.IPAddress]"$rede$n", 9100) }
    }
  }
  Start-Sleep -Seconds 4
  foreach ($x in $todos) {
    if ($x.c.Connected) { $x.ip }
    $x.c.Close()
  }
}

function Get-Redes {
  [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() | Where-Object { $_.OperationalStatus -eq 'Up' } |
    ForEach-Object { $_.GetIPProperties().UnicastAddresses } | ForEach-Object { $_.Address.ToString() } |
    Where-Object { $_ -match '^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\.' } | ForEach-Object { $_ -replace '\d+$', '' } | Select-Object -Unique
}

function Send-Talao($ip, $dados) {
  $bytes = [Convert]::FromBase64String($dados)
  $c = New-Object Net.Sockets.TcpClient
  try {
    if (-not $c.ConnectAsync([Net.IPAddress]$ip, 9100).Wait(5000)) { throw 'A impressora não responde.' }
    $s = $c.GetStream()
    $s.WriteTimeout = 15000
    $s.ReadTimeout = 2000
    $s.Write($bytes, 0, $bytes.Length)
    $c.Client.Shutdown('Send')
    try { while ($s.ReadByte() -ge 0) { } } catch { } # dá tempo à impressora de receber tudo
  } finally { $c.Close() }
}

$resposta = @{}
while ($true) {
  $pausa = 5
  try {
    $r = Invoke-RestMethod "$site/api/impressora" -Method Post -TimeoutSec 40 -ContentType 'application/json' -Headers @{ Authorization = "Bearer $chave" } -Body (ConvertTo-Json $resposta -Compress)
    $resposta = @{}
    if ($r.procurar) {
      $resposta.encontradas = @(Find-Impressoras (Get-Redes))
      $pausa = 0
    } elseif ($r.dados) {
      try { Send-Talao $r.ip $r.dados } catch { $resposta.falhou = $r.id }
      $pausa = 0
    } else { $pausa = $r.espera }
  } catch {
    if ([int]$_.Exception.Response.StatusCode -eq 401) {
      $unico.ReleaseMutex()
      Write-Host '  Este computador já não é o das impressoras. Ligue-o outra vez no Office.'
      Start-Sleep 30
      exit
    }
  }
  if ($pausa) { Start-Sleep -Seconds $pausa }
}

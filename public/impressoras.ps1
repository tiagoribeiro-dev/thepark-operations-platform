# Impressoras The Park
#
# Vai buscar ao Office os talões por imprimir e manda-os para as impressoras da rede (Receção, Bar...).
# Da primeira vez: botão direito neste ficheiro, "Executar com o PowerShell", e "Sim" quando o Windows pedir autorização.
# Fica uma tarefa do Windows: arranca quando o computador liga, mesmo sem ninguém entrar, e volta a abrir sozinha se parar.
# Vê-se se está ligado na página Impressoras do Office. Para o tirar: Programador de Tarefas, apagar "Impressoras The Park".

$tarefa = 'Impressoras The Park'
$guardado = "$env:ProgramFiles\ThePark\impressoras.ps1" # só um administrador o consegue mudar
$instalado = $PSCommandPath -eq $guardado # o que a tarefa abre: sem janela, ninguém carregaria em Enter

if ($ExecutionContext.SessionState.LanguageMode -ne 'FullLanguage') {
  Write-Host 'O Windows deste computador não deixa abrir este programa (Controlo Inteligente de Aplicações).'
  if (-not $instalado) { Read-Host 'Enter para fechar' }
  exit
}
$ErrorActionPreference = 'Stop'
trap { Write-Host "Não deu: $_" -ForegroundColor Red; if (-not $instalado) { Read-Host 'Enter para fechar' }; break }

$site = '__SITE__'
$chave = '__CHAVE__' # só serve para vir buscar talões
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

# Guarda-se, fica uma tarefa do Windows e arranca logo; esta janela fecha-se
if (-not $instalado) {
  $Host.UI.RawUI.WindowTitle = $tarefa
  # A versão antiga só abria depois de alguém entrar no Windows (com esta chave nova, a que estiver aberta fecha-se sozinha)
  Remove-Item "$([Environment]::GetFolderPath('Startup'))\Impressoras The Park.lnk", "$env:LOCALAPPDATA\ThePark\impressoras.ps1" -Force -ErrorAction SilentlyContinue

  $eu = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
  if (-not $eu.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Host '  O Windows vai pedir autorização: carregue em Sim.'
    Start-Process "$PSHOME\powershell.exe" -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
    exit
  }

  Stop-ScheduledTask $tarefa -ErrorAction SilentlyContinue
  New-Item -ItemType Directory -Force (Split-Path $guardado) | Out-Null
  Copy-Item -LiteralPath $PSCommandPath $guardado -Force
  $definicao = @{
    Action = New-ScheduledTaskAction -Execute "$PSHOME\powershell.exe" -Argument "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$guardado`""
    # Ao ligar o computador; e de 5 em 5 minutos, para o caso de ter parado (se já estiver aberto, não abre outro)
    Trigger = (New-ScheduledTaskTrigger -AtStartup), (New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5))
    Principal = New-ScheduledTaskPrincipal -UserId 'S-1-5-19' -LogonType ServiceAccount # "Serviço local": não precisa de ninguém e pode pouco
    Settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero) -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
  }
  Register-ScheduledTask $tarefa @definicao -Force -ErrorAction Stop | Out-Null
  Start-ScheduledTask $tarefa
  # A dormir não imprime: ligado à corrente, o computador deixa de adormecer sozinho (o ecrã apaga-se na mesma)
  powercfg /change standby-timeout-ac 0
  powercfg /change hibernate-timeout-ac 0
  Start-Sleep 3
  if ((Get-ScheduledTask $tarefa).State -ne 'Running') { throw 'ficou instalado mas não arrancou. Reinicie o computador.' }
  Write-Host ''
  Write-Host '  Impressoras The Park: instalado.' -ForegroundColor Green
  Write-Host '  Basta este computador estar ligado, mesmo sem ninguém entrar no Windows. Esta janela fecha-se.'
  Write-Host '  Para ver se está ligado, abra a página Impressoras do Office.'
  Start-Sleep 10
  exit
}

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
      Write-Host '  Este computador já não é o das impressoras. Ligue-o outra vez no Office.'
      Start-Sleep 30
      exit
    }
  }
  if ($pausa) { Start-Sleep -Seconds $pausa }
}

# Requests Windows Hello / PIN / password confirmation via UserConsentVerifier.
# Exit 0 = verified, non-zero = cancelled, unavailable, or error.
#
# UserConsentVerifier returns a WinRT async operation that is not reliably
# compatible with PowerShell calling GetResults() directly (COM interop can
# omit the method).
#
# This script uses WinRT SystemExtensions AsTask() via reflection, then polls
# Task.IsCompleted while pumping Win32 messages via
# System.Windows.Forms.Application.DoEvents so the consent UI is not starved.
# (We avoid calling Task.GetAwaiter().GetResult() directly, which can deadlock.)

param(
  [Parameter(Mandatory = $false)]
  [string] $Message
)

# When the app runs from WSL, `-File` must point at a real Windows path (e.g. %TEMP%);
# the prompt is passed via env from Node to avoid broken \\wsl$\... paths and quoting.
if ([string]::IsNullOrWhiteSpace($Message)) {
  $Message = $env:LPM_USER_CONSENT_MESSAGE
}

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$VerbosePreference = 'SilentlyContinue'

$verificationTimeoutSec = 30
if (-not [string]::IsNullOrWhiteSpace($env:LPM_USER_CONSENT_TIMEOUT_SEC)) {
  $verificationTimeoutSec = [int]$env:LPM_USER_CONSENT_TIMEOUT_SEC
}

function Write-Err {
  param([string] $Text)
  [Console]::Error.WriteLine($Text)
}

if ([string]::IsNullOrWhiteSpace($Message)) {
  Write-Err "Missing verification message. Set LPM_USER_CONSENT_MESSAGE or pass -Message."
  exit 20
}

function Get-WindowsRuntimeSystemExtensionsType {
  $targetTypeName = 'System.WindowsRuntimeSystemExtensions'

  $tokens = @('b77a5c561934e089', 'b03f5f7f11d50a3a')
  foreach ($pkt in $tokens) {
    $aqn = "$targetTypeName, System.Runtime.WindowsRuntime, Version=4.0.0.0, Culture=neutral, PublicKeyToken=$pkt"
    $t = [Type]::GetType($aqn, $false, $false)
    if ($null -ne $t) {
      return $t
    }
  }

  # Try loading the assembly explicitly, then searching its types.
  foreach ($asm in [AppDomain]::CurrentDomain.GetAssemblies()) {
    if ($asm.FullName -notlike '*WindowsRuntime*') {
      continue
    }
    $t = $asm.GetType($targetTypeName, $false, $false)
    if ($null -ne $t) {
      return $t
    }
  }
  return $null
}

function Get-AsTaskForUserConsentAsync {
  param(
    $AsyncOperation,
    [Type] $ExtType
  )
  $verResultType = [Windows.Security.Credentials.UI.UserConsentVerificationResult]
  foreach ($mb in $ExtType.GetMethods([System.Reflection.BindingFlags]'Public,Static')) {
    if ($mb.Name -ne 'AsTask') {
      continue
    }
    if (-not $mb.IsGenericMethodDefinition) {
      continue
    }
    $methodGenArgs = $mb.GetGenericArguments()
    if ($methodGenArgs.Length -ne 1) {
      continue
    }
    $parms = $mb.GetParameters()
    if ($parms.Length -ne 1) {
      continue
    }
    $p0 = $parms[0].ParameterType
    if (-not $p0.IsGenericType) {
      continue
    }
    if ($p0.GetGenericTypeDefinition().Name -ne 'IAsyncOperation`1') {
      continue
    }
    # Be permissive: different runtime / reflection environments expose the
    # generic argument slightly differently. We'll construct AsTask<TResult>()
    # for our expected result type and then poll task completion.
    return $mb.MakeGenericMethod($verResultType)
  }
  return $null
}

function Wait-UserConsentViaAsTaskPolling {
  param(
    $AsyncOperation,
    [int] $TimeoutSec = 60,
    [bool] $ExitOnTimeout = $true
  )
  $deadline = [DateTime]::UtcNow.AddSeconds($TimeoutSec)
  $extType = Get-WindowsRuntimeSystemExtensionsType
  if ($null -eq $extType) {
    Write-Err 'Failed to locate System.Runtime.WindowsRuntimeSystemExtensions.'
    exit 16
  }

  $asTaskMethod = Get-AsTaskForUserConsentAsync -AsyncOperation $AsyncOperation -ExtType $extType
  if ($null -eq $asTaskMethod) {
    Write-Err 'Failed to locate AsTask method for UserConsentVerifier async operation.'
    exit 17
  }

  $task = $asTaskMethod.Invoke($null, @($AsyncOperation))
  $lastMsg = ''

  while ([DateTime]::UtcNow -lt $deadline) {
    try {
      [System.Windows.Forms.Application]::DoEvents() | Out-Null
    } catch {
      # Ignore message pump failures; still proceed.
    }

    try {
      if ($task.IsCompleted) {
        try {
          return $task.Result
        } catch {
          $lastMsg = $_.Exception.GetBaseException().Message
          throw
        }
      }
    } catch {
      $lastMsg = $_.Exception.GetBaseException().Message
    }

    Start-Sleep -Milliseconds 25
  }

  Write-Err "Timed out waiting for user verification. Last error: $lastMsg"
  if ($ExitOnTimeout) {
    exit 18
  }
  return $null
}

try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime | Out-Null
} catch {
  Write-Err "Failed to load System.Runtime.WindowsRuntime: $($_.Exception.Message)"
  exit 10
}

try {
  Add-Type -AssemblyName System.Windows.Forms | Out-Null
} catch {
  Write-Err "Failed to load System.Windows.Forms (needed for consent UI message pump): $($_.Exception.Message)"
  exit 19
}

try {
  [void][Windows.Security.Credentials.UI.UserConsentVerifier, Windows.Security.Credentials.UI, ContentType = WindowsRuntime]
} catch {
  Write-Err "Failed to load UserConsentVerifier: $($_.Exception.Message)"
  exit 11
}

try {
  Write-Err "RequestVerificationAsync..."
  $asyncOp = [Windows.Security.Credentials.UI.UserConsentVerifier]::RequestVerificationAsync($Message)
} catch {
  Write-Err "RequestVerificationAsync failed: $($_.Exception.Message)"
  exit 12
}

$result = Wait-UserConsentViaAsTaskPolling -AsyncOperation $asyncOp -TimeoutSec $verificationTimeoutSec

try {
  $resultType = 'null'
  try {
    if ($null -ne $result) {
      $resultType = $result.GetType().FullName
    }
  } catch {
    $resultType = 'unknown'
  }

  $resultString = ''
  try {
    $resultString = [string]$result
  } catch {
    $resultString = ''
  }
  if ([string]::IsNullOrWhiteSpace($resultString)) {
    $resultString = '(empty)'
  }
  Write-Err "UserConsentVerificationResultType: $resultType"
  Write-Err "UserConsentVerificationResult: $resultString"

  $resultInt = $null
  try {
    $resultInt = [int]$result
    Write-Err "UserConsentVerificationResultInt: $resultInt"
  } catch {
    # Ignore (enum might not be castable)
  }

  if (($resultString -eq 'Verified') -or ($resultInt -eq 0)) {
    exit 0
  }
} catch {
  Write-Err "UserConsentVerificationResult: $result"
}
exit 1

@echo off
title Mysuru Express - EPSON Silent Print Bridge
set "SELF=%~f0"
set "PS_FILE=%TEMP%\mfc-epson-bridge.ps1"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$c=[IO.File]::ReadAllText($env:SELF); $m='#__PS_'+'START__'; $i=$c.IndexOf($m); if($i -lt 0){throw 'Marker not found'}; [IO.File]::WriteAllText($env:PS_FILE, $c.Substring($i + $m.Length))"
powershell -NoProfile -ExecutionPolicy Bypass -File "%PS_FILE%"
pause
exit /b
#__PS_START__
$Port = 9191
$PreferredPrinter = "EPSON"

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$rawPrinterCode = @"
using System;
using System.Runtime.InteropServices;

public class RawPrinterHelper
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
    public class DOCINFOA
    {
        [MarshalAs(UnmanagedType.LPStr)] public string pDocName;
        [MarshalAs(UnmanagedType.LPStr)] public string pOutputFile;
        [MarshalAs(UnmanagedType.LPStr)] public string pDataType;
    }

    [DllImport("winspool.Drv", EntryPoint = "OpenPrinterA", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool OpenPrinter([MarshalAs(UnmanagedType.LPStr)] string szPrinter, out IntPtr hPrinter, IntPtr pd);

    [DllImport("winspool.Drv", EntryPoint = "ClosePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool ClosePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "StartDocPrinterA", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartDocPrinter(IntPtr hPrinter, Int32 level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOA di);

    [DllImport("winspool.Drv", EntryPoint = "EndDocPrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndDocPrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "StartPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "EndPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "WritePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, Int32 dwCount, out Int32 dwWritten);

    public static bool SendBytesToPrinter(string szPrinterName, byte[] bytes, string docName, out int lastError)
    {
        lastError = 0;
        IntPtr hPrinter = IntPtr.Zero;
        DOCINFOA di = new DOCINFOA();
        di.pDocName = string.IsNullOrEmpty(docName) ? "Mysuru Express Receipt" : docName;
        di.pDataType = "RAW";

        bool success = false;
        if (OpenPrinter(szPrinterName.Normalize(), out hPrinter, IntPtr.Zero))
        {
            if (StartDocPrinter(hPrinter, 1, di))
            {
                if (StartPagePrinter(hPrinter))
                {
                    IntPtr pUnmanagedBytes = Marshal.AllocCoTaskMem(bytes.Length);
                    try
                    {
                        Marshal.Copy(bytes, 0, pUnmanagedBytes, bytes.Length);
                        int dwWritten = 0;
                        success = WritePrinter(hPrinter, pUnmanagedBytes, bytes.Length, out dwWritten);
                        if (!success) lastError = Marshal.GetLastWin32Error();
                    }
                    finally
                    {
                        Marshal.FreeCoTaskMem(pUnmanagedBytes);
                    }
                    EndPagePrinter(hPrinter);
                }
                else { lastError = Marshal.GetLastWin32Error(); }
                EndDocPrinter(hPrinter);
            }
            else { lastError = Marshal.GetLastWin32Error(); }
            ClosePrinter(hPrinter);
        }
        else
        {
            lastError = Marshal.GetLastWin32Error();
        }
        return success;
    }
}
"@

Add-Type -TypeDefinition $rawPrinterCode -Language CSharp

function Resolve-TargetPrinter([string]$Requested) {
  $installed = @([System.Drawing.Printing.PrinterSettings]::InstalledPrinters | ForEach-Object { [string]$_ })
  if ($installed.Count -eq 0) { return $null }

  if (-not [string]::IsNullOrWhiteSpace($Requested)) {
    $exact = $installed | Where-Object { $_ -ieq $Requested } | Select-Object -First 1
    if ($exact) { return $exact }
  }

  $epsonExact = $installed | Where-Object { $_ -imatch '^\s*epson\s*$' } | Select-Object -First 1
  if ($epsonExact) { return $epsonExact }

  $epsonThermal = $installed | Where-Object {
    ($_ -imatch 'epson|tm-?[tmup]\d+|pos-?80|thermal|helett|receipt') -and
    ($_ -inotmatch 'epson[\s_-]*l\d{3,4}')
  } | Select-Object -First 1
  if ($epsonThermal) { return $epsonThermal }

  return $null
}

function Test-TcpPort9100([string]$Ip, [int]$TimeoutMs = 900) {
  if ([string]::IsNullOrWhiteSpace($Ip)) { return $false }
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $task = $client.ConnectAsync($Ip.Trim(), 9100)
    $completed = $task.Wait($TimeoutMs)
    return ($completed -and $client.Connected)
  } catch {
    return $false
  } finally {
    $client.Dispose()
  }
}

function Send-RawTcp9100([string]$Ip, [byte[]]$Bytes) {
  $client = New-Object System.Net.Sockets.TcpClient
  $client.NoDelay = $true
  $client.LingerState = New-Object System.Net.Sockets.LingerOption($true, 3)
  try {
    $task = $client.ConnectAsync($Ip.Trim(), 9100)
    if (-not $task.Wait(4000) -or -not $client.Connected) {
      throw "Could not connect to printer IP $Ip on port 9100."
    }
    $stream = $client.GetStream()
    $stream.WriteTimeout = 8000
    $offset = 0
    $chunkSize = 4096
    while ($offset -lt $Bytes.Length) {
      $count = [Math]::Min($chunkSize, $Bytes.Length - $offset)
      $stream.Write($Bytes, $offset, $count)
      $offset += $count
    }
    $stream.Flush()
    try { $client.Client.Shutdown([System.Net.Sockets.SocketShutdown]::Send) } catch {}
    Start-Sleep -Milliseconds 450
  } finally {
    $client.Dispose()
  }
}

function Scan-LanThermalPrinters {
  $prefixes = New-Object System.Collections.Generic.List[string]
  try {
    $adapters = [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()
    foreach ($ni in $adapters) {
      if ($ni.OperationalStatus -ne [System.Net.NetworkInformation.OperationalStatus]::Up) { continue }
      if ($ni.NetworkInterfaceType -eq [System.Net.NetworkInformation.NetworkInterfaceType]::Loopback) { continue }
      $ipProps = $ni.GetIPProperties()
      foreach ($ua in $ipProps.UnicastAddresses) {
        if ($ua.Address.AddressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork) {
          $parts = $ua.Address.ToString().Split('.')
          if ($parts.Length -eq 4 -and $parts[0] -ne '169') {
            $pfx = "$($parts[0]).$($parts[1]).$($parts[2])"
            if (-not $prefixes.Contains($pfx)) { $prefixes.Add($pfx) }
          }
        }
      }
    }
  } catch {}
  if (-not $prefixes.Contains("192.168.192")) { $prefixes.Add("192.168.192") }

  $found = New-Object System.Collections.Generic.List[string]
  foreach ($pfx in $prefixes) {
    $probes = @()
    $hosts = if ($pfx -eq "192.168.192") { @(168) } else { 1..254 }
    foreach ($h in $hosts) {
      $ip = "$pfx.$h"
      $tcp = New-Object System.Net.Sockets.TcpClient
      $t = $tcp.ConnectAsync($ip, 9100)
      $probes += [PSCustomObject]@{ Ip = $ip; Client = $tcp; Task = $t }
    }
    Start-Sleep -Milliseconds 700
    foreach ($p in $probes) {
      try {
        if ($p.Task.IsCompleted -and -not $p.Task.IsFaulted -and $p.Client.Connected) {
          $found.Add($p.Ip)
        }
      } catch {}
      $p.Client.Dispose()
    }
  }
  return @($found | Select-Object -Unique)
}

function Send-JsonResponse($Response, [int]$StatusCode, [string]$JsonBody) {
  $Response.StatusCode = $StatusCode
  $Response.Headers["Access-Control-Allow-Origin"] = "*"
  $Response.Headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
  $Response.Headers["Access-Control-Allow-Headers"] = "Content-Type"
  $Response.Headers["Access-Control-Allow-Private-Network"] = "true"
  if ($StatusCode -eq 204 -or [string]::IsNullOrEmpty($JsonBody)) {
    $Response.ContentLength64 = 0
  } else {
    $Response.ContentType = "application/json; charset=utf-8"
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($JsonBody)
    $Response.ContentLength64 = $bytes.Length
    $Response.OutputStream.Write($bytes, 0, $bytes.Length)
  }
  $Response.OutputStream.Close()
}

$matchedOnStart = Resolve-TargetPrinter $PreferredPrinter
Write-Host ""
Write-Host "=====================================================" -ForegroundColor Yellow
Write-Host "  MYSURU EXPRESS - EPSON SILENT PRINT BRIDGE (WIN)   " -ForegroundColor Yellow
Write-Host "=====================================================" -ForegroundColor Yellow
Write-Host "Listening on: http://127.0.0.1:$Port/" -ForegroundColor Cyan
if ($matchedOnStart) {
  Write-Host "Detected Windows Printer: $matchedOnStart" -ForegroundColor Green
} else {
  Write-Host "No Windows printer named 'EPSON' installed - you can use Direct LAN IP (Port 9100) in Chrome!" -ForegroundColor Yellow
}
Write-Host "Keep this window open while billing Counter orders." -ForegroundColor Gray
Write-Host ""

try {
  $oldConns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  foreach ($conn in $oldConns) {
    if ($conn.OwningProcess -and $conn.OwningProcess -ne $PID) {
      Stop-Process -Id $conn.OwningProcess -Force -ErrorAction SilentlyContinue
    }
  }
  Start-Sleep -Milliseconds 250
} catch {}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:$Port/")
$listener.Start()

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $req = $ctx.Request
    $res = $ctx.Response

    if ($req.HttpMethod -eq "OPTIONS") {
      Send-JsonResponse $res 204 "{}"
      continue
    }

    if ($req.Url.AbsolutePath -eq "/health") {
      $printer = Resolve-TargetPrinter $PreferredPrinter
      $payload = @{
        ok = $true
        printerReady = [bool]$printer
        printer = if ($printer) { $printer } else { "" }
        supportsLanIp = $true
      } | ConvertTo-Json -Compress
      Send-JsonResponse $res 200 $payload
      continue
    }

    if ($req.Url.AbsolutePath -eq "/scan") {
      $ips = Scan-LanThermalPrinters
      $payload = @{
        ok = $true
        ips = @($ips)
      } | ConvertTo-Json -Compress
      Send-JsonResponse $res 200 $payload
      continue
    }

    if ($req.Url.AbsolutePath -eq "/test-ip") {
      $ipParam = $req.QueryString["ip"]
      $reachable = Test-TcpPort9100 $ipParam 1200
      $payload = @{
        ok = [bool]$reachable
        ip = [string]$ipParam
      } | ConvertTo-Json -Compress
      Send-JsonResponse $res 200 $payload
      continue
    }

    if ($req.Url.AbsolutePath -eq "/print" -and $req.HttpMethod -eq "POST") {
      try {
        $reader = New-Object System.IO.StreamReader($req.InputStream, [System.Text.Encoding]::UTF8)
        $bodyText = $reader.ReadToEnd()
        $reader.Close()
        $body = $bodyText | ConvertFrom-Json

        $rawBytes = [System.Convert]::FromBase64String([string]$body.escposBase64)
        $docName = if ($body.docName) { [string]$body.docName } else { "Counter Receipt" }

        if (-not [string]::IsNullOrWhiteSpace([string]$body.printerIp)) {
          $targetIp = ([string]$body.printerIp).Trim()
          Send-RawTcp9100 $targetIp $rawBytes
          Write-Host "[$(Get-Date -Format 'HH:mm:ss')] Printed $docName -> LAN $targetIp`:9100 ($($rawBytes.Length) bytes)" -ForegroundColor Green
          $okJson = @{ ok = $true; printer = "LAN $targetIp" } | ConvertTo-Json -Compress
          Send-JsonResponse $res 200 $okJson
          continue
        }

        $requestedName = if ($body.printerName) { [string]$body.printerName } else { $PreferredPrinter }
        $targetPrinter = Resolve-TargetPrinter $requestedName
        if (-not $targetPrinter) {
          $errJson = @{ ok = $false; error = "No Windows printer '$requestedName' installed and no LAN IP saved. Open EPSON LAN setup in Chrome to enter or scan printer IP." } | ConvertTo-Json -Compress
          Send-JsonResponse $res 404 $errJson
          continue
        }

        $winErr = 0
        $ok = [RawPrinterHelper]::SendBytesToPrinter($targetPrinter, $rawBytes, $docName, [ref]$winErr)
        if ($ok) {
          Write-Host "[$(Get-Date -Format 'HH:mm:ss')] Printed $docName -> $targetPrinter ($($rawBytes.Length) bytes)" -ForegroundColor Green
          $okJson = @{ ok = $true; printer = $targetPrinter } | ConvertTo-Json -Compress
          Send-JsonResponse $res 200 $okJson
        } else {
          $errJson = @{ ok = $false; error = "Windows spooler error code $winErr printing to $targetPrinter." } | ConvertTo-Json -Compress
          Send-JsonResponse $res 500 $errJson
        }
      } catch {
        $msg = $_.Exception.Message
        $errJson = @{ ok = $false; error = $msg } | ConvertTo-Json -Compress
        Send-JsonResponse $res 500 $errJson
      }
      continue
    }

    Send-JsonResponse $res 404 '{"ok":false,"error":"Not found"}'
  }
} finally {
  $listener.Stop()
}

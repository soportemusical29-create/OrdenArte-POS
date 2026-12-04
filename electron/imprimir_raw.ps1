# imprimir_raw.ps1 — envia bytes ESC/POS directos a la cola de Windows.
# Uso: powershell -NoProfile -ExecutionPolicy Bypass -File imprimir_raw.ps1 -Printer "Caja USB" -Archivo ticket.bin
param(
  [string]$Printer = '',
  [Parameter(Mandatory = $true)][string]$Archivo
)

$ErrorActionPreference = 'Stop'
if (-not $Printer) {
  $Printer = (Get-CimInstance Win32_Printer | Where-Object { $_.Default } | Select-Object -First 1).Name
}
if (-not $Printer) { throw 'No hay impresora configurada ni impresora predeterminada' }
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

public static class RawPrinter
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public struct DOCINFO
    {
        [MarshalAs(UnmanagedType.LPWStr)] public string pDocName;
        [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile;
        [MarshalAs(UnmanagedType.LPWStr)] public string pDataType;
    }

    [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
    public static extern bool OpenPrinter(string pPrinterName, out IntPtr phPrinter, IntPtr pDefault);

    [DllImport("winspool.drv", SetLastError = true)]
    public static extern bool ClosePrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
    public static extern int StartDocPrinter(IntPtr hPrinter, int Level, ref DOCINFO di);

    [DllImport("winspool.drv", SetLastError = true)]
    public static extern bool EndDocPrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", SetLastError = true)]
    public static extern bool StartPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", SetLastError = true)]
    public static extern bool EndPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", SetLastError = true)]
    public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, int dwCount, out int dwWritten);
}
'@

$bytes = [System.IO.File]::ReadAllBytes($Archivo)
if ($bytes.Length -eq 0) { throw 'El archivo de impresion esta vacio' }

$di = New-Object RawPrinter+DOCINFO
$di.pDocName = 'OrdenArte - Ticket'
$di.pOutputFile = $null
$di.pDataType = 'raw'

$handle = [IntPtr]::Zero
if (-not [RawPrinter]::OpenPrinter($Printer, [ref]$handle, [IntPtr]::Zero)) {
  throw "No se pudo abrir la impresora '$Printer': $([Runtime.InteropServices.Marshal]::GetLastWin32Error())"
}

$escritos = 0
try {
  $docId = [RawPrinter]::StartDocPrinter($handle, 1, [ref]$di)
  if ($docId -eq 0) { throw "No se pudo iniciar el documento: $([Runtime.InteropServices.Marshal]::GetLastWin32Error())" }
  try {
    if (-not [RawPrinter]::StartPagePrinter($handle)) { throw 'No se pudo iniciar la pagina' }
    $ptr = [Runtime.InteropServices.Marshal]::AllocHGlobal($bytes.Length)
    try {
      [Runtime.InteropServices.Marshal]::Copy($bytes, 0, $ptr, $bytes.Length)
      if (-not [RawPrinter]::WritePrinter($handle, $ptr, $bytes.Length, [ref]$escritos)) {
        throw "No se pudo escribir: $([Runtime.InteropServices.Marshal]::GetLastWin32Error())"
      }
    } finally {
      [Runtime.InteropServices.Marshal]::FreeHGlobal($ptr)
    }
    [void][RawPrinter]::EndPagePrinter($handle)
  } finally {
    [void][RawPrinter]::EndDocPrinter($handle)
  }
} finally {
  [void][RawPrinter]::ClosePrinter($handle)
}

Write-Output "OK $escritos bytes"

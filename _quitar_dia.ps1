$ErrorActionPreference = 'Stop'
$f = 'C:\Users\pc\Documents\Default Project\softrestaurant-pos\frontend\src\pages\Caja.jsx'
$utf8 = New-Object System.Text.UTF8Encoding($false)  # sin BOM, igual que el original
$t = [IO.File]::ReadAllText($f, [Text.Encoding]::UTF8)

$rep = [ordered]@{
  'turno / día'  = 'turno'
  'turno/día'    = 'turno'
  'turnos / días' = 'turnos'
  'turnos/días'  = 'turnos'
  'Historial de turnos / días' = 'Historial de turnos'
  'Apertura de turno / día' = 'Apertura de turno'
  'Cerrar turno / día' = 'Cerrar turno'
  'Cerrar turno / día' = 'Cerrar turno'
  'turno/día con ingreso' = 'turno con ingreso'
  'Abierto el ' = 'Abierto el '
}

$cambios = 0
foreach ($k in $rep.Keys) {
  $antes = ([regex]::Matches($t, [regex]::Escape($k))).Count
  if ($antes -gt 0) {
    $t = $t.Replace($k, $rep[$k])
    $cambios += $antes
    Write-Output "OK: '$k' -> '$($rep[$k])' x$antes"
  }
}

[IO.File]::WriteAllText($f, $t, $utf8)

$v = [IO.File]::ReadAllText($f, [Text.Encoding]::UTF8)
Write-Output "TOTAL reemplazos: $cambios"
Write-Output "Quedan 'turno / dia': " + ([regex]::Matches($v, 'turno\s*/\s*d' + [char]0x00ED + 'a')).Count
Write-Output "Quedan 'turnos / dias': " + ([regex]::Matches($v, 'turnos\s*/\s*d' + [char]0x00ED + 'as')).Count

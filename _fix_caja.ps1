$ErrorActionPreference = 'Stop'
$root = 'C:\Users\pc\Documents\Default Project\softrestaurant-pos'
$f = Join-Path $root 'frontend\src\pages\Caja.jsx'
$encNew = New-Object System.Text.UTF8Encoding($false)  # sin BOM

$t = [IO.File]::ReadAllText($f, [Text.Encoding]::UTF8)
$rep = @(
  @('turno / día', 'turno'),
  @('turno/día', 'turno'),
  @('turnos / días', 'turnos'),
  @('turnos/días', 'turnos'),
  @('turno/día con ingreso de dinero,', 'turno con ingreso de dinero,'),
  @('Apertura de turno / día', 'Apertura de turno'),
  @('Cerrar turno / día', 'Cerrar turno'),
  @('turnos / días', 'turnos'),
  @('Historial de turnos / días', 'Historial de turnos')
)
foreach ($p in $rep) { $t = $t.Replace($p[0], $p[1]) }

[IO.File]::WriteAllText($f, $t, $encNew)

# verificar
$v = [IO.File]::ReadAllText($f, [Text.Encoding]::UTF8)
"RESULTADO Caja.jsx:"
"  quedan 'turno / día': " + ([regex]::Matches($v, 'turno\s*/\s*d' + [char]0x00ED + 'a')).Count
"  quedan 'turno/día': "   + ([regex]::Matches($v, 'turno\s*/\s*d' + [char]0x00ED + 'a')).Count
"  quedan 'turnos / días': " + ([regex]::Matches($v, 'turnos\s*/\s*d' + [char]0x00ED + 'as')).Count

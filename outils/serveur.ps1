# Petit serveur local pour tester l'appli : http://localhost:8765
$racine = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$types = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.svg'='image/svg+xml'; '.png'='image/png'; '.webmanifest'='application/manifest+json' }
$s = New-Object System.Net.HttpListener
$s.Prefixes.Add('http://localhost:8765/'); $s.Start(); Write-Output 'Pret : http://localhost:8765'
while ($s.IsListening) {
  $c = $s.GetContext(); $r = $c.Response
  try {
    $p = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath).TrimStart('/'); if (-not $p) { $p = 'index.html' }
    $f = [IO.Path]::GetFullPath((Join-Path $racine $p))
    if ($f.StartsWith($racine + '\') -and [IO.File]::Exists($f)) {
      $o = [IO.File]::ReadAllBytes($f); $t = $types[[IO.Path]::GetExtension($f)]; if (-not $t) { $t = 'application/octet-stream' }
      $r.ContentType = $t; $r.Headers.Add('Cache-Control','no-store'); $r.OutputStream.Write($o,0,$o.Length)
    } else { $r.StatusCode = 404 }
  } catch { try { $r.StatusCode = 500 } catch {} } finally { try { $r.Close() } catch {} }
}

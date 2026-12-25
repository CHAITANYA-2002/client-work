# Yantrabook one-command bootstrap: deps -> deterministic database -> both servers.
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')

Write-Host '==> Python dependencies'
pip install -q -r requirements.txt

Write-Host '==> Building deterministic demo database'
python etl/generate_raw.py
python etl/run_etl.py
python etl/seed_ops.py

Write-Host '==> Frontend dependencies'
Push-Location web
npm ci --no-audit --no-fund
Pop-Location

Write-Host '==> Starting API on :8000 (background) and web on :5173'
$api = Start-Process python -ArgumentList '-m','uvicorn','api.main:app','--port','8000' -PassThru -WindowStyle Hidden
try {
    Set-Location web
    npm run dev
} finally {
    if ($api -and -not $api.HasExited) { Stop-Process -Id $api.Id -Force }
}

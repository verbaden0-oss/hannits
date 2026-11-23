$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$outDir = Join-Path $PSScriptRoot "dist"
$webOutDir = Join-Path $outDir "web"
$exePath = Join-Path $outDir "Stride.exe"
$icoPath = Join-Path $PSScriptRoot "stride.ico"
$pngIconPath = Join-Path $repoRoot "public\icons\icon-192.png"
$csPath = Join-Path $PSScriptRoot "StrideLauncher.cs"
$cscPath = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"

if (-not (Test-Path $cscPath)) {
    throw "csc.exe not found at $cscPath"
}

Write-Host "[1/4] Building Stride web bundle..."
Push-Location $repoRoot
try {
    bun run build
    if ($LASTEXITCODE -ne 0) { throw "bun run build failed with exit code $LASTEXITCODE" }
}
finally {
    Pop-Location
}

Write-Host "[2/4] Generating Windows .ico from icon-192.png..."
Add-Type -AssemblyName System.Drawing
$bmp = [System.Drawing.Bitmap]::FromFile($pngIconPath)
try {
    $resized = New-Object System.Drawing.Bitmap($bmp, 64, 64)
    try {
        $pngStream = New-Object System.IO.MemoryStream
        $resized.Save($pngStream, [System.Drawing.Imaging.ImageFormat]::Png)
        $pngBytes = $pngStream.ToArray()
        $pngStream.Dispose()

        $fs = [System.IO.File]::Open($icoPath, [System.IO.FileMode]::Create)
        $bw = New-Object System.IO.BinaryWriter($fs)
        try {
            # ICO header: reserved(2)=0, type(2)=1, count(2)=1
            $bw.Write([uint16]0)
            $bw.Write([uint16]1)
            $bw.Write([uint16]1)
            # ICONDIRENTRY: width(1), height(1), colors(1), reserved(1), planes(2), bpp(2), size(4), offset(4)
            $bw.Write([byte]64)
            $bw.Write([byte]64)
            $bw.Write([byte]0)
            $bw.Write([byte]0)
            $bw.Write([uint16]1)
            $bw.Write([uint16]32)
            $bw.Write([uint32]$pngBytes.Length)
            $bw.Write([uint32]22)
            $bw.Write($pngBytes)
        }
        finally {
            $bw.Dispose()
            $fs.Dispose()
        }
    }
    finally {
        $resized.Dispose()
    }
}
finally {
    $bmp.Dispose()
}

Write-Host "[3/4] Compiling Stride.exe..."
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
& $cscPath /nologo /optimize+ /platform:x64 /target:winexe /win32icon:$icoPath /out:$exePath /r:System.Windows.Forms.dll $csPath
if ($LASTEXITCODE -ne 0) { throw "csc.exe failed with exit code $LASTEXITCODE" }

Write-Host "[4/4] Copying web bundle to $webOutDir..."
if (Test-Path $webOutDir) { Remove-Item -Recurse -Force $webOutDir }
Copy-Item -Recurse -Force (Join-Path $repoRoot "dist") $webOutDir

Write-Host "Done! Desktop build ready at: $exePath"

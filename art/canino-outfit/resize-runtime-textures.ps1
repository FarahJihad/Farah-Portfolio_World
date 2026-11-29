param(
    [Parameter(Mandatory = $true)][string]$Directory
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$items = Get-Content -LiteralPath (Join-Path $Directory 'textures.json') -Raw | ConvertFrom-Json
foreach ($item in $items) {
    $inputFile = Join-Path $Directory ($item.index.ToString() + '.source')
    $outputFile = Join-Path $Directory ($item.index.ToString() + '.png')
    try {
        $image = [System.Drawing.Image]::FromStream([IO.MemoryStream]::new([IO.File]::ReadAllBytes($inputFile)))
    } catch {
        Write-Warning ("Texture " + $item.index + " keeps its original encoding. " + $_.Exception.Message)
        continue
    }
    try {
        $scale = [Math]::Min(1, $item.limit / [Math]::Max($image.Width, $image.Height))
        if ($scale -ge 1) { continue }
        $width = [Math]::Max(1, [int][Math]::Round($image.Width * $scale))
        $height = [Math]::Max(1, [int][Math]::Round($image.Height * $scale))
        $bitmap = [System.Drawing.Bitmap]::new($width, $height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
        try {
            $draw = [System.Drawing.Graphics]::FromImage($bitmap)
            try {
                $draw.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
                $draw.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
                $rect = [System.Drawing.Rectangle]::new(0, 0, $width, $height)
                $sampling = [System.Drawing.Imaging.ImageAttributes]::new()
                try {
                    $sampling.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)
                    $draw.DrawImage($image, $rect, 0, 0, $image.Width, $image.Height,
                        [System.Drawing.GraphicsUnit]::Pixel, $sampling)
                } finally { $sampling.Dispose() }
            } finally { $draw.Dispose() }
            $bitmap.Save($outputFile, [System.Drawing.Imaging.ImageFormat]::Png)
        } finally { $bitmap.Dispose() }
    } finally { $image.Dispose() }
}

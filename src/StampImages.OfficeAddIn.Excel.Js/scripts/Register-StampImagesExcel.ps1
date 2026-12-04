[CmdletBinding(DefaultParameterSetName = 'Register')]
param(
    [Parameter(ParameterSetName = 'Register')]
    [ValidatePattern('^\\\\[^\\]+\\[^\\]+')]
    [string]$CatalogPath,

    [Parameter(Mandatory, ParameterSetName = 'CreateShare')]
    [switch]$CreateShare,

    [Parameter(Mandatory, ParameterSetName = 'CreateShare')]
    [string]$ShareName,

    [Parameter(Mandatory, ParameterSetName = 'CreateShare')]
    [string]$ShareDirectory,

    [Parameter(Mandatory, ParameterSetName = 'CreateShare')]
    [string]$Reader
)

$ErrorActionPreference = 'Stop'

if ($CreateShare) {
    $existingShare = Get-SmbShare -Name $ShareName -ErrorAction SilentlyContinue
    if ($existingShare) {
        if ($existingShare.Path -ne $ShareDirectory) {
            throw "The SMB share '$ShareName' already points to a different folder."
        }
    } else {
        New-SmbShare -Name $ShareName -Path $ShareDirectory -ReadAccess $Reader | Out-Null
    }
    return
}

if (!$CatalogPath) {
    if ($PSScriptRoot.StartsWith('\\')) {
        $CatalogPath = $PSScriptRoot
    } else {
        $manifest = Join-Path $PSScriptRoot 'manifest.xml'
        if (!(Test-Path -LiteralPath $manifest -PathType Leaf)) {
            throw 'Extract manifest.xml and this script into the same folder.'
        }

        $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
        $shareName = "StampImagesExcel-$($identity.User.Value)"
        $shareDirectory = Join-Path $env:LOCALAPPDATA 'StampImages\ExcelAddins'
        New-Item -ItemType Directory -Path $shareDirectory -Force | Out-Null
        $installedManifest = Join-Path $shareDirectory 'manifest.xml'
        if ($manifest -ne $installedManifest) {
            Copy-Item -LiteralPath $manifest -Destination $installedManifest -Force
        }

        $CatalogPath = "\\$([Environment]::MachineName)\$shareName"
        $sharedManifest = "$CatalogPath\manifest.xml"
        if (!(Test-Path -LiteralPath $sharedManifest -PathType Leaf)) {
            # Elevate only the SMB share creation so HKCU still refers to the Excel user.
            $powerShell = Join-Path ([Environment]::SystemDirectory) 'WindowsPowerShell\v1.0\powershell.exe'
            $arguments = @(
                '-NoProfile', '-ExecutionPolicy', (Get-ExecutionPolicy),
                '-File', ('"{0}"' -f $PSCommandPath), '-CreateShare',
                '-ShareName', $shareName, '-ShareDirectory', ('"{0}"' -f $shareDirectory),
                '-Reader', ('"{0}"' -f $identity.Name)
            )
            $process = Start-Process -FilePath $powerShell -ArgumentList $arguments -Verb RunAs -WindowStyle Hidden -Wait -PassThru
            if ($process.ExitCode -ne 0) {
                throw 'Could not create the SMB share. Run again or supply an existing share with -CatalogPath.'
            }
        }
        if (!(Test-Path -LiteralPath $sharedManifest -PathType Leaf) -or
            (Get-FileHash -LiteralPath $sharedManifest).Hash -ne (Get-FileHash -LiteralPath $installedManifest).Hash) {
            throw "The installed manifest is not available at '$sharedManifest'."
        }
    }
}

$CatalogPath = $CatalogPath.TrimEnd('\')
if (!(Test-Path -LiteralPath "$CatalogPath\manifest.xml" -PathType Leaf)) {
    throw "manifest.xml was not found in '$CatalogPath'."
}

$catalogId = '{B3DBDB60-E56D-4174-B9C6-903EB8C6689C}'
$key = "HKCU:\Software\Microsoft\Office\16.0\WEF\TrustedCatalogs\$catalogId"
if (!(Test-Path -LiteralPath $key)) {
    New-Item -Path $key -Force | Out-Null
}
New-ItemProperty -LiteralPath $key -Name Id -Value $catalogId -PropertyType String -Force | Out-Null
New-ItemProperty -LiteralPath $key -Name Url -Value $CatalogPath -PropertyType String -Force | Out-Null
New-ItemProperty -LiteralPath $key -Name Flags -Value 1 -PropertyType DWord -Force | Out-Null

Write-Output "Registered $CatalogPath. Restart Excel to see StampImages under Shared Folder."

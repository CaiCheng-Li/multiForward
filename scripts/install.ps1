<#
.SYNOPSIS
    Installs MultiForward on Windows, or updates it if it's already installed.

.DESCRIPTION
    1. Checks for Git, Node.js 22+ and pnpm, and offers to install the ones that are missing.
    2. Downloads Vencord and MultiForward, or updates them if they're already there.
    3. Builds Vencord.
    4. Makes Discord load that build. Waits for you to quit Discord if it's running.

.PARAMETER VencordDir
    Where Vencord's source code is, or should go. By default this is the Vencord folder that contains this script,
    then the current folder if it's a Vencord folder, then Documents\Vencord.

.PARAMETER Branch
    Which Discord to set up: stable, ptb or canary.

.PARAMETER Source
    Where to download MultiForward from. Only needed to install a fork.

.PARAMETER SkipDiscord
    Build Vencord, but leave Discord alone. Use this with Vesktop.

.PARAMETER Yes
    Install missing tools without asking first.

.EXAMPLE
    irm https://raw.githubusercontent.com/CaiCheng-Li/multiForward/main/scripts/install.ps1 | iex

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File src\userplugins\multiForward\scripts\install.ps1 -Branch canary
#>
param(
    [string]$VencordDir,
    [ValidateSet("stable", "ptb", "canary")][string]$Branch = "stable",
    [string]$Source = "https://github.com/CaiCheng-Li/multiForward",
    [switch]$SkipDiscord,
    [switch]$Yes
)

# Everything lives in a function because "irm | iex" runs in the user's own PowerShell window,
# where "exit" would close it and preference variables would stick around
function Install-MultiForward {
    $ErrorActionPreference = "Stop"

    function Write-Step([string]$Text) {
        Write-Host ""
        Write-Host "== $Text" -ForegroundColor Cyan
    }

    # Only .exe and .cmd. Windows blocks npm.ps1 and pnpm.ps1 by default, and PowerShell would pick those first.
    function Find-Tool([string]$Name) {
        Get-Command "$Name.exe", "$Name.cmd" -CommandType Application -ErrorAction SilentlyContinue |
            Select-Object -First 1 -ExpandProperty Source
    }

    function Invoke-Tool([string]$Tool, [string[]]$Arguments) {
        & $Tool @Arguments | Out-Host
        if ($LASTEXITCODE -ne 0) {
            throw "'$([IO.Path]::GetFileNameWithoutExtension($Tool)) $($Arguments -join ' ')' failed. The reason is in the output above."
        }
    }

    function Get-RequiredTool([string]$Name, [string]$Label, [string]$Installer, [string[]]$InstallArguments, [string]$Website) {
        $tool = Find-Tool $Name
        if ($tool) { return $tool }

        $installerTool = Find-Tool $Installer
        if (-not $installerTool) { throw "$Label isn't installed. Get it from $Website, then run this again." }

        if (-not $Yes) {
            $answer = Read-Host "$Label isn't installed. Install it now with $Installer? [Y/n]"
            if ($answer -and $answer -notmatch "^\s*y") { throw "$Label is needed. Get it from $Website, then run this again." }
        }
        Invoke-Tool $installerTool $InstallArguments

        # This window still has the PATH from before the install
        $env:Path = @(
            $env:Path
            [Environment]::GetEnvironmentVariable("Path", "Machine")
            [Environment]::GetEnvironmentVariable("Path", "User")
        ) -join ";"

        $tool = Find-Tool $Name
        if (-not $tool) { throw "$Label was installed, but this window can't find it yet. Open a new PowerShell window and run this again." }
        return $tool
    }

    function Test-VencordDir([string]$Dir) {
        $package = Join-Path $Dir "package.json"
        (Test-Path $package) -and (Get-Content $package -Raw) -match '"name":\s*"vencord"'
    }

    # Clones the repo, or updates it if it's already there
    function Sync-Repo([string]$Name, [string]$Url, [string]$Dir) {
        if (-not (Test-Path $Dir)) {
            Invoke-Tool $git @("clone", $Url, $Dir)
        } elseif (Test-Path (Join-Path $Dir ".git")) {
            Invoke-Tool $git @("-C", $Dir, "pull", "--ff-only")
        } else {
            throw "$Dir wasn't downloaded with Git, so it can't be updated. Move or delete that folder and run this again to get a fresh copy of $Name."
        }
    }

    Write-Step "Checking tools"
    $git = Get-RequiredTool "git" "Git" "winget" @("install", "--exact", "--id", "Git.Git", "--source", "winget") "https://git-scm.com/downloads"
    $node = Get-RequiredTool "node" "Node.js" "winget" @("install", "--exact", "--id", "OpenJS.NodeJS.LTS", "--source", "winget") "https://nodejs.org/en/download"

    $nodeVersion = (& $node --version).TrimStart("v")
    if ([int]$nodeVersion.Split(".")[0] -lt 22) {
        throw "Vencord needs Node.js 22 or newer, and this computer has $nodeVersion. Update it from https://nodejs.org/en/download, then run this again."
    }

    $pnpm = Get-RequiredTool "pnpm" "pnpm" "npm" @("install", "--global", "pnpm") "https://pnpm.io/installation"
    Write-Host "Git, Node.js $nodeVersion and pnpm are ready."

    if (-not $VencordDir) {
        $parentVencord = if ($PSScriptRoot) { Join-Path $PSScriptRoot "..\..\..\.." }
        $VencordDir =
            if ($parentVencord -and (Test-VencordDir $parentVencord)) { $parentVencord }
            elseif (Test-VencordDir $PWD.ProviderPath) { $PWD.ProviderPath }
            else { Join-Path $HOME "Documents\Vencord" }
    }
    $VencordDir = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($VencordDir)
    if ((Test-Path $VencordDir) -and -not (Test-VencordDir $VencordDir)) {
        throw "$VencordDir already exists and isn't a Vencord folder. Use -VencordDir to pick another place."
    }

    $pluginDir = Join-Path $VencordDir "src\userplugins\multiForward"
    $isUpdate = Test-Path $pluginDir

    Write-Step "Vencord, in $VencordDir"
    Sync-Repo "Vencord" "https://github.com/Vendicated/Vencord" $VencordDir

    Write-Step "MultiForward, in $pluginDir"
    Sync-Repo "MultiForward" $Source $pluginDir

    Write-Step "Building Vencord"
    Push-Location $VencordDir
    try {
        Invoke-Tool $pnpm @("install", "--frozen-lockfile")
        Invoke-Tool $pnpm @("build")
    } finally {
        Pop-Location
    }

    if (-not $SkipDiscord) {
        Write-Step "Setting up Discord"
        $discordDir = Join-Path $env:LOCALAPPDATA @{ stable = "Discord"; ptb = "DiscordPTB"; canary = "DiscordCanary" }[$Branch]
        if (-not (Test-Path $discordDir)) {
            throw "Vencord is built, but Discord isn't installed at $discordDir. For Discord PTB, Discord Canary or Vesktop, see https://github.com/CaiCheng-Li/multiForward#vesktop-ptb-and-canary"
        }
        Invoke-Tool $node @((Join-Path $pluginDir "scripts\inject.mjs"), "--branch", $Branch)
    }

    Write-Host ""
    if ($SkipDiscord) {
        Write-Host "In Vesktop, set Vesktop Settings > Vencord Location to $(Join-Path $VencordDir 'dist'), then restart it."
    }
    if ($isUpdate) {
        Write-Host "MultiForward is up to date. If Discord is open, quit it from its tray icon and start it again to load the new version." -ForegroundColor Green
    } else {
        Write-Host "MultiForward is installed. Start Discord, open User Settings > Vencord > Plugins and turn on MultiForward." -ForegroundColor Green
    }
}

try {
    Install-MultiForward
} catch {
    Write-Host ""
    Write-Host "ERROR: $($_.Exception.Message)" -ForegroundColor Red
    if ($PSCommandPath) { exit 1 }
}

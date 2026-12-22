$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]
$propsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties,Windows.Media.Control,ContentType=WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 } | Select-Object -First 1
function Wait-MediaOperation($operation, $type) {
    $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
    if (!$task.Wait(2500)) { throw 'Media operation timed out' }
    $task.Result
}
$manager = Wait-MediaOperation ($managerType::RequestAsync()) $managerType
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$known = @{}
$last = ''
while ($null -ne ($request = [Console]::ReadLine())) {
    $targets = @{}
    $items = @()
    $next = @{}
    foreach ($s in $manager.GetSessions()) {
        try {
            $id = $s.SourceAppUserModelId
            $state = $s.GetPlaybackInfo().PlaybackStatus.ToString()
            if ($state -notin 'Playing','Paused') { continue }
            if ($id -match 'Spotify') { $source = 'Spotify' }
            elseif ($id -match 'Chrome|MSEdge|Firefox|Brave|Opera|Vivaldi|MicrosoftEdge') { $source = 'Browser' }
            else { continue }
            $p = Wait-MediaOperation ($s.TryGetMediaPropertiesAsync()) $propsType
            if (!$p.Title) { continue }
            if ($source -eq 'Browser') {
                $key = "$id|$($p.Title)|$($p.Artist)"
                if ($known[$key]) { $source = 'YouTube' }
                else {
                    $windows = Get-Process -Name chrome,msedge,firefox,brave,opera,vivaldi -ErrorAction SilentlyContinue
                    foreach ($window in $windows) {
                        $caption = $window.MainWindowTitle
                        if (!$caption.Contains($p.Title)) { continue }
                        if ($caption -match ' - YouTube( Music)?( - |$)') { $source = 'YouTube'; break }
                    }
                }

            }
            if ($source -eq 'Browser') { continue }
            $key = "$id|$($p.Title)|$($p.Artist)"
            $token = $known[$key]
            if (!$token) { $token = [guid]::NewGuid().ToString('N') }
            $next[$key] = $token
            $targets[$token] = $s
            $controls = $s.GetPlaybackInfo().Controls
            $item = @{token=$token; state=$state; previous=$controls.IsPreviousEnabled; next=$controls.IsNextEnabled}
            if ($state -eq 'Playing') {
                $item.source = $source
                $item.player = 'spotify.exe'
                if ($source -eq 'YouTube') {
                    $item.player = ''
                    if ($id -match '(chrome|msedge|firefox|brave|opera|vivaldi)') {
                        $item.player = $Matches[1].ToLowerInvariant() + '.exe'
                    }
                }
                $item.title = $p.Title
                $item.artist = $p.Artist
                try {
                    $line = $s.GetTimelineProperties()
                    $length = ($line.EndTime - $line.StartTime).TotalSeconds
                    if ($length -gt 0 -and $length -lt 604800) {
                        $age = ([DateTimeOffset]::Now - $line.LastUpdatedTime).TotalSeconds
                        $position = ($line.Position - $line.StartTime).TotalSeconds
                        $rate = $s.GetPlaybackInfo().PlaybackRate
                        if (!$rate) { $rate = 1 }
                        if ($age -gt 0 -and $position + $age * $rate -le $length) {
                            $position += $age * $rate
                        }
                        $item.duration = $length
                        $item.position = $position
                        $item.rate = $rate
                    }
                } catch { }
            }
            $items += $item
        } catch { continue }
    }
    $known = $next
    $selected = $items | Sort-Object @{Expression={$_.state -eq 'Playing'};Descending=$true}, @{Expression={$_.token -eq $last};Descending=$true} | Select-Object -First 1
    $ok = $false
    if ($selected) {
        $last = $selected.token
        $target = $targets[$last]
        try {
            if ($request -eq "pause/$last" -and $selected.state -eq 'Playing') {
                $ok = Wait-MediaOperation ($target.TryPauseAsync()) ([bool])
            } elseif ($request -eq "play/$last" -and $selected.state -eq 'Paused') {
                $ok = Wait-MediaOperation ($target.TryPlayAsync()) ([bool])
            } elseif ($request -eq "previous/$last" -and $selected.previous) {
                $ok = Wait-MediaOperation ($target.TrySkipPreviousAsync()) ([bool])
            } elseif ($request -eq "next/$last" -and $selected.next) {
                $ok = Wait-MediaOperation ($target.TrySkipNextAsync()) ([bool])
            }
        } catch { $ok = $false }
    }
    [Console]::WriteLine((ConvertTo-Json -InputObject @{item=$selected; ok=$ok} -Compress))
}


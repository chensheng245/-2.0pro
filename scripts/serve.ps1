param(
    [int]$Port = 8765,
    [string]$Root = "C:\Users\Administrator\.gemini\antigravity\scratch\jlpt-learning-web"
)

Add-Type -AssemblyName System.Web
Add-Type -AssemblyName System.Net.Http

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:$Port/")
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Output "Serving $Root on http://localhost:$Port/ (with /api/tts + /api/jdict)"

$httpClient = New-Object System.Net.Http.HttpClient
$httpClient.Timeout = [TimeSpan]::FromSeconds(8)
$httpClient.DefaultRequestHeaders.Add("User-Agent", "KotobaShiori/1.0 (Japanese Learning Studio)")

$ttsCache = @{}
$dictCache = @{}

function Extract-JaWiktionaryDef([string]$extract) {
    if (-not $extract) { return "" }
    # Narrow down to == 日本語 == section if present
    $jaPart = $extract
    if ($extract -match "(?s)==\s*日本語\s*==(.+?)(?:\n==[^=]|$)") {
        $jaPart = $matches[1]
    }
    $lines = $jaPart -split "`r?`n"
    $defs = New-Object System.Collections.ArrayList
    $skipSection = $false
    foreach ($rawLine in $lines) {
        $line = $rawLine.Trim()
        if (-not $line) { continue }
        if ($line -match "^===") {
            $skipSection = ($line -match "発音|語源|翻訳|関連語|類義語|対義語|活用|異表記|参照|出典|外部リンク|成句|複合語|派生語|熟語")
            continue
        }
        if ($skipSection) { continue }
        # Skip pure reading header lines like "旅行 (りょこう)" or IPA/pitch lines
        if ($line -match "^\(東京式\)|^\[|^IPA:") { continue }
        if ($line.Length -ge 6) {
            [void]$defs.Add($line)
            if ($defs.Count -ge 3) { break }
        }
    }
    return (($defs -join " ").Trim())
}

$mimeTypes = @{
    ".html" = "text/html; charset=utf-8"
    ".css"  = "text/css; charset=utf-8"
    ".js"   = "application/javascript; charset=utf-8"
    ".json" = "application/json; charset=utf-8"
    ".svg"  = "image/svg+xml"
    ".png"  = "image/png"
    ".ico"  = "image/x-icon"
}

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $reqPath = $context.Request.Url.LocalPath

        # 1. Japanese TTS Audio Proxy
        if ($reqPath -eq "/api/tts") {
            try {
                $qs = [System.Web.HttpUtility]::ParseQueryString($context.Request.Url.Query)
                $provider = ($qs["provider"] + "").ToLower()
                $text = ($qs["text"] + "").Trim()
                if (-not $text) {
                    $context.Response.StatusCode = 400
                    $context.Response.OutputStream.Close()
                    continue
                }

                $cacheKey = "$provider|$text"
                $audioBytes = $null
                if ($ttsCache.ContainsKey($cacheKey)) {
                    $audioBytes = $ttsCache[$cacheKey]
                } else {
                    $enc = [uri]::EscapeDataString($text)
                    $targetUrl = switch ($provider) {
                        "baidu"  { "https://fanyi.baidu.com/gettts?lan=jp&text=$enc&spd=3&source=web" }
                        "youdao" { "https://dict.youdao.com/dictvoice?le=jap&audio=$enc" }
                        default  { "https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=ja&q=$enc" }
                    }
                    $resp = $httpClient.GetAsync($targetUrl).GetAwaiter().GetResult()
                    if ($resp.IsSuccessStatusCode) {
                        $bytes = $resp.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()
                        if ($bytes.Length -gt 200) {
                            $audioBytes = $bytes
                            if ($ttsCache.Count -gt 400) { $ttsCache.Clear() }
                            $ttsCache[$cacheKey] = $audioBytes
                        }
                    }
                }

                if ($null -ne $audioBytes) {
                    $context.Response.StatusCode = 200
                    $context.Response.ContentType = "audio/mpeg"
                    $context.Response.Headers.Add("Cache-Control", "public, max-age=86400")
                    $context.Response.ContentLength64 = $audioBytes.Length
                    $context.Response.OutputStream.Write($audioBytes, 0, $audioBytes.Length)
                } else {
                    $context.Response.StatusCode = 502
                }
            } catch {
                $context.Response.StatusCode = 502
            }
            $context.Response.OutputStream.Close()
            continue
        }

        # 2. Japanese-to-Japanese Dictionary Lookup Proxy (/api/jdict?word=...)
        if ($reqPath -eq "/api/jdict") {
            try {
                $qs = [System.Web.HttpUtility]::ParseQueryString($context.Request.Url.Query)
                $word = ($qs["word"] + "").Trim()
                if (-not $word) {
                    $context.Response.StatusCode = 400
                    $context.Response.OutputStream.Close()
                    continue
                }

                if ($dictCache.ContainsKey($word)) {
                    $outJson = $dictCache[$word]
                } else {
                    $enc = [uri]::EscapeDataString($word)
                    $jpDef = ""
                    $reading = ""
                    $jlpt = ""
                    $source = ""
                    $pos = ""

                    # Try Japanese Wiktionary first for authentic Japanese-to-Japanese definition
                    try {
                        $wUrl = "https://ja.wiktionary.org/w/api.php?action=query&prop=extracts&explaintext=1&exchars=900&format=json&redirects=1&titles=$enc"
                        $wResp = $httpClient.GetStringAsync($wUrl).GetAwaiter().GetResult()
                        $wObj = $wResp | ConvertFrom-Json
                        foreach ($p in $wObj.query.pages.PSObject.Properties) {
                            if ($p.Value.extract) {
                                $d = Extract-JaWiktionaryDef $p.Value.extract
                                if ($d) {
                                    $jpDef = $d
                                    $source = "Wiktionary日本語版"
                                }
                                break
                            }
                        }
                    } catch {}

                    # Fallback to Japanese Wikipedia summary if Wiktionary had no Japanese definition
                    if (-not $jpDef) {
                        try {
                            $wikiUrl = "https://ja.wikipedia.org/api/rest_v1/page/summary/$enc"
                            $wikiResp = $httpClient.GetStringAsync($wikiUrl).GetAwaiter().GetResult()
                            $wikiObj = $wikiResp | ConvertFrom-Json
                            if ($wikiObj.extract) {
                                $jpDef = $wikiObj.extract.Trim()
                                $source = "Wikipedia日本語版"
                            }
                        } catch {}
                    }

                    # Also check Jisho for reading & JLPT level metadata
                    try {
                        $jUrl = "https://jisho.org/api/v1/search/words?keyword=$enc"
                        $jResp = $httpClient.GetStringAsync($jUrl).GetAwaiter().GetResult()
                        $jObj = $jResp | ConvertFrom-Json
                        if ($jObj.data -and $jObj.data.Count -gt 0) {
                            $first = $jObj.data[0]
                            if ($first.japanese -and $first.japanese.Count -gt 0) {
                                $reading = $first.japanese[0].reading
                            }
                            if ($first.jlpt -and $first.jlpt.Count -gt 0) {
                                $jlpt = ($first.jlpt[0] -replace "jlpt-", "").ToUpper()
                            }
                            if ($first.senses -and $first.senses.Count -gt 0 -and $first.senses[0].parts_of_speech) {
                                $pos = ($first.senses[0].parts_of_speech | Select-Object -First 2) -join " / "
                            }
                        }
                    } catch {}

                    $result = [ordered]@{
                        word    = $word
                        reading = $reading
                        jpDef   = $jpDef
                        jlpt    = $jlpt
                        pos     = $pos
                        source  = $source
                    }
                    $outJson = $result | ConvertTo-Json -Compress
                    if ($dictCache.Count -gt 500) { $dictCache.Clear() }
                    $dictCache[$word] = $outJson
                }

                $bytes = [System.Text.Encoding]::UTF8.GetBytes($outJson)
                $context.Response.StatusCode = 200
                $context.Response.ContentType = "application/json; charset=utf-8"
                $context.Response.Headers.Add("Cache-Control", "public, max-age=86400")
                $context.Response.ContentLength64 = $bytes.Length
                $context.Response.OutputStream.Write($bytes, 0, $bytes.Length)
            } catch {
                $context.Response.StatusCode = 500
            }
            $context.Response.OutputStream.Close()
            continue
        }

        if ($reqPath -eq "/") { $reqPath = "/index.html" }
        $rel = $reqPath.TrimStart("/").Replace("/", "\")
        $fullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $rel))

        if ($fullPath.StartsWith($Root, [System.StringComparison]::OrdinalIgnoreCase) -and (Test-Path $fullPath -PathType Leaf)) {
            $ext = [System.IO.Path]::GetExtension($fullPath).ToLower()
            $context.Response.ContentType = $(if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { "application/octet-stream" })
            $context.Response.Headers.Add("Cache-Control", "no-cache")
            $bytes = [System.IO.File]::ReadAllBytes($fullPath)
            $context.Response.ContentLength64 = $bytes.Length
            $context.Response.OutputStream.Write($bytes, 0, $bytes.Length)
        } else {
            $context.Response.StatusCode = 404
            $msg = [System.Text.Encoding]::UTF8.GetBytes("Not Found")
            $context.Response.OutputStream.Write($msg, 0, $msg.Length)
        }
        $context.Response.OutputStream.Close()
    }
} finally {
    $listener.Stop()
    $httpClient.Dispose()
}

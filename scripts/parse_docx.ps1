param(
    [string]$UploadDir = "C:\Users\Administrator\.gemini\antigravity\brain\bba0764e-0b88-426d-9469-012560e4dfad\.user_uploaded",
    [string]$OutDir = "C:\Users\Administrator\.gemini\antigravity\scratch\jlpt-learning-web\data"
)

Add-Type -AssemblyName System.IO.Compression.FileSystem
if (-not (Test-Path $OutDir)) { New-Item -ItemType Directory -Path $OutDir -Force | Out-Null }

function Clean-Text([string]$s) {
    if ($null -eq $s) { return "" }
    $s = $s -replace "`u{00A0}", " "
    $s = $s -replace "\s+", " "
    return $s.Trim()
}

function Clean-SceneTitle([string]$s) {
    $s = Clean-Text $s
    # Remove Vietnamese suffixes after " / " inside parentheses like （家 / Nhà） or （Nature / Tự nhiên）
    # Keep Japanese and Chinese/English clean
    $s = $s -replace "\s*/\s*[A-Za-zÀ-ỹà-ỹ\u1EA0-\u1EF9\s\?!\.,'-]+(?=）|\))", ""
    # Clean leftover trailing slash before closing paren
    $s = $s -replace "\s*/\s*(?=）|\))", ""
    # Remove duplicate spaces
    $s = $s -replace "\s+", " "
    return $s.Trim()
}

function Get-KanjiCount([string]$s) {
    return ([regex]::Matches($s, "[\u4E00-\u9FFF\u3400-\u4DBF]")).Count
}

function Compute-Difficulty([string]$level, [string]$word, [string]$kana, [string]$meaning, [string]$example, [string]$chapterTitle, [string]$sectionTitle) {
    $kanjiCount = Get-KanjiCount $word
    $hasMultiSense = ($example -match "①" -and $example -match "②") -or ($meaning -match "；|;")
    $isIdiom = ($chapterTitle -match "間違えやすい|慣用句") -or ($sectionTitle -match "慣用句|接続表現|接続詞|副詞")
    $isLong = $word.Length -ge 6
    $isPureKana = ($kanjiCount -eq 0)

    $score = 0
    if ($kanjiCount -ge 3) { $score += 3 }
    elseif ($kanjiCount -eq 2) { $score += 2 }
    elseif ($kanjiCount -eq 1) { $score += 1 }

    if ($hasMultiSense) { $score += 2 }
    if ($isIdiom) { $score += 2 }
    if ($isLong) { $score += 1 }
    if ($word -match "〈する〉|（する）|\(する\)") { $score += 1 }
    if ($example.Length -ge 30) { $score += 1 }
    if ($isPureKana -and $word.Length -le 4 -and -not $hasMultiSense) { $score -= 1 }

    # Level-calibrated thresholds so every level has a healthy spread of 基础(1) / 进阶(2) / 难点(3)
    if ($level -eq "N5") {
        if ($score -le 0) { return 1 }
        elseif ($score -le 2) { return 2 }
        else { return 3 }
    } elseif ($level -eq "N4") {
        if ($score -le 1) { return 1 }
        elseif ($score -le 2) { return 2 }
        else { return 3 }
    } elseif ($level -eq "N3") {
        if ($score -le 1) { return 1 }
        elseif ($score -le 3) { return 2 }
        else { return 3 }
    } else {
        # N2
        if ($score -le 1) { return 1 }
        elseif ($score -le 3) { return 2 }
        else { return 3 }
    }
}

function Resolve-Kana([string]$word, [string]$kana) {
    $k = Clean-Text $kana
    if ($k -eq "" -or $k -eq "-" -or $k -eq "—" -or $k -eq "－") {
        # If word has no kanji, use cleaned word as kana
        if ((Get-KanjiCount $word) -eq 0) {
            $cleanW = $word -replace "〈.*?〉", "" -replace "（.*?）", "" -replace "\(.*?\)", "" -replace "［|］|\[|\]", ""
            return (Clean-Text $cleanW)
        }
        return ""
    }
    return $k
}

function Parse-DocxLevel([string]$level, [string]$filePath) {
    $zip = [System.IO.Compression.ZipFile]::OpenRead($filePath)
    $reader = New-Object System.IO.StreamReader($zip.GetEntry("word/document.xml").Open(), [System.Text.Encoding]::UTF8)
    [xml]$doc = $reader.ReadToEnd()
    $reader.Close(); $zip.Dispose()

    $ns = New-Object System.Xml.XmlNamespaceManager($doc.NameTable)
    $ns.AddNamespace("w", "http://schemas.openxmlformats.org/wordprocessingml/2006/main")
    $body = $doc.SelectSingleNode("//w:body", $ns)

    $chapters = New-Object System.Collections.ArrayList
    $chapterMap = @{}
    $currentChapter = $null
    $currentSection = $null
    $sectionMap = @{}
    $subTag = ""
    $inPrefectures = $false
    $prefSubType = ""

    function Ensure-Chapter([string]$title) {
        $cleanTitle = Clean-SceneTitle $title
        if ($chapterMap.ContainsKey($cleanTitle)) {
            return $chapterMap[$cleanTitle]
        }
        $idx = $chapters.Count + 1
        $ch = [ordered]@{
            id = "$($level.ToLower())-ch$idx"
            title = $cleanTitle
            sections = New-Object System.Collections.ArrayList
        }
        [void]$chapters.Add($ch)
        $chapterMap[$cleanTitle] = $ch
        return $ch
    }

    function Ensure-Section($ch, [string]$title) {
        $cleanTitle = Clean-SceneTitle $title
        $key = "$($ch.id)||$cleanTitle"
        if ($sectionMap.ContainsKey($key)) {
            return $sectionMap[$key]
        }
        $idx = $ch.sections.Count + 1
        $sec = [ordered]@{
            id = "$($ch.id)-sec$idx"
            title = $cleanTitle
            words = New-Object System.Collections.ArrayList
            _seen = @{}
        }
        [void]$ch.sections.Add($sec)
        $sectionMap[$key] = $sec
        return $sec
    }

    function Add-Word($sec, $ch, [string]$num, [string]$word, [string]$kana, [string]$meaning, [string]$example, [string]$translation, [string]$note = "") {
        $word = Clean-Text $word
        if (-not $word) { return }
        $num = Clean-Text $num
        $kana = Resolve-Kana $word $kana
        $meaning = Clean-Text $meaning
        $example = Clean-Text $example
        $translation = Clean-Text $translation
        if ($example -eq "-" -or $example -eq "—") { $example = "" }
        if ($translation -eq "-" -or $translation -eq "—") { $translation = "" }

        # Fill known truncated/blank translations from source docx
        if ($level -eq "N2" -and $word -eq "それでは" -and -not $translation) {
            $translation = "那么，今天的课就到这里。"
        }
        if ($level -eq "N5" -and $word -match "ごちそうさまでした" -and -not $translation) {
            $translation = "多谢款待。"
        }
        if ($level -eq "N5" -and $word -eq "～まで" -and $translation -eq "公司从9点到") {
            $translation = "公司从9点到5点。"
        }

        # Deduplicate exact boundary duplicates (e.g., N3 #744 クリック, N4 #214 思い出す)
        $dedupKey = "$num|$word"
        if ($num -and $num -ne "-" -and $num -ne "★" -and $sec._seen.ContainsKey($dedupKey)) {
            return
        }
        $sec._seen[$dedupKey] = $true

        $diff = Compute-Difficulty $level $word $kana $meaning $example $ch.title $sec.title
        $entry = [ordered]@{
            id = "$($level.ToLower())-w$($script:wordCounter)"
            num = $(if ($num -and $num -ne "-") { $num } else { "★" })
            word = $word
            kana = $kana
            meaning = $meaning
            example = $example
            translation = $translation
            difficulty = $diff
        }
        if ($note) { $entry.note = $note }
        [void]$sec.words.Add($entry)
        $script:wordCounter++
    }

    $script:wordCounter = 1

    foreach ($node in $body.ChildNodes) {
        if ($node.LocalName -eq "p") {
            $t = Clean-Text (($node.SelectNodes(".//w:t", $ns) | ForEach-Object { $_.InnerText }) -join "")
            if (-not $t) { continue }

            # Skip noise lines
            if ($t -eq "表格" -or $t -eq "导出到 Google 表格" -or $t -match "^要不要我帮你" -or $t -eq "把剩下的单词也列出来" -or $t -match "^本章(包含|分为)" -or $t -match "^\(注：") {
                continue
            }

            # Detect Chapter headings
            if ($t -match "^Chapter\s+\d+" -or $t -match "^\d+\." -or $t -match "^第[一二三四五六七八九十]+章") {
                $inPrefectures = $false
                $subTag = ""
                $currentChapter = Ensure-Chapter $t
                $currentSection = $null
                continue
            }

            # Detect Section headings
            if ($t -match "^(\(补充\)\s*)?Section\s+\d+") {
                $inPrefectures = $false
                $subTag = ""
                if ($null -eq $currentChapter) {
                    if ($level -eq "N4") {
                        $currentChapter = Ensure-Chapter "Chapter 1 毎日の暮らし（日常生活）"
                    } else {
                        $currentChapter = Ensure-Chapter "Chapter 1"
                    }
                }
                $currentSection = Ensure-Section $currentChapter $t
                continue
            }

            # Detect supplementary sections
            if ($t -match "^コミュニケーションに使えることば" -or $t -match "^これも覚えよう" -or $t -match "^おぼえよう！") {
                $inPrefectures = $false
                $subTag = ""
                if ($null -eq $currentChapter) { $currentChapter = Ensure-Chapter "补充词汇" }
                $currentSection = Ensure-Section $currentChapter $t
                continue
            }

            # Detect Japanese prefectures & cities block in N4
            if ($t -match "47\s*都道府県") {
                if ($null -eq $currentChapter) { $currentChapter = Ensure-Chapter "Chapter 3" }
                $currentSection = Ensure-Section $currentChapter "日本の47都道府県と大きな都市（日本地名）"
                $inPrefectures = $true
                $prefSubType = "都道府県"
                continue
            }
            if ($inPrefectures) {
                if ($t -match "^都道府県") { $prefSubType = "都道府県（一级行政区）"; continue }
                if ($t -match "^主要都市") { $prefSubType = "主要都市（日本主要城市）"; continue }
                if ($t -match "^([^（\(]+)[（\(]([^）\)]+)[）\)]$") {
                    $place = $matches[1].Trim()
                    $reading = $matches[2].Trim()
                    Add-Word $currentSection $currentChapter "地名" $place $reading $prefSubType "" ""
                    continue
                }
            }

            # Sub-category labels inside supplementary sections (like 接続詞 sub-tables, 動物, 数えることば, 職業)
            if ($currentSection -ne $null) {
                $subTag = Clean-SceneTitle $t
                if ($subTag -match "^(動物|数えることば|職業)") {
                    $currentSection = Ensure-Section $currentChapter "补充：$subTag"
                    $subTag = ""
                }
            }
        }
        elseif ($node.LocalName -eq "tbl") {
            if ($null -eq $currentChapter) {
                $currentChapter = Ensure-Chapter "Chapter 1"
            }
            if ($null -eq $currentSection) {
                $currentSection = Ensure-Section $currentChapter "词汇列表"
            }
            $trs = $node.SelectNodes("./w:tr", $ns)
            if ($trs.Count -eq 0) { continue }

            $headerCells = @($trs[0].SelectNodes("./w:tc", $ns) | ForEach-Object { Clean-Text (($_.SelectNodes(".//w:t", $ns) | ForEach-Object { $_.InnerText }) -join "") })
            $colCount = $headerCells.Count
            $hasHeader = ($headerCells[0] -match "序号|接続詞|単語|单词|表現")
            $startRow = $(if ($hasHeader) { 1 } else { 0 })

            for ($r = $startRow; $r -lt $trs.Count; $r++) {
                $cells = @($trs[$r].SelectNodes("./w:tc", $ns) | ForEach-Object {
                    # Join paragraphs inside cell with space
                    $ps = $_.SelectNodes("./w:p", $ns)
                    $pTexts = @()
                    foreach ($p in $ps) {
                        $pt = Clean-Text (($p.SelectNodes(".//w:t", $ns) | ForEach-Object { $_.InnerText }) -join "")
                        if ($pt) { $pTexts += $pt }
                    }
                    ($pTexts -join " ").Trim()
                })
                if ($cells.Count -lt 3) { continue }

                if ($colCount -ge 6) {
                    # Standard: 序号 | 单词 | 平假名 | 释义 | 例句 | 例句翻译
                    Add-Word $currentSection $currentChapter $cells[0] $cells[1] $cells[2] $cells[3] $cells[4] $cells[5]
                } elseif ($colCount -eq 5) {
                    # Conjunctions: 接続詞 | 読み方 | 意味・用法 | 例文 | 訳文
                    Add-Word $currentSection $currentChapter "接续" $cells[0] $cells[1] $cells[2] $cells[3] $cells[4] $subTag
                } elseif ($colCount -eq 3) {
                    # Supplementary: 単語 | 平仮名 | 意味
                    Add-Word $currentSection $currentChapter "补充" $cells[0] $cells[1] $cells[2] "" ""
                }
            }
        }
    }

    # Strip helper _seen hashtable and build stats
    $totalWords = 0
    $diffCounts = @{ "1"=0; "2"=0; "3"=0 }
    $cleanChapters = New-Object System.Collections.ArrayList
    foreach ($ch in $chapters) {
        $cleanSections = New-Object System.Collections.ArrayList
        $chWordCount = 0
        foreach ($sec in $ch.sections) {
            if ($sec.words.Count -eq 0) { continue }
            $chWordCount += $sec.words.Count
            $totalWords += $sec.words.Count
            foreach ($w in $sec.words) {
                $diffCounts["$($w.difficulty)"]++
            }
            [void]$cleanSections.Add([ordered]@{
                id = $sec.id
                title = $sec.title
                count = $sec.words.Count
                words = $sec.words
            })
        }
        if ($cleanSections.Count -gt 0) {
            [void]$cleanChapters.Add([ordered]@{
                id = $ch.id
                title = $ch.title
                count = $chWordCount
                sections = $cleanSections
            })
        }
    }

    return [ordered]@{
        level = $level
        totalWords = $totalWords
        chapterCount = $cleanChapters.Count
        sectionCount = ($cleanChapters | ForEach-Object { $_.sections.Count } | Measure-Object -Sum).Sum
        difficultyCounts = $diffCounts
        chapters = $cleanChapters
    }
}

$meta = @{
    "N5" = @{ file = "media_1795836877673_901138e9.docx"; label = "N5 入门级"; subtitle = "基础高频核心场景词 · 零基础起步"; color = "#2F855A" }
    "N4" = @{ file = "media_1795836877672_767c479f.docx"; label = "N4 基础级"; subtitle = "日常会话与校园职场实用词汇"; color = "#2B6CB0" }
    "N3" = @{ file = "media_1795836877673_47385ce6.docx"; label = "N3 进阶级"; subtitle = "生活全场景与新闻社会高频词"; color = "#B7791F" }
    "N2" = @{ file = "media_1795836877672_c236ac5d.docx"; label = "N2 高级"; subtitle = "深度场景、商务时政与惯用表达"; color = "#9B2C2C" }
}

foreach ($lvl in @("N5", "N4", "N3", "N2")) {
    $m = $meta[$lvl]
    $path = Join-Path $UploadDir $m.file
    $data = Parse-DocxLevel $lvl $path
    $data.label = $m.label
    $data.subtitle = $m.subtitle
    $data.color = $m.color

    $json = $data | ConvertTo-Json -Depth 10 -Compress
    $jsContent = "window.JLPT_DATA = window.JLPT_DATA || {};`nwindow.JLPT_DATA['$lvl'] = $json;`n"
    $outFile = Join-Path $OutDir "$($lvl.ToLower()).js"
    [System.IO.File]::WriteAllText($outFile, $jsContent, (New-Object System.Text.UTF8Encoding($false)))
    Write-Output "$lvl => $($data.totalWords) words, $($data.chapterCount) chapters, $($data.sectionCount) sections | diff: 1=$($data.difficultyCounts['1']), 2=$($data.difficultyCounts['2']), 3=$($data.difficultyCounts['3']) -> $outFile"
}

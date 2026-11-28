param(
    [string]$DataDir = "C:\Users\Administrator\.gemini\antigravity\scratch\jlpt-learning-web\data"
)
# Classifies every source section (N5-N2) into 16 国語辞典-style scenes.
# Output: data/scene-map.js  => window.DICT_SCENE_MAP = { sectionId: sceneId }

$rules = @(
    @{ s = 's09'; p = '職業' },
    @{ s = 's13'; p = '動物' },
    @{ s = 's03'; p = '数えること' },
    @{ s = 's07'; p = '都道府県|地名' },
    @{ s = 's16'; p = '慣用句|副詞|接続|^ようす|イメージ|デザイン|おぼえよう|覚えよう|どう変わる|たいせつな|しょうらい' },
    @{ s = 's01'; p = 'あいさつ' },
    @{ s = 's15'; p = '性格|気持ち|気分|どんな感じ|どんな人' },
    @{ s = 's03'; p = '時間|時の表現|時を表す|よう日|^かず|何こ|どのくらい' },
    @{ s = 's01'; p = '家族|かぞく|友|知人|付き合い|恋人|関係悪化|コミュニケーション|約束|^～です|おはよう|なんにん|きました' },
    @{ s = 'TROUBLE'; p = 'トラブル' },
    @{ s = 's14'; p = 'ニュース|マスコミ|事件|事故|政治|社会|環境|データ|気をつけよう|産業' },
    @{ s = 's09'; p = '上下関係|就職|会社|仕事|しごと|はたらく|退職|転職|パソコン|何ですか' },
    @{ s = 's08'; p = '学校|大学|勉強|べんきょう|試験|ことば|がんばれ' },
    @{ s = 's02'; p = '朝|あさ|日課|家事|こんなことも' },
    @{ s = 's05'; p = '料理|食|りょうり|レストラン|どうですか' },
    @{ s = 's06'; p = '買い物|お金|銀行|ATM|おくる|プレゼント|みせ' },
    @{ s = 's04'; p = '住まい|家|いえ|部屋|引っ越し|ひっこし|アパート|電気' },
    @{ s = 's10'; p = 'スポーツ' },
    @{ s = 's12'; p = '体|けんこう|健康|病|びょうき|症状|サイン|大丈夫|美容|元気' },
    @{ s = 's13'; p = '天気|てんき|気候|台風|地震|自然|暑い日|きせつ|日本の\s*1\s*年' },
    @{ s = 's11'; p = '旅行|休日|出.*かける|世界' },
    @{ s = 's10'; p = 'しゅみ|趣味|おんがく|スポーツ|競技|エンターテインメント|^本|あそぶ|ファッション|おしゃれ|シャツ|スカート' },
    @{ s = 's07'; p = '町|まち|歩く|電車|バス|運転|交通|乗り物|のりもの|みち|どこ|場所|役所|ふるさと' }
)

$map = [ordered]@{}
$sceneTotals = @{}
$report = @()

foreach ($lvl in @("n5", "n4", "n3", "n2")) {
    $raw = [System.IO.File]::ReadAllText((Join-Path $DataDir "$lvl.js"), [System.Text.Encoding]::UTF8)
    $json = $raw -replace "^window\.JLPT_DATA = window\.JLPT_DATA \|\| \{\};\r?\nwindow\.JLPT_DATA\['[A-Z0-9]+'\] = ", "" -replace ";\s*$", ""
    $obj = $json | ConvertFrom-Json
    foreach ($ch in $obj.chapters) {
        foreach ($sec in $ch.sections) {
            $t = $sec.title -replace '^\(补充\)\s*', '' -replace '^Section\s*\d+\s*', ''
            $scene = $null
            foreach ($r in $rules) {
                if ($t -match $r.p) {
                    $scene = $r.s
                    if ($scene -eq 'TROUBLE') { $scene = $(if ($ch.title -match '人と人') { 's01' } else { 's14' }) }
                    break
                }
            }
            if (-not $scene) { $scene = 's16'; $t = "!! UNMATCHED !! $t" }
            $map[$sec.id] = $scene
            $sceneTotals[$scene] = [int]$sceneTotals[$scene] + [int]$sec.count
            $report += "{0} -> {1} | {2} | {3}" -f $scene, $obj.level, $t, $sec.count
        }
    }
}

$pairs = ($map.GetEnumerator() | ForEach-Object { '"' + $_.Key + '":"' + $_.Value + '"' }) -join ","
$out = "window.DICT_SCENE_MAP = {" + $pairs + "};`n"
[System.IO.File]::WriteAllText((Join-Path $DataDir "scene-map.js"), $out, (New-Object System.Text.UTF8Encoding($false)))

$report | Sort-Object | ForEach-Object { Write-Output $_ }
Write-Output "------ totals (before dedupe) ------"
$sceneTotals.GetEnumerator() | Sort-Object Name | ForEach-Object { Write-Output ("{0}: {1}" -f $_.Name, $_.Value) }

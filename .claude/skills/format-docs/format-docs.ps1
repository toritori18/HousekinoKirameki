# Markdown の文章の改行を、句読点の位置で整える。
#   format-docs.ps1 [-Path <ファイル|フォルダ>[]] [-Fix]
# -Path を省略すると docs/ 配下の .md（再帰）と README.md が対象。相対パスはリポジトリルート基準。
# -Fix を付けない限りファイルは書き換えない。
#
# 方針: Markdown を完全には解析しない。判断できない行は触らない（安全側）。
# 改行位置は「。」「、」の後（太字が「。」で終わる場合は閉じ記号の後）に限る。
# Markdown の構文判定と表示幅の数え方は、仕様書と照合していない独自の簡易実装（出典なし）。
param(
    [string[]]$Path,
    [switch]$Fix
)

# Claude Code は出力を UTF-8 として読むため、stdout を UTF-8 に固定する（文字化け防止）
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

# このファイルは .claude/skills/format-docs/ に置かれているため、3階層上がリポジトリルートになる
$RepoRoot = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))

# 全角を1と数えた幅の上限と、「、」で切ってできる断片の下限
$MaxWidth = 40.0
$MinFragment = 8.0

<#
.SYNOPSIS
    文字列の表示幅を、全角1・半角0.5 で数える。Skip が true の位置（リンク URL）は数えない。
#>
function Get-TextWidth {
    param([string]$Text, [int]$Start, [int]$End, [bool[]]$Skip)

    $width = 0.0
    for ($i = $Start; $i -lt $End; $i++) {
        if ($null -ne $Skip -and $Skip[$i]) { continue }
        $code = [int]$Text[$i]
        if ($code -ge 0xDC00 -and $code -le 0xDFFF) { continue }
        if ($code -le 0x7E -or ($code -ge 0xFF61 -and $code -le 0xFF9F)) { $width += 0.5 } else { $width += 1.0 }
    }
    return $width
}

<#
.SYNOPSIS
    1行分の本文を走査し、改行してはいけない位置・リンク URL の位置・太字の「。」終わりを調べる。
.DESCRIPTION
    Balanced が false の場合は、行内で閉じていない構文があるため、その行を触ってはならない。
    Protected[p] は「p-1 文字目と p 文字目の間で切れない」ことを表す。
#>
function Get-LineStructure {
    param([string]$Text)

    $n = $Text.Length
    $protected = New-Object 'bool[]' ($n + 1)
    $url = New-Object 'bool[]' ($n + 1)
    $boldEnds = New-Object 'System.Collections.Generic.List[int]'
    $spans = New-Object 'System.Collections.Generic.List[int[]]'
    $stack = New-Object 'System.Collections.Generic.Stack[int]'
    $open = @{}
    $balanced = $true
    $openers = '[(（「『【'
    $closers = '])）」』】'

    $i = 0
    while ($i -lt $n -and $balanced) {
        $c = $Text[$i]
        if ($c -eq '\') { $i += 2; continue }

        if ($c -eq '`') {
            $len = 1
            while ($i + $len -lt $n -and $Text[$i + $len] -eq '`') { $len++ }
            # 同じ個数のバッククォートだけが閉じになる
            $j = $i + $len
            $end = -1
            while ($j -lt $n) {
                if ($Text[$j] -ne '`') { $j++; continue }
                $m = 1
                while ($j + $m -lt $n -and $Text[$j + $m] -eq '`') { $m++ }
                if ($m -eq $len) { $end = $j + $m; break }
                $j += $m
            }
            if ($end -lt 0) { $balanced = $false; break }
            $spans.Add([int[]]@($i, $end))
            $i = $end
            continue
        }

        if ($c -eq '<') {
            $tag = [regex]::Match($Text.Substring($i), '^(<!--.*?-->|<[^\s<>][^<>]*>)')
            if ($tag.Success) {
                $spans.Add([int[]]@($i, ($i + $tag.Length)))
                $i += $tag.Length
                continue
            }
            if ($Text.Substring($i) -match '^<[A-Za-z/!]') { $balanced = $false; break }
            $i++
            continue
        }

        if ($openers.IndexOf($c) -ge 0) {
            $stack.Push($i)
            $i++
            continue
        }

        $close = $closers.IndexOf($c)
        if ($close -ge 0) {
            if ($stack.Count -eq 0 -or $Text[$stack.Peek()] -ne $openers[$close]) { $balanced = $false; break }
            $spans.Add([int[]]@($stack.Pop(), ($i + 1)))
            if ($c -eq ']' -and $i + 1 -lt $n -and $Text[$i + 1] -eq '(') {
                # URL の中の * や _ を強調記号と数えないよう、URL はまとめて飛ばす
                $depth = 0
                $end = -1
                for ($j = $i + 1; $j -lt $n; $j++) {
                    if ($Text[$j] -eq '(') { $depth++ }
                    elseif ($Text[$j] -eq ')') {
                        $depth--
                        if ($depth -eq 0) { $end = $j + 1; break }
                    }
                }
                if ($end -lt 0) { $balanced = $false; break }
                for ($j = $i; $j -lt $end; $j++) { $url[$j] = $true }
                $spans.Add([int[]]@($i, $end))
                $i = $end
                continue
            }
            $i++
            continue
        }

        if ($c -eq '*' -or $c -eq '_' -or $c -eq '~') {
            $len = 1
            while ($i + $len -lt $n -and $Text[$i + $len] -eq $c) { $len++ }
            $prev = ' '
            if ($i -gt 0) { $prev = [string]$Text[$i - 1] }
            $next = ' '
            if ($i + $len -lt $n) { $next = [string]$Text[$i + $len] }
            # snake_case のような語中の _ は強調記号ではない
            $intraword = ($c -eq '_' -and $prev -match '^[A-Za-z0-9]$' -and $next -match '^[A-Za-z0-9]$')
            if (-not $intraword) {
                $key = [string]$c
                if ($len -ge 2) { $key = "$c$c" }
                if ($open.ContainsKey($key) -and ($len -ge 2 -or $prev -notmatch '^\s$')) {
                    $spans.Add([int[]]@($open[$key], ($i + $len)))
                    if ($len -ge 2 -and $prev -eq '。') { $boldEnds.Add($i + $len) }
                    $open.Remove($key)
                }
                elseif ($len -ge 2 -or $next -notmatch '^\s$') {
                    $open[$key] = $i
                }
            }
            $i += $len
            continue
        }
        $i++
    }

    if ($stack.Count -gt 0) { $balanced = $false }
    # 単独の * _ ~ は対にならなくても文字として普通に現れるため、2文字以上の記号だけを未完了とみなす
    foreach ($key in $open.Keys) {
        if ($key.Length -ge 2) { $balanced = $false }
    }
    foreach ($span in $spans) {
        for ($p = $span[0] + 1; $p -lt $span[1]; $p++) { $protected[$p] = $true }
    }

    return @{ Balanced = $balanced; Protected = $protected; Url = $url; BoldEnds = $boldEnds }
}

<#
.SYNOPSIS
    指定した位置で改行しても Markdown の構文にならないかを調べる。
#>
function Test-BreakPosition {
    param([string]$Text, [int]$Position, [bool[]]$Protected)

    if ($Protected[$Position]) { return $false }
    $rest = $Text.Substring($Position).Trim([char[]]" `t")
    if ($rest.Length -eq 0) { return $false }
    # 行頭禁則の文字と、行末の強制改行（\）だけが残る位置は避ける
    if ('。、！？!?）)」』】]'.IndexOf($rest[0]) -ge 0 -or $rest -eq '\') { return $false }
    # 絵文字などの記号だけが次の行に残る位置は避ける
    if ($rest -notmatch '[\p{L}\p{N}]') { return $false }
    if ($rest -match '^([#>|<]|[-+*](\s|$)|\d{1,9}[.)](\s|$)|```|~~~|\[[^\]]*\]:)') { return $false }
    # 見出しの下線・区切り線・表の区切り行
    if ($rest -match '^([=\-|:\s]+|([*_]\s*){3,})$' -or $rest -match '^:?-+:?\s*\|') { return $false }
    return $true
}

<#
.SYNOPSIS
    1行の本文を改行位置で分割する。
.DESCRIPTION
    FirstWidth / NextWidth は、1行目と2行目以降の先頭に付く接頭辞（字下げ・引用記号）の幅。
#>
function Split-Body {
    param([string]$Text, [double]$FirstWidth, [double]$NextWidth)

    $info = Get-LineStructure -Text $Text
    $pieces = New-Object 'System.Collections.Generic.List[string]'
    $long = 0
    if (-not $info.Balanced) {
        $pieces.Add($Text)
        if (($FirstWidth + (Get-TextWidth $Text 0 $Text.Length $info.Url)) -gt $MaxWidth) { $long = 1 }
        return @{ Pieces = $pieces; Long = $long; Balanced = $false }
    }

    $periods = New-Object 'System.Collections.Generic.SortedSet[int]'
    $commas = New-Object 'System.Collections.Generic.List[int]'
    for ($i = 0; $i -lt $Text.Length - 1; $i++) {
        if ($Text[$i] -eq '。' -and (Test-BreakPosition $Text ($i + 1) $info.Protected)) { [void]$periods.Add($i + 1) }
        if ($Text[$i] -eq '、' -and (Test-BreakPosition $Text ($i + 1) $info.Protected)) { $commas.Add($i + 1) }
    }
    foreach ($p in $info.BoldEnds) {
        if ($p -lt $Text.Length -and (Test-BreakPosition $Text $p $info.Protected)) { [void]$periods.Add($p) }
    }

    $boundaries = New-Object 'System.Collections.Generic.List[int]'
    foreach ($p in $periods) { $boundaries.Add($p) }
    $boundaries.Add($Text.Length)

    $start = 0
    $prefixWidth = $FirstWidth
    foreach ($end in $boundaries) {
        while (($prefixWidth + (Get-TextWidth $Text $start $end $info.Url)) -gt $MaxWidth) {
            $best = -1
            foreach ($p in $commas) {
                if ($p -le $start -or $p -ge $end) { continue }
                if ((Get-TextWidth $Text $start $p $info.Url) -lt $MinFragment) { continue }
                if ((Get-TextWidth $Text $p $end $info.Url) -lt $MinFragment) { continue }
                if (($prefixWidth + (Get-TextWidth $Text $start $p $info.Url)) -le $MaxWidth) {
                    $best = $p
                    continue
                }
                if ($best -lt 0) { $best = $p }
                break
            }
            if ($best -lt 0) { break }
            $pieces.Add($Text.Substring($start, $best - $start))
            if (($prefixWidth + (Get-TextWidth $Text $start $best $info.Url)) -gt $MaxWidth) { $long++ }
            $start = $best
            $prefixWidth = $NextWidth
        }
        if (($prefixWidth + (Get-TextWidth $Text $start $end $info.Url)) -gt $MaxWidth) { $long++ }
        $pieces.Add($Text.Substring($start, $end - $start))
        $start = $end
        $prefixWidth = $NextWidth
    }
    return @{ Pieces = $pieces; Long = $long; Balanced = $true }
}

<#
.SYNOPSIS
    行頭の引用記号を取り出す。
#>
function Get-QuotePrefix {
    param([string]$Line)

    $match = [regex]::Match($Line, '^[ ]*>[ ]?([ ]{0,3}>[ ]?)*')
    $depth = 0
    if ($match.Success) { $depth = $match.Value.Split('>').Length - 1 }
    return @{ Prefix = $match.Value; Depth = $depth }
}

<#
.SYNOPSIS
    Markdown の行の配列を解析し、行ごとの分割結果を返す。
.OUTPUTS
    Results[i] は分割する行なら @{ Pieces; Prefix }、それ以外は $null。
#>
function Get-FormatPlan {
    param([string[]]$Lines)

    $count = $Lines.Length
    $results = New-Object 'object[]' $count
    $longLines = 0
    $longRows = 0
    $skip = New-Object 'bool[]' $count

    # フロントマター
    $first = 0
    if ($count -gt 0 -and $Lines[0] -match '^---\s*$') {
        for ($i = 1; $i -lt $count; $i++) {
            if ($Lines[$i] -match '^(---|\.\.\.)\s*$') { $first = $i + 1; break }
        }
    }

    # 下線形式の見出しと表は後ろの行を見ないと判定できないため、先に印を付ける
    $isRow = New-Object 'bool[]' $count
    for ($i = $first + 1; $i -lt $count; $i++) {
        $body = $Lines[$i].Substring((Get-QuotePrefix $Lines[$i]).Prefix.Length)
        if ($body -match '^\s*(=+|-+)\s*$') {
            for ($j = $i - 1; $j -ge $first; $j--) {
                if ($Lines[$j] -match '^[\s>]*$') { break }
                $skip[$j] = $true
            }
        }
        if ($body.Contains('|') -and $body.Contains('-') -and $body -match '^[\s|:\-]+$') {
            if ($Lines[$i - 1].Contains('|')) { $isRow[$i - 1] = $true }
            for ($j = $i; $j -lt $count; $j++) {
                if ($Lines[$j] -match '^[\s>]*$') { break }
                $isRow[$j] = $true
            }
        }
    }

    $listColumns = New-Object 'System.Collections.Generic.Stack[int]'
    $fence = $null
    $inComment = $false
    $htmlEnd = $null
    $broken = $false
    $inCode = $false
    $blankBefore = $true
    $quoteDepth = 0

    for ($i = $first; $i -lt $count; $i++) {
        $line = $Lines[$i]
        $quote = Get-QuotePrefix $line

        if ($null -ne $fence) {
            if ($quote.Depth -ge $fence.Depth) {
                $inner = $line
                for ($d = 0; $d -lt $fence.Depth; $d++) { $inner = $inner -replace '^[ ]*>[ ]?', '' }
                $indent = $inner.Length - $inner.TrimStart().Length
                # リスト項目の外へ出る行が来たら、閉じ忘れのフェンスもそこで終わる
                if ($inner.Trim().Length -eq 0 -or $indent -ge $fence.Column) {
                    if ($indent -le $fence.Column + 3 -and $inner.Trim() -match $fence.Close) { $fence = $null }
                    continue
                }
            }
            $fence = $null
        }
        if ($inComment) {
            if ($line.Contains('-->')) { $inComment = $false }
            continue
        }

        if ($quote.Depth -ne $quoteDepth) {
            # 引用の出入りで段落とリストの状況は引き継がない。ただし引用記号の無い遅延継続行は段落の続き
            if ($quote.Depth -gt 0) {
                $listColumns.Clear()
                $htmlEnd = $null
                $broken = $false
                $blankBefore = $true
            }
            $quoteDepth = $quote.Depth
        }

        $body = $line.Substring($quote.Prefix.Length)
        if ($body.Trim().Length -eq 0) {
            $blankBefore = $true
            $broken = $false
            if ($htmlEnd -eq '') { $htmlEnd = $null }
            continue
        }
        if ($null -ne $htmlEnd) {
            if ($htmlEnd -ne '' -and $body -match $htmlEnd) { $htmlEnd = $null }
            continue
        }

        $indent = $body.Length - $body.TrimStart(' ').Length
        $rest = $body.Substring($indent)
        $hasTab = $rest.StartsWith("`t")
        $marker = [regex]::Match($rest, '^([-+*]|\d{1,9}[.)])([ \t]+|$)')

        if ($blankBefore -or $marker.Success) {
            while ($listColumns.Count -gt 0 -and $listColumns.Peek() -gt $indent) { [void]$listColumns.Pop() }
        }
        $base = 0
        if ($listColumns.Count -gt 0) { $base = $listColumns.Peek() }
        $afterBlank = $blankBefore
        $blankBefore = $false

        # 字下げコード。空行の後の4字下げ以上は、項目の本文位置にそろっていなければ
        # リストの継続行とコードの区別がつきにくいため触らない
        if ($afterBlank -or $indent -lt 4) { $inCode = $false }
        if ($hasTab -or $indent -ge $base + 4) { $inCode = $true }
        elseif ($afterBlank -and $indent -ge 4 -and $indent -ne $base -and -not $marker.Success -and $rest -notmatch '^(```|~~~)') { $inCode = $true }
        # コードとみなした行に続く行も、同じかたまりのコードかもしれないので触らない
        if ($inCode) { continue }

        if ($rest -match '^(\*\s*){3,}$|^(-\s*){3,}$|^(_\s*){3,}$|^=+\s*$') { $broken = $false; continue }

        # 箇条書きのマーカー（入れ子が1行に並ぶ場合も含む）を接頭辞に取り込む
        $column = $indent
        $head = $body.Substring(0, $indent)
        $code = $false
        while ($marker.Success) {
            $broken = $false
            $spaces = $marker.Groups[2].Value
            if ($spaces.Contains("`t") -or $spaces.Length -gt 4) { $code = $true }
            $column += $marker.Length
            $listColumns.Push($column)
            $head += $marker.Value
            $rest = $rest.Substring($marker.Length)
            $marker = [regex]::Match($rest, '^([-+*]|\d{1,9}[.)])([ \t]+|$)')
        }
        $isItem = $head.Length -gt $indent
        if ($isItem) {
            $checkbox = [regex]::Match($rest, '^\[[ xX]\][ ]+')
            $head += $checkbox.Value
            $rest = $rest.Substring($checkbox.Length)
        }
        if ($code -or $rest.Length -eq 0) { continue }

        $nextPrefix = $quote.Prefix
        if ($quote.Depth -gt 0) { $nextPrefix = $quote.Prefix.TrimEnd() + ' ' }
        $nextPrefix += ' ' * $column
        # 「- > 引用」のように項目の中で引用が始まる場合
        $itemQuote = [regex]::Match($rest, '^(>[ ]?)+')
        if ($itemQuote.Success) {
            $head += $itemQuote.Value
            $nextPrefix += $itemQuote.Value.TrimEnd() + ' '
            $rest = $rest.Substring($itemQuote.Length)
        }

        $fenceMatch = [regex]::Match($rest, '^(`{3,}(?=[^`]*$)|~{3,})')
        if ($fenceMatch.Success) {
            $char = $fenceMatch.Value.Substring(0, 1)
            # 字下げの浅いフェンスはリストを終わらせる。残すと中身の行でフェンスが閉じたと誤る
            while (-not $isItem -and $listColumns.Count -gt 0 -and $listColumns.Peek() -gt $indent) { [void]$listColumns.Pop() }
            $fenceColumn = 0
            if ($isItem) { $fenceColumn = $column }
            elseif ($listColumns.Count -gt 0) { $fenceColumn = $listColumns.Peek() }
            $fence = @{ Depth = $quote.Depth; Column = $fenceColumn; Close = "^$char{$($fenceMatch.Length),}$" }
            $broken = $false
            continue
        }

        # コメントと HTML ブロック。インラインコード内の <!-- は数えない
        $plain = $rest -replace '(`+)(?:(?!\1).)+\1', ''
        $plain = $plain -replace '<!--.*?-->', ''
        if ($plain.Contains('<!--')) { $inComment = $true; continue }
        if ($rest.StartsWith('<!--')) { continue }
        if ($rest -match '^<(pre|script|style|textarea)(\s|>|$)') {
            $closeTag = "</$($Matches[1])>"
            if ($rest -notmatch $closeTag) { $htmlEnd = $closeTag }
            continue
        }
        if ($rest -match '^<[A-Za-z/!?]' -and $rest -notmatch '^<[A-Za-z][A-Za-z0-9+.\-]+:[^\s<>]*>') {
            $htmlEnd = ''
            continue
        }

        if ($isRow[$i] -or $rest.StartsWith('|')) {
            $url = (Get-LineStructure -Text $line).Url
            if ((Get-TextWidth $line 0 $line.Length $url) -gt $MaxWidth) { $longRows++ }
            continue
        }
        if ($skip[$i] -or $rest -match '^(#{1,6}(\s|$)|\[[^\]]+\]:)') { $broken = $false; continue }

        $text = $rest.TrimEnd([char[]]" `t")
        $trailing = $rest.Substring($text.Length)
        $prefix = $quote.Prefix + $head

        # 同じ段落の前の行で構文が閉じていない場合、この行はコードスパン等の内側かもしれない
        if ($broken) {
            if ((Get-TextWidth ($prefix + $text) 0 ($prefix.Length + $text.Length) $null) -gt $MaxWidth) { $longLines++ }
            continue
        }

        $split = Split-Body -Text $text -FirstWidth (Get-TextWidth $prefix 0 $prefix.Length $null) -NextWidth (Get-TextWidth $nextPrefix 0 $nextPrefix.Length $null)
        $longLines += $split.Long
        if (-not $split.Balanced) { $broken = $true; continue }
        if ($split.Pieces.Count -lt 2) { continue }

        $output = New-Object 'System.Collections.Generic.List[string]'
        $last = $split.Pieces.Count - 1
        for ($k = 0; $k -le $last; $k++) {
            $piece = $split.Pieces[$k]
            if ($k -gt 0) { $piece = $piece.TrimStart([char[]]" `t") }
            if ($k -lt $last) { $piece = $piece.TrimEnd([char[]]" `t") } else { $piece += $trailing }
            if ($k -eq 0) { $output.Add($prefix + $piece) } else { $output.Add($nextPrefix + $piece) }
        }
        $results[$i] = @{ Pieces = $output; Prefix = $nextPrefix }
    }

    return @{ Results = $results; LongLines = $longLines; LongRows = $longRows }
}

<#
.SYNOPSIS
    1ファイルを解析し、Fix 指定時は書き換える。
#>
function Invoke-FormatFile {
    param([string]$FullName, [string]$Display)

    $bytes = [System.IO.File]::ReadAllBytes($FullName)
    $offset = 0
    if ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF) { $offset = 3 }
    # UTF-8 でないファイルを置換文字で壊さないよう、不正なバイトは例外にする
    $encoding = New-Object System.Text.UTF8Encoding($false, $true)
    $content = $encoding.GetString($bytes, $offset, $bytes.Length - $offset)

    # 偶数番目が行、奇数番目が改行コード。行ごとの改行コードをそのまま保つ
    $parts = [regex]::Split($content, '(\r\n|\n)')
    $lines = New-Object 'string[]' ([int](($parts.Length + 1) / 2))
    for ($i = 0; $i -lt $lines.Length; $i++) { $lines[$i] = $parts[2 * $i] }
    $newline = "`n"
    if ($parts.Length -gt 1) { $newline = $parts[1] }

    $plan = Get-FormatPlan -Lines $lines
    $numbers = New-Object 'System.Collections.Generic.List[string]'
    $added = @{}
    $builder = New-Object System.Text.StringBuilder
    $outputIndex = 0
    $breaks = 0

    for ($i = 0; $i -lt $lines.Length; $i++) {
        $eol = ''
        if (2 * $i + 1 -lt $parts.Length) { $eol = $parts[2 * $i + 1] }
        $result = $plan.Results[$i]
        if ($null -eq $result) {
            [void]$builder.Append($lines[$i]).Append($eol)
            $outputIndex++
            continue
        }
        $numbers.Add("${Display}:$($i + 1)")
        $inner = $newline
        if ($eol -ne '') { $inner = $eol }
        for ($k = 0; $k -lt $result.Pieces.Count; $k++) {
            if ($k -gt 0) {
                [void]$builder.Append($inner)
                $added[$outputIndex] = $result.Prefix
                $breaks++
            }
            [void]$builder.Append($result.Pieces[$k])
            $outputIndex++
        }
        [void]$builder.Append($eol)
    }

    $written = $false
    if ($Fix -and $breaks -gt 0) {
        $formatted = $builder.ToString()

        # 安全確認: 足した接頭辞と空白・改行を除けば、整形前後は完全に一致するはず
        $check = [regex]::Split($formatted, '\r?\n')
        $safe = $true
        foreach ($index in $added.Keys) {
            $prefix = $added[$index]
            if ($prefix -notmatch '^[ >]*$' -or -not $check[$index].StartsWith($prefix, [System.StringComparison]::Ordinal)) {
                $safe = $false
                break
            }
            $check[$index] = $check[$index].Substring($prefix.Length)
        }
        $before = $content -replace '[ \t\r\n]', ''
        $after = ($check -join '') -replace '[ \t\r\n]', ''
        if (-not $safe -or -not [string]::Equals($before, $after, [System.StringComparison]::Ordinal)) {
            throw '整形の前後で本文が一致しないため、書き込みを中止しました。このファイルは手で改行を直し、該当の行をスクリプトの不具合として報告してください。'
        }

        $data = $encoding.GetBytes($formatted)
        $stream = New-Object System.IO.MemoryStream
        $stream.Write($bytes, 0, $offset)
        $stream.Write($data, 0, $data.Length)
        [System.IO.File]::WriteAllBytes($FullName, $stream.ToArray())
        $written = $true
    }

    return @{ Numbers = $numbers; Breaks = $breaks; Written = $written; LongLines = $plan.LongLines; LongRows = $plan.LongRows }
}

# 対象ファイルを集める
if ($null -eq $Path -or $Path.Count -eq 0) {
    $Path = @('docs', 'README.md')
}

$targets = New-Object 'System.Collections.Generic.List[string]'
foreach ($item in $Path) {
    # powershell -File 経由では配列がカンマ区切りの1文字列で届く。実在する名前は分割しない
    $names = @($item)
    $asIs = $item
    if (-not [System.IO.Path]::IsPathRooted($asIs)) { $asIs = Join-Path $RepoRoot $item }
    if (-not (Test-Path -LiteralPath $asIs)) {
        $names = @($item.Split(',') | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne '' })
    }
    foreach ($name in $names) {
        $full = $name
        if (-not [System.IO.Path]::IsPathRooted($full)) { $full = Join-Path $RepoRoot $name }
        if (-not (Test-Path -LiteralPath $full)) {
            Write-Host "ERROR: 対象が見つかりません（$name）。パスを確認してください（相対パスはリポジトリルート基準です）。" -ForegroundColor Red
            exit 1
        }
        $entry = Get-Item -LiteralPath $full -Force
        if ($entry.PSIsContainer) {
            Get-ChildItem -LiteralPath $entry.FullName -Recurse -File |
                Where-Object { $_.Extension -eq '.md' } |
                ForEach-Object { if (-not $targets.Contains($_.FullName)) { $targets.Add($_.FullName) } }
        }
        elseif (-not $targets.Contains($entry.FullName)) {
            $targets.Add($entry.FullName)
        }
    }
}

$failed = $false
$totalBreaks = 0
$totalFiles = 0
$notes = New-Object 'System.Collections.Generic.List[string]'
$rootPrefix = $RepoRoot.TrimEnd('\') + '\'

foreach ($target in $targets) {
    $display = $target
    if ($target.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
        $display = $target.Substring($rootPrefix.Length)
    }
    $display = $display.Replace('\', '/')

    try {
        $report = Invoke-FormatFile -FullName $target -Display $display
    }
    catch {
        Write-Host "ERROR: $display を処理できませんでした。$($_.Exception.Message)（UTF-8 で保存されているか、書き込み可能かを確認してください）" -ForegroundColor Red
        $failed = $true
        continue
    }

    if ($report.Breaks -gt 0) {
        $totalFiles++
        $totalBreaks += $report.Breaks
        if ($report.Written) {
            Write-Host "変更: $display（$($report.Breaks) 箇所）"
        }
        else {
            foreach ($number in $report.Numbers) { Write-Host $number }
        }
    }
    if ($report.LongLines -gt 0 -or $report.LongRows -gt 0) {
        $notes.Add("  $display : 全角40文字超の行 $($report.LongLines) 件 / 長い表の行 $($report.LongRows) 件")
    }
}

if ($Fix) {
    Write-Host "結果: $totalFiles ファイル、$totalBreaks 箇所に改行を入れました。"
}
else {
    Write-Host "結果: $totalFiles ファイル、$totalBreaks 箇所に改行を入れられます（書き換えるには -Fix を指定してください）。"
}
if ($notes.Count -gt 0) {
    Write-Host "参考（改行できる場所が無く残る行と、長い表の行。-Fix 後の状態）:"
    foreach ($note in $notes) { Write-Host $note }
}

if ($failed) { exit 1 }
exit 0

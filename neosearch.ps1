# NeoSearch API Client
# Uses cf_clearance cookie + XSRF token from your browser session
# To refresh: open https://neosearch.org/ in Firefox, export cf_clearance cookie
#             and XSRF token from <meta name="xsrf-token"> in page source

param(
    [Parameter(Mandatory=$true, Position=0)]
    [string]$Query,

    [string]$CfClearance = "yN4zVdqGHDcmDUyt8828gJvhYNs2lCAocvg9sw5eN4s-1787558107-1.2.1.1-A.I3pXX_LRJIrFa3ywhSxYMEqyr3yQ60VkmoHr70U_g8tleG8U_78o3aJuP40Pn8D8pCVGeR9cpafkCIAOIIPF_2q15ZprTbimuLGrGKSHWB17h_sMtJOxD1U3X7CFtoYUfUbz2ZuxqPJ2k3F8jHOw_7xxMUUHT3_OUVpea4dvXb6zVUAgX5T2OM12cIhSGYDgQGHibjHDAeFTKk0EU5YNyojVymGS8k54jc.EBIzguSQKIG5cPssJgfctEX9R.PycPdle1UBs7O8f8cxT.qKQH9e83VNeafOTsAs63mcaXfVOBQ9SjfW5xthp2MBIz5.TAMHZ3a3gQvt_OcWHf0Dn5SHIMhxegdEpHGa1Ik8lo",

    [string]$XsrfToken = "C538EE5CA5BE77BCB86CE528B5A40F8666C0F0FD6A314D9D59422DC89778BED2",

    [string]$UserAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:154.0) Gecko/20100101 Firefox/154.0",

    [string]$Proxy
)

$ErrorActionPreference = "Stop"

$body = @{ q = $Query; generate = "auto"; loc = $null } | ConvertTo-Json -Compress
$referer = "https://neosearch.org/?q=" + [uri]::EscapeDataString($Query)

$headers = @{
    "User-Agent"      = $UserAgent
    "X-XSRF-TOKEN"    = $XsrfToken
    "Origin"          = "https://neosearch.org"
    "Referer"         = $referer
    "Cookie"          = "cf_clearance=$CfClearance"
    "Accept"          = "*/*"
    "Accept-Language" = "en-US,en;q=0.9"
    "Content-Type"    = "application/json"
}

try {
    $iwrParams = @{ Uri = "https://neosearch.org/search"; Method = "POST"; Body = $body; UseBasicParsing = $true; TimeoutSec = 30; Headers = $headers }
    if ($Proxy) { $iwrParams.Proxy = $Proxy }
    $response = Invoke-WebRequest @iwrParams
    $content = [System.Text.Encoding]::UTF8.GetString($response.Content)
    $lines = $content -split "`n"

    $results = @()
    foreach ($line in $lines) {
        if ([string]::IsNullOrWhiteSpace($line)) { continue }
        try {
            $obj = $line | ConvertFrom-Json
            if ($obj.lenses) {
                foreach ($lens in $obj.lenses) {
                    foreach ($cat in $lens.categories) {
                        foreach ($link in $cat.links) {
                            $results += [pscustomobject]@{
                                Lens       = $lens.name
                                Category   = $cat.name
                                Title      = $link.title
                                URL        = $link.url
                                Snippet    = $link.snippet
                                Relevance  = $link.relevance
                                Labels     = ($link.labels -join ',')
                            }
                        }
                    }
                }
            }
        } catch {}
    }

    Write-Host "Query: $Query" -ForegroundColor Cyan
    Write-Host "Results: $($results.Count)" -ForegroundColor Green
    Write-Host ""
    return $results

} catch {
    $status = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { "N/A" }
    if ($status -eq 403 -or $status -eq 502) {
        Write-Host "ERROR $status - cf_clearance cookie expired. Open neosearch.org in Firefox and re-export the cookie." -ForegroundColor Red
    } else {
        Write-Host "ERROR $status - $($_.Exception.Message)" -ForegroundColor Red
    }
    return @()
}

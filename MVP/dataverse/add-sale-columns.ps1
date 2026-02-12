# Add missing columns to Sale Entry table
# 
# USAGE: Set DATAVERSE_URL environment variable first
#   $env:DATAVERSE_URL = "https://your-org.crm.dynamics.com"
#   .\add-sale-columns.ps1
#
$ErrorActionPreference = "Continue"

$dataverseUrl = $env:DATAVERSE_URL
if (-not $dataverseUrl) {
    Write-Error "Set DATAVERSE_URL environment variable first"
    exit 1
}

$token = (az account get-access-token --resource $dataverseUrl --query accessToken -o tsv)
$headers = @{
  Authorization = "Bearer $token"
  "Content-Type" = "application/json"
  "OData-MaxVersion" = "4.0"
  "OData-Version" = "4.0"
}

$baseUrl = "$dataverseUrl/api/data/v9.2/EntityDefinitions(LogicalName='cr_saleentry')/Attributes"

function Add-Column($name, $label, $type, $maxLength = 100) {
  $col = @{
    "@odata.type" = "Microsoft.Dynamics.CRM.$($type)AttributeMetadata"
    "SchemaName" = $name
    "RequiredLevel" = @{ "Value" = "None"; "CanBeChanged" = $true }
    "DisplayName" = @{
      "@odata.type" = "Microsoft.Dynamics.CRM.Label"
      "LocalizedLabels" = @(@{
        "@odata.type" = "Microsoft.Dynamics.CRM.LocalizedLabel"
        "Label" = $label
        "LanguageCode" = 1033
      })
    }
  }

  if ($type -eq "String") {
    $col["MaxLength"] = $maxLength
  }
  if ($type -eq "Decimal") {
    $col["MinValue"] = 0
    $col["MaxValue"] = 922337203685477
    $col["Precision"] = 2
  }

  try {
    Invoke-RestMethod -Uri $baseUrl -Method POST -Headers $headers -Body ($col | ConvertTo-Json -Depth 10) | Out-Null
    Write-Host "Added: $name" -ForegroundColor Green
  } catch {
    Write-Host "Exists or error: $name" -ForegroundColor Yellow
  }
}

Add-Column "cr_sellername" "Seller Name" "String" 100
Add-Column "cr_branchid" "Branch ID" "String" 20
Add-Column "cr_productname" "Product Name" "String" 100
Add-Column "cr_referraltype" "Referral Type" "String" 20
Add-Column "cr_amount" "Amount" "Decimal"

Write-Host "Done adding columns" -ForegroundColor Cyan

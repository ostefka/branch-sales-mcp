# Branch Sales - Dataverse Tables Creation Script
# Based on KYC project pattern
# Creates Product Catalog and Sale Entry tables using Dataverse Web API

param(
    [Parameter(Mandatory=$true)]
    [string]$DataverseUrl  # e.g., "https://orgXXXXX.crm.dynamics.com"
)

$ErrorActionPreference = "Stop"

# Get access token using Azure CLI
Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "Branch Sales - Dataverse Table Setup" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

Write-Host "Getting access token for: $DataverseUrl" -ForegroundColor Yellow
$token = az account get-access-token --resource $DataverseUrl --query accessToken -o tsv

if (-not $token) {
    Write-Error "Failed to get access token. Make sure you're logged in with 'az login'"
    exit 1
}
Write-Host "  Token acquired!" -ForegroundColor Green

$headers = @{
    "Authorization" = "Bearer $token"
    "Content-Type" = "application/json"
    "OData-MaxVersion" = "4.0"
    "OData-Version" = "4.0"
}

# ============================================
# Helper Functions
# ============================================

function New-DataverseTable {
    param(
        [string]$SchemaName,
        [string]$DisplayName,
        [string]$PluralName,
        [string]$Description,
        [hashtable]$PrimaryColumn
    )
    
    $body = @{
        "@odata.type" = "Microsoft.Dynamics.CRM.EntityMetadata"
        "SchemaName" = $SchemaName
        "DisplayName" = @{
            "@odata.type" = "Microsoft.Dynamics.CRM.Label"
            "LocalizedLabels" = @(
                @{
                    "@odata.type" = "Microsoft.Dynamics.CRM.LocalizedLabel"
                    "Label" = $DisplayName
                    "LanguageCode" = 1033
                }
            )
        }
        "DisplayCollectionName" = @{
            "@odata.type" = "Microsoft.Dynamics.CRM.Label"
            "LocalizedLabels" = @(
                @{
                    "@odata.type" = "Microsoft.Dynamics.CRM.LocalizedLabel"
                    "Label" = $PluralName
                    "LanguageCode" = 1033
                }
            )
        }
        "Description" = @{
            "@odata.type" = "Microsoft.Dynamics.CRM.Label"
            "LocalizedLabels" = @(
                @{
                    "@odata.type" = "Microsoft.Dynamics.CRM.LocalizedLabel"
                    "Label" = $Description
                    "LanguageCode" = 1033
                }
            )
        }
        "OwnershipType" = "UserOwned"
        "IsActivity" = $false
        "HasActivities" = $false
        "HasNotes" = $true
        "PrimaryNameAttribute" = $PrimaryColumn.SchemaName.ToLower()
        "Attributes" = @(
            @{
                "@odata.type" = "Microsoft.Dynamics.CRM.StringAttributeMetadata"
                "SchemaName" = $PrimaryColumn.SchemaName
                "RequiredLevel" = @{
                    "Value" = "ApplicationRequired"
                    "CanBeChanged" = $true
                }
                "MaxLength" = $PrimaryColumn.MaxLength
                "DisplayName" = @{
                    "@odata.type" = "Microsoft.Dynamics.CRM.Label"
                    "LocalizedLabels" = @(
                        @{
                            "@odata.type" = "Microsoft.Dynamics.CRM.LocalizedLabel"
                            "Label" = $PrimaryColumn.DisplayName
                            "LanguageCode" = 1033
                        }
                    )
                }
                "IsPrimaryName" = $true
            }
        )
    } | ConvertTo-Json -Depth 10

    Write-Host "Creating table: $DisplayName..." -ForegroundColor Cyan
    try {
        $response = Invoke-RestMethod -Uri "$DataverseUrl/api/data/v9.2/EntityDefinitions" -Method POST -Headers $headers -Body $body
        Write-Host "  ✓ Table '$DisplayName' created successfully!" -ForegroundColor Green
        return $true
    }
    catch {
        $statusCode = $_.Exception.Response.StatusCode.value__
        if ($statusCode -eq 400 -or $statusCode -eq 409) {
            Write-Host "  ⚠ Table '$DisplayName' already exists, continuing..." -ForegroundColor Yellow
            return $true
        }
        else {
            Write-Warning "  ✗ Failed to create table '$DisplayName': $($_.Exception.Message)"
            return $false
        }
    }
}

function Add-DataverseColumn {
    param(
        [string]$TableLogicalName,
        [string]$SchemaName,
        [string]$DisplayName,
        [string]$Type,
        [int]$MaxLength = 100,
        [string]$RequiredLevel = "None",
        [array]$Options = @(),
        [object]$DefaultValue = $null,
        [string]$Description = ""
    )
    
    $attribute = @{
        "SchemaName" = $SchemaName
        "RequiredLevel" = @{
            "Value" = $RequiredLevel
            "CanBeChanged" = $true
        }
        "DisplayName" = @{
            "@odata.type" = "Microsoft.Dynamics.CRM.Label"
            "LocalizedLabels" = @(
                @{
                    "@odata.type" = "Microsoft.Dynamics.CRM.LocalizedLabel"
                    "Label" = $DisplayName
                    "LanguageCode" = 1033
                }
            )
        }
    }
    
    if ($Description) {
        $attribute["Description"] = @{
            "@odata.type" = "Microsoft.Dynamics.CRM.Label"
            "LocalizedLabels" = @(
                @{
                    "@odata.type" = "Microsoft.Dynamics.CRM.LocalizedLabel"
                    "Label" = $Description
                    "LanguageCode" = 1033
                }
            )
        }
    }
    
    switch ($Type) {
        "String" {
            $attribute["@odata.type"] = "Microsoft.Dynamics.CRM.StringAttributeMetadata"
            $attribute["MaxLength"] = $MaxLength
            $attribute["FormatName"] = @{ "Value" = "Text" }
        }
        "Memo" {
            $attribute["@odata.type"] = "Microsoft.Dynamics.CRM.MemoAttributeMetadata"
            $attribute["MaxLength"] = $MaxLength
        }
        "DateTime" {
            $attribute["@odata.type"] = "Microsoft.Dynamics.CRM.DateTimeAttributeMetadata"
            $attribute["Format"] = "DateOnly"
        }
        "DateTimeWithTime" {
            $attribute["@odata.type"] = "Microsoft.Dynamics.CRM.DateTimeAttributeMetadata"
            $attribute["Format"] = "DateAndTime"
        }
        "Integer" {
            $attribute["@odata.type"] = "Microsoft.Dynamics.CRM.IntegerAttributeMetadata"
            $attribute["MinValue"] = -2147483648
            $attribute["MaxValue"] = 2147483647
            if ($null -ne $DefaultValue) {
                $attribute["DefaultValue"] = $DefaultValue
            }
        }
        "Decimal" {
            $attribute["@odata.type"] = "Microsoft.Dynamics.CRM.DecimalAttributeMetadata"
            $attribute["MinValue"] = -100000000000
            $attribute["MaxValue"] = 100000000000
            $attribute["Precision"] = 4
        }
        "Money" {
            $attribute["@odata.type"] = "Microsoft.Dynamics.CRM.MoneyAttributeMetadata"
            $attribute["MinValue"] = 0
            $attribute["MaxValue"] = 922337203685477
            $attribute["Precision"] = 2
        }
        "Boolean" {
            $attribute["@odata.type"] = "Microsoft.Dynamics.CRM.BooleanAttributeMetadata"
            $attribute["OptionSet"] = @{
                "@odata.type" = "Microsoft.Dynamics.CRM.BooleanOptionSetMetadata"
                "TrueOption" = @{
                    "Value" = 1
                    "Label" = @{
                        "@odata.type" = "Microsoft.Dynamics.CRM.Label"
                        "LocalizedLabels" = @(
                            @{ "@odata.type" = "Microsoft.Dynamics.CRM.LocalizedLabel"; "Label" = "Yes"; "LanguageCode" = 1033 }
                        )
                    }
                }
                "FalseOption" = @{
                    "Value" = 0
                    "Label" = @{
                        "@odata.type" = "Microsoft.Dynamics.CRM.Label"
                        "LocalizedLabels" = @(
                            @{ "@odata.type" = "Microsoft.Dynamics.CRM.LocalizedLabel"; "Label" = "No"; "LanguageCode" = 1033 }
                        )
                    }
                }
            }
            if ($null -ne $DefaultValue) {
                $attribute["DefaultValue"] = $DefaultValue
            }
        }
        "Choice" {
            $attribute["@odata.type"] = "Microsoft.Dynamics.CRM.PicklistAttributeMetadata"
            $optionsList = @()
            foreach ($opt in $Options) {
                $optionsList += @{
                    "Value" = $opt.Value
                    "Label" = @{
                        "@odata.type" = "Microsoft.Dynamics.CRM.Label"
                        "LocalizedLabels" = @(
                            @{
                                "@odata.type" = "Microsoft.Dynamics.CRM.LocalizedLabel"
                                "Label" = $opt.Label
                                "LanguageCode" = 1033
                            }
                        )
                    }
                }
            }
            $attribute["OptionSet"] = @{
                "@odata.type" = "Microsoft.Dynamics.CRM.OptionSetMetadata"
                "IsGlobal" = $false
                "OptionSetType" = "Picklist"
                "Options" = $optionsList
            }
            if ($null -ne $DefaultValue) {
                $attribute["DefaultFormValue"] = $DefaultValue
            }
        }
    }
    
    $body = $attribute | ConvertTo-Json -Depth 15
    
    Write-Host "    Adding column: $DisplayName ($Type)..." -ForegroundColor Gray
    try {
        Invoke-RestMethod -Uri "$DataverseUrl/api/data/v9.2/EntityDefinitions(LogicalName='$TableLogicalName')/Attributes" -Method POST -Headers $headers -Body $body | Out-Null
        Write-Host "      ✓ Added" -ForegroundColor Green
        return $true
    }
    catch {
        $statusCode = $_.Exception.Response.StatusCode.value__
        if ($statusCode -eq 400 -or $statusCode -eq 409) {
            Write-Host "      ⚠ Already exists" -ForegroundColor Yellow
            return $true
        }
        else {
            Write-Host "      ✗ Failed: $($_.Exception.Message)" -ForegroundColor Red
            return $false
        }
    }
}

# ============================================
# TABLE 1: Product Catalog
# ============================================
Write-Host "`n=== Creating Product Catalog Table ===" -ForegroundColor Cyan

$created = New-DataverseTable -SchemaName "cr_productcatalog" -DisplayName "Product Catalog" -PluralName "Product Catalog" `
    -Description "Reference table with products and scoring rules" `
    -PrimaryColumn @{ SchemaName = "cr_productname"; DisplayName = "Product Name"; MaxLength = 100 }

if ($created) {
    Start-Sleep -Seconds 2
    
    Write-Host "  Adding columns to Product Catalog..." -ForegroundColor Cyan
    
    Add-DataverseColumn -TableLogicalName "cr_productcatalog" -SchemaName "cr_productcode" -DisplayName "Product Code" `
        -Type "String" -MaxLength 20 -RequiredLevel "ApplicationRequired" -Description "Unique code like LOAN_PERSONAL"
    
    Add-DataverseColumn -TableLogicalName "cr_productcatalog" -SchemaName "cr_category" -DisplayName "Category" `
        -Type "Choice" -RequiredLevel "ApplicationRequired" -Options @(
            @{ Value = 100; Label = "Consumer Loans" },
            @{ Value = 200; Label = "Loan Protection" },
            @{ Value = 300; Label = "Investment Products" },
            @{ Value = 400; Label = "Deposit Products" },
            @{ Value = 500; Label = "Insurance" },
            @{ Value = 600; Label = "Group Member Products" }
        )
    
    Add-DataverseColumn -TableLogicalName "cr_productcatalog" -SchemaName "cr_basepoints" -DisplayName "Base Points" `
        -Type "Integer" -RequiredLevel "ApplicationRequired" -DefaultValue 0
    
    Add-DataverseColumn -TableLogicalName "cr_productcatalog" -SchemaName "cr_crmbonuspoints" -DisplayName "CRM Bonus Points" `
        -Type "Integer" -DefaultValue 0
    
    Add-DataverseColumn -TableLogicalName "cr_productcatalog" -SchemaName "cr_ptrbonuspoints" -DisplayName "PTR Bonus Points" `
        -Type "Integer" -DefaultValue 0
    
    Add-DataverseColumn -TableLogicalName "cr_productcatalog" -SchemaName "cr_isamountbased" -DisplayName "Amount-Based Calculation" `
        -Type "Boolean" -DefaultValue $false -Description "If true, points calculated based on sale amount"
    
    Add-DataverseColumn -TableLogicalName "cr_productcatalog" -SchemaName "cr_pointsperamount" -DisplayName "Points Per Amount Unit" `
        -Type "Decimal" -Description "Points earned per threshold amount"
    
    Add-DataverseColumn -TableLogicalName "cr_productcatalog" -SchemaName "cr_amountthreshold" -DisplayName "Amount Threshold (HUF)" `
        -Type "Money" -Description "Amount unit for point calculation (e.g., 1,250,000)"
    
    Add-DataverseColumn -TableLogicalName "cr_productcatalog" -SchemaName "cr_maxpoints" -DisplayName "Maximum Points Cap" `
        -Type "Integer" -Description "Maximum points allowed (e.g., 60 for insurance)"
    
    Add-DataverseColumn -TableLogicalName "cr_productcatalog" -SchemaName "cr_istiered" -DisplayName "Tiered Calculation" `
        -Type "Boolean" -DefaultValue $false -Description "Uses tiered rules (like Home Savings Fund)"
    
    Add-DataverseColumn -TableLogicalName "cr_productcatalog" -SchemaName "cr_tierrulesjson" -DisplayName "Tier Rules (JSON)" `
        -Type "Memo" -MaxLength 4000 -Description "JSON array of tier rules"
    
    Add-DataverseColumn -TableLogicalName "cr_productcatalog" -SchemaName "cr_referralsplit" -DisplayName "Referral Split %" `
        -Type "Decimal" -Description "Percentage for branch referral (0.5 = 50%)"
    
    Add-DataverseColumn -TableLogicalName "cr_productcatalog" -SchemaName "cr_onlineeducationmultiplier" -DisplayName "Online Education Multiplier" `
        -Type "Decimal" -Description "Multiplier for online education bonus (1.2 = 120%)"
    
    Add-DataverseColumn -TableLogicalName "cr_productcatalog" -SchemaName "cr_active" -DisplayName "Active" `
        -Type "Boolean" -RequiredLevel "ApplicationRequired" -DefaultValue $true
    
    Add-DataverseColumn -TableLogicalName "cr_productcatalog" -SchemaName "cr_notes" -DisplayName "Notes" `
        -Type "Memo" -MaxLength 2000
}

# ============================================
# TABLE 2: Sale Entry
# ============================================
Write-Host "`n=== Creating Sale Entry Table ===" -ForegroundColor Cyan

$created = New-DataverseTable -SchemaName "cr_saleentry" -DisplayName "Sale Entry" -PluralName "Sale Entries" `
    -Description "Individual sales recorded by branch sellers" `
    -PrimaryColumn @{ SchemaName = "cr_saletitle"; DisplayName = "Sale Title"; MaxLength = 150 }

if ($created) {
    Start-Sleep -Seconds 2
    
    Write-Host "  Adding columns to Sale Entry..." -ForegroundColor Cyan
    
    Add-DataverseColumn -TableLogicalName "cr_saleentry" -SchemaName "cr_saledate" -DisplayName "Sale Date" `
        -Type "DateTime" -RequiredLevel "ApplicationRequired"
    
    Add-DataverseColumn -TableLogicalName "cr_saleentry" -SchemaName "cr_productcode" -DisplayName "Product Code" `
        -Type "String" -MaxLength 20 -RequiredLevel "ApplicationRequired" -Description "Links to Product Catalog"
    
    Add-DataverseColumn -TableLogicalName "cr_saleentry" -SchemaName "cr_productcategory" -DisplayName "Product Category" `
        -Type "Choice" -RequiredLevel "ApplicationRequired" -Options @(
            @{ Value = 100; Label = "Consumer Loans" },
            @{ Value = 200; Label = "Loan Protection" },
            @{ Value = 300; Label = "Investment Products" },
            @{ Value = 400; Label = "Deposit Products" },
            @{ Value = 500; Label = "Insurance" },
            @{ Value = 600; Label = "Group Member Products" }
        )
    
    Add-DataverseColumn -TableLogicalName "cr_saleentry" -SchemaName "cr_saleamount" -DisplayName "Sale Amount (HUF)" `
        -Type "Money" -Description "Sale amount for amount-based products"
    
    Add-DataverseColumn -TableLogicalName "cr_saleentry" -SchemaName "cr_monthlydeposit" -DisplayName "Monthly Deposit (HUF)" `
        -Type "Money" -Description "For Home Savings Fund tier calculation"
    
    Add-DataverseColumn -TableLogicalName "cr_saleentry" -SchemaName "cr_crmused" -DisplayName "CRM Used" `
        -Type "Boolean" -RequiredLevel "ApplicationRequired" -DefaultValue $false
    
    Add-DataverseColumn -TableLogicalName "cr_saleentry" -SchemaName "cr_ptrused" -DisplayName "PTR/Financial Planning Used" `
        -Type "Boolean" -DefaultValue $false
    
    Add-DataverseColumn -TableLogicalName "cr_saleentry" -SchemaName "cr_onlineeducation" -DisplayName "Online Education Completed" `
        -Type "Boolean" -DefaultValue $false
    
    Add-DataverseColumn -TableLogicalName "cr_saleentry" -SchemaName "cr_isreferral" -DisplayName "Is Referral" `
        -Type "Boolean" -RequiredLevel "ApplicationRequired" -DefaultValue $false
    
    Add-DataverseColumn -TableLogicalName "cr_saleentry" -SchemaName "cr_referralsource" -DisplayName "Referral Source" `
        -Type "Choice" -Options @(
            @{ Value = 0; Label = "Not a Referral" },
            @{ Value = 1; Label = "Branch Referral" },
            @{ Value = 2; Label = "Contact Center (CC)" },
            @{ Value = 3; Label = "Mobile Banker" },
            @{ Value = 4; Label = "Partner" },
            @{ Value = 5; Label = "Online Channel" }
        )
    
    Add-DataverseColumn -TableLogicalName "cr_saleentry" -SchemaName "cr_customerid" -DisplayName "Customer ID" `
        -Type "String" -MaxLength 20 -Description "Optional customer reference"
    
    Add-DataverseColumn -TableLogicalName "cr_saleentry" -SchemaName "cr_basepoints" -DisplayName "Base Points" `
        -Type "Integer" -DefaultValue 0 -Description "Calculated by system"
    
    Add-DataverseColumn -TableLogicalName "cr_saleentry" -SchemaName "cr_bonuspoints" -DisplayName "Bonus Points" `
        -Type "Integer" -DefaultValue 0 -Description "CRM/PTR/Education bonus"
    
    Add-DataverseColumn -TableLogicalName "cr_saleentry" -SchemaName "cr_totalpoints" -DisplayName "Total Points" `
        -Type "Integer" -DefaultValue 0 -Description "Final calculated points"
    
    Add-DataverseColumn -TableLogicalName "cr_saleentry" -SchemaName "cr_calculationdetails" -DisplayName "Calculation Details" `
        -Type "Memo" -MaxLength 2000 -Description "Explanation of point calculation"
    
    Add-DataverseColumn -TableLogicalName "cr_saleentry" -SchemaName "cr_status" -DisplayName "Status" `
        -Type "Choice" -RequiredLevel "ApplicationRequired" -DefaultValue 1 -Options @(
            @{ Value = 1; Label = "Draft" },
            @{ Value = 2; Label = "Submitted" },
            @{ Value = 3; Label = "Approved" },
            @{ Value = 4; Label = "Rejected" }
        )
    
    Add-DataverseColumn -TableLogicalName "cr_saleentry" -SchemaName "cr_notes" -DisplayName "Notes" `
        -Type "Memo" -MaxLength 1000
}

# ============================================
# Summary
# ============================================
Write-Host "`n========================================" -ForegroundColor Green
Write-Host "Setup Complete!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host "`nTables created:"
Write-Host "  • cr_productcatalog (Product Catalog)"
Write-Host "  • cr_saleentry (Sale Entry)"
Write-Host "`nNext steps:" -ForegroundColor Yellow
Write-Host "  1. Run load-products.ps1 to populate product catalog"
Write-Host "  2. Go to make.powerapps.com and publish customizations"
Write-Host "  3. Create Model-Driven App"
Write-Host "`nTo add lookup relationship (Product → Sale Entry):" -ForegroundColor Yellow
Write-Host "  Run: .\add-relationship.ps1 -DataverseUrl $DataverseUrl"

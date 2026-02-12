# Deployment Guide: Branch Sales Tracker MVP

## Deployment Options Overview

| Approach | Effort | Scalability | Consistency | Best For |
|----------|--------|-------------|-------------|----------|
| **Manual per-branch** | High | Low | Variable | 1-5 branches pilot |
| **Solution Export/Import** | Medium | Medium | Good | 10-30 branches |
| **Power Platform Pipelines** | Low (after setup) | High | Excellent | 30+ branches |
| **Scripted (PAC CLI)** | Medium | High | Excellent | DevOps-mature orgs |

---

## Recommended: Hybrid Approach

For tens of branches, use:
1. **Pilot Phase**: Manual setup for 2-3 branches
2. **Rollout Phase**: Solution package + Power Automate provisioning

---

## Phase 1: Build Template (One-Time)

### Step 1: Create Template Team & Environment

```
1. Create a new Team: "Branch Sales - TEMPLATE"
2. Add Power Apps tab → Creates Dataverse for Teams environment
3. Build all tables (see schema files)
4. Build Canvas Apps:
   - Sales Entry App (for sellers)
   - Manager Dashboard App (for managers)
5. Create Cloud Flows:
   - Calculate Points on Sale Submit
   - Daily Summary Generator
   - Sync to Central (if applicable)
```

### Step 2: Export as Solution

In Power Apps (Teams):
```
1. Go to Build tab → See all
2. Select your environment
3. Click "Export" on the solution
4. Choose "Unmanaged" for template (allows customization)
5. Download the .zip solution package
```

---

## Phase 2: Automated Deployment Options

### Option A: Power Platform Pipelines (Recommended)

**What it is**: Built-in ALM feature in Power Platform

**Setup (one-time)**:
```
Power Platform Admin Center
├── Environments → Pipelines
├── Create Pipeline:
│   ├── Source: Template Environment
│   └── Targets: [Branch1, Branch2, ...]
└── Configure auto-deployment rules
```

**Deployment**:
```
1. Make changes in Template
2. Pipeline detects changes
3. Auto-deploys to all target environments
4. OR: Manual approval workflow
```

**Limitation**: Requires environments to exist first (Teams creates them)

---

### Option B: PAC CLI Scripted Deployment

**Prerequisites**:
- Power Platform CLI installed
- Service Principal or Admin credentials
- List of Teams/Environments

**Script**: `deploy-to-branches.ps1`

```powershell
# deploy-to-branches.ps1
# Deploys solution to multiple branch environments

param(
    [string]$SolutionPath = ".\BranchSalesTracker_1_0_0.zip",
    [string]$BranchListPath = ".\branches.csv"
)

# Authenticate (interactive or service principal)
pac auth create --name "BranchDeployment" --environment "https://yourorg.crm.dynamics.com"

# Read branch list
$branches = Import-Csv $BranchListPath

foreach ($branch in $branches) {
    Write-Host "Deploying to: $($branch.TeamName)" -ForegroundColor Cyan
    
    # Get environment ID for this Team
    $envId = $branch.EnvironmentId
    
    # Select environment
    pac org select --environment $envId
    
    # Import solution
    pac solution import `
        --path $SolutionPath `
        --async false `
        --force-overwrite true
    
    # Import reference data (Product Catalog)
    pac data import `
        --data ".\product-catalog-data.zip" `
        --environment $envId
    
    Write-Host "✓ Completed: $($branch.TeamName)" -ForegroundColor Green
}

Write-Host "`n=== Deployment Complete ===" -ForegroundColor Green
```

**branches.csv**:
```csv
TeamName,EnvironmentId,BranchCode,Region
"Branch Budapest Central",env-guid-1,BUD01,Central
"Branch Debrecen",env-guid-2,DEB01,East
"Branch Szeged",env-guid-3,SZE01,South
```

---

### Option C: Power Automate Provisioning Flow

For non-technical admins, create a flow that:

```
Trigger: When new row added to "Branch Registry" (central)
    │
    ├── Create Team (Graph API)
    │   POST /teams
    │   Body: { displayName: "Branch Sales - {BranchName}" }
    │
    ├── Wait 5 minutes (environment creation)
    │
    ├── Get Environment ID
    │   (Power Platform Admin connector)
    │
    ├── Import Solution
    │   (Power Platform for Admins connector)
    │   - Solution: BranchSalesTracker
    │   - Environment: {new environment}
    │
    └── Notify Admin
        Teams message: "Branch {name} provisioned"
```

**Limitation**: Some steps require premium connectors or HTTP calls

---

## Phase 3: Ongoing Sync & Updates

### Updating All Branches

When business rules change:

```
1. Update Template environment
2. Export new solution version (1.0.1, 1.0.2, etc.)
3. Run deployment script/pipeline
4. Solution updates are ADDITIVE (won't delete data)
```

### Product Catalog Updates

```powershell
# update-product-catalog.ps1
# Updates product catalog across all branches

$branches = Import-Csv ".\branches.csv"
$newProducts = Get-Content ".\product-catalog-data.json" | ConvertFrom-Json

foreach ($branch in $branches) {
    pac org select --environment $branch.EnvironmentId
    
    # Upsert products (update existing, insert new)
    foreach ($product in $newProducts.products) {
        # Use Dataverse Web API or pac data
        # This would use HTTP action or Power Automate
    }
}
```

---

## Environment Discovery Script

Find all existing Dataverse for Teams environments:

```powershell
# discover-branch-environments.ps1

pac auth create --name "Discovery"

# List all environments
$envs = pac admin list --json | ConvertFrom-Json

# Filter Teams environments
$teamsEnvs = $envs | Where-Object { 
    $_.Type -eq "Teams" -and 
    $_.DisplayName -like "*Branch*" 
}

# Export to CSV
$teamsEnvs | Select-Object DisplayName, EnvironmentId, CreatedOn | 
    Export-Csv "discovered-branches.csv" -NoTypeInformation
```

---

## Deployment Checklist

### Per-Branch Setup (Automated or Manual)

- [ ] Team created with correct members
- [ ] Dataverse environment provisioned
- [ ] Solution imported
- [ ] Product Catalog data loaded
- [ ] Team Owners assigned (Branch Managers)
- [ ] Power Apps tab added to General channel
- [ ] Welcome message posted with instructions

### Central Setup (One-Time)

- [ ] Central aggregation SharePoint List created
- [ ] Sync flow deployed (runs across all branches)
- [ ] Power BI dashboard connected
- [ ] Admin monitoring alerts configured

---

## Estimated Effort

| Task | One-Time | Per Branch (Manual) | Per Branch (Automated) |
|------|----------|---------------------|------------------------|
| Template build | 8-16 hours | - | - |
| Automation setup | 4-8 hours | - | - |
| Branch deployment | - | 1-2 hours | 5 minutes |
| Testing | 2 hours | 30 min | 10 min |

**For 50 branches**:
- Manual: ~75-100 hours
- Automated: ~20-25 hours (including automation setup)

---

## Next Steps

1. **Create Template Team** manually
2. **Build tables** using schema JSON as guide
3. **Create simple entry app** (30 min)
4. **Test with 2-3 pilot branches**
5. **Set up automation** for remaining branches

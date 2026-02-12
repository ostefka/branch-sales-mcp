# Azure Deployment Guide

This guide explains how to deploy the Branch Sales solution to Azure.

## Prerequisites

- Azure subscription
- Azure CLI installed
- Power Platform environment with Dataverse
- Copilot Studio access (for the agent)

## Architecture

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│  Copilot Studio │────▶│   MCP Server    │────▶│    Dataverse    │
│     Agent       │     │ (Container App) │     │   (Tables)      │
└─────────────────┘     └─────────────────┘     └─────────────────┘
                               ▲
                               │
                        ┌──────┴──────┐
                        │   Web App   │
                        │(Container App)│
                        └─────────────┘
```

## Step 1: Create Azure Resources

### 1.1 Create Resource Group

```bash
az group create --name rg-branch-sales --location swedencentral
```

### 1.2 Create Azure Container Registry

```bash
az acr create \
  --resource-group rg-branch-sales \
  --name youracrname \
  --sku Basic \
  --admin-enabled true
```

### 1.3 Create Container Apps Environment

```bash
az containerapp env create \
  --resource-group rg-branch-sales \
  --name cae-branch-sales \
  --location swedencentral
```

## Step 2: Create App Registration

1. Go to **Azure Portal** → **Microsoft Entra ID** → **App registrations**
2. Click **New registration**
3. Name: `Branch Sales App`
4. Supported account types: **Single tenant**
5. Click **Register**

### Configure API Permissions

1. Go to **API permissions** → **Add a permission**
2. Select **Dynamics CRM** → **Delegated permissions**
3. Check `user_impersonation`
4. Click **Grant admin consent**

### Create Client Secret

1. Go to **Certificates & secrets** → **New client secret**
2. Description: `MCP Server`
3. Expiry: Choose appropriate duration
4. **Copy the secret value immediately** (shown only once)

### Configure SPA Platform (for Web App)

1. Go to **Authentication** → **Add a platform** → **Single-page application**
2. Add Redirect URIs:
   - `http://localhost:5173` (development)
   - `https://your-webapp-url.azurecontainerapps.io` (production)
3. Leave implicit grant checkboxes unchecked (using PKCE)

### Note your values

- **Application (client) ID**: Found on Overview page
- **Directory (tenant) ID**: Found on Overview page
- **Client Secret**: From the secrets step

## Step 3: Set Up Dataverse

### Create Tables

Run the PowerShell scripts in `MVP/dataverse/` folder:

```powershell
# Create tables
./create-tables.ps1

# Load products
./load-products.ps1

# Add columns
./add-sale-columns.ps1
./add-product-columns.ps1
```

Or create tables manually in Power Apps (make.powerapps.com):

#### Product Catalog (`cr_productcatalog`)

| Column | Type | Description |
|--------|------|-------------|
| cr_productname | Text | Product display name |
| cr_productcode | Text | Unique code (e.g., LOAN_PERSONAL) |
| cr_category | Number | Category code |
| cr_basepoints | Number | Base points |
| cr_crmbonuspoints | Number | CRM bonus points |
| cr_ptrbonuspoints | Number | PTR bonus points |
| cr_isamountbased | Boolean | Amount-based calculation |
| cr_maxpoints | Number | Maximum points cap |
| cr_active | Boolean | Is active |

#### Sale Entry (`cr_saleentry`)

| Column | Type | Description |
|--------|------|-------------|
| cr_saletitle | Text | Sale description |
| cr_productcode | Text | Product code |
| cr_productname | Text | Product name |
| cr_sellername | Text | Seller name |
| cr_branchid | Text | Branch identifier |
| cr_saleamount | Currency | Sale amount |
| cr_crmused | Boolean | CRM was used |
| cr_referraltype | Text | Referral type |
| cr_totalpoints | Number | Calculated points |
| cr_saledate | DateTime | Sale date |
| cr_status | Choice | Draft/Submitted/Approved |

## Step 4: Deploy MCP Server

### 4.1 Configure Environment

```bash
cd mcp-server
cp .env.template .env
# Edit .env with your values
```

### 4.2 Build and Push Image

```bash
# Login to ACR
az acr login --name youracrname

# Build in cloud
az acr build --registry youracrname --image branch-sales-mcp:latest .
```

### 4.3 Create Container App

```bash
# Generate a secure API key
MCP_API_KEY=$(openssl rand -base64 32)
echo "Save this API key: $MCP_API_KEY"

# Create the container app
az containerapp create \
  --name branch-sales-mcp \
  --resource-group rg-branch-sales \
  --environment cae-branch-sales \
  --image youracrname.azurecr.io/branch-sales-mcp:latest \
  --registry-server youracrname.azurecr.io \
  --registry-username youracrname \
  --registry-password $(az acr credential show --name youracrname --query passwords[0].value -o tsv) \
  --target-port 8080 \
  --ingress external \
  --env-vars \
    MCP_API_KEY="$MCP_API_KEY" \
    DATAVERSE_URL="https://your-org.crm.dynamics.com" \
    DATAVERSE_CLIENT_ID="your-client-id" \
    DATAVERSE_CLIENT_SECRET="your-client-secret" \
    DATAVERSE_TENANT_ID="your-tenant-id"
```

### 4.4 Verify Deployment

```bash
# Get the URL
az containerapp show --name branch-sales-mcp --resource-group rg-branch-sales --query properties.configuration.ingress.fqdn -o tsv

# Test health endpoint
curl https://your-mcp-url.azurecontainerapps.io/health
```

## Step 5: Deploy Web App

### 5.1 Configure Environment

```bash
cd webapp
cp .env.template .env
# Edit .env with your values
```

### 5.2 Build and Push Image

```bash
az acr build --registry youracrname --image branch-sales-webapp:latest .
```

### 5.3 Create Container App

```bash
az containerapp create \
  --name branch-sales-webapp \
  --resource-group rg-branch-sales \
  --environment cae-branch-sales \
  --image youracrname.azurecr.io/branch-sales-webapp:latest \
  --registry-server youracrname.azurecr.io \
  --registry-username youracrname \
  --registry-password $(az acr credential show --name youracrname --query passwords[0].value -o tsv) \
  --target-port 80 \
  --ingress external
```

### 5.4 Update App Registration

Add the deployed webapp URL to your App Registration's SPA redirect URIs.

## Step 6: Connect to Copilot Studio

1. Open **Copilot Studio** (copilotstudio.microsoft.com)
2. Create a new agent or open existing
3. Go to **Actions** → **Add action** → **MCP Server**
4. Configure:
   - **URL**: `https://your-mcp-url.azurecontainerapps.io/mcp`
   - **Authentication**: API Key
   - **Header name**: `x-api-key`
   - **API Key**: Your MCP_API_KEY value
5. Enable tools: `calculate_points`, `list_products`, `get_product_rules`, `record_sale`, `get_sales_summary`
6. Copy the agent instructions from `Branch Performance/agent.mcs.yml`

## Step 7: Update Container Apps

When you make code changes:

```bash
# MCP Server
cd mcp-server
az acr build --registry youracrname --image branch-sales-mcp:latest .
az containerapp update --name branch-sales-mcp --resource-group rg-branch-sales --image youracrname.azurecr.io/branch-sales-mcp:latest

# Web App
cd webapp
az acr build --registry youracrname --image branch-sales-webapp:latest .
az containerapp update --name branch-sales-webapp --resource-group rg-branch-sales --image youracrname.azurecr.io/branch-sales-webapp:latest
```

## Troubleshooting

### View Container Logs

```bash
az containerapp logs show --name branch-sales-mcp --resource-group rg-branch-sales --follow
```

### Test MCP Endpoints

```bash
# Health check
curl https://your-mcp-url.azurecontainerapps.io/health

# Test calculation
curl -X POST https://your-mcp-url.azurecontainerapps.io/test-calculate \
  -H "Content-Type: application/json" \
  -H "x-api-key: your-api-key" \
  -d '{"productCode":"LOAN_PERSONAL","referralType":"direct","isCrmReferral":true}'
```

### Common Issues

1. **CORS errors in webapp**: Check that redirect URIs match exactly
2. **401 Unauthorized**: Verify API key in header
3. **Dataverse 403**: Check app registration has Dynamics CRM permission with admin consent
4. **Container not starting**: Check logs for missing environment variables

## Cost Estimation

| Resource | SKU | Estimated Monthly Cost |
|----------|-----|------------------------|
| Container Apps Environment | Consumption | $0 (pay per use) |
| Container Apps (MCP) | 0.25 vCPU, 0.5 GB | ~$5-10 |
| Container Apps (Webapp) | 0.25 vCPU, 0.5 GB | ~$5-10 |
| Container Registry | Basic | ~$5 |
| **Total** | | **~$15-25/month** |

Note: Dataverse costs depend on your Power Platform licensing.

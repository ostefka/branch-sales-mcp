# Branch Sales MCP Server

MCP Server for Branch Sales Points Calculation - fetches scoring rules from Dataverse and provides point calculations via MCP protocol.

## Architecture

- **Rules Storage**: Product rules stored in Dataverse `cr_productcatalogs` table
- **Caching**: Rules cached for 5 minutes to minimize Dataverse calls
- **Dynamic Updates**: Change rules in Dataverse, call `refresh_rules` to apply immediately

## Tools

| Tool | Description |
|------|-------------|
| `calculate_points` | Calculate points for a product sale |
| `list_products` | List all products from Dataverse |
| `get_product_rules` | Get detailed rules for a product |
| `record_sale` | Record a sale in Dataverse |
| `get_sales_summary` | Get sales summary by seller/branch |
| `refresh_rules` | Force refresh of rules cache |

## Setup

```bash
# Copy and configure environment
cp .env.template .env
# Edit .env with your values

# Install dependencies
npm install

# Run locally
npm start
```

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `MCP_API_KEY` | Yes | API key for authentication |
| `DATAVERSE_URL` | Yes | Dataverse environment URL |
| `DATAVERSE_CLIENT_ID` | Yes | App registration client ID |
| `DATAVERSE_CLIENT_SECRET` | Yes | App registration secret |
| `DATAVERSE_TENANT_ID` | Yes | Azure tenant ID |
| `PORT` | No | Server port (default: 8080) |

## API Endpoints

| Endpoint | Auth | Description |
|----------|------|-------------|
| `/` | No | Server info |
| `/health` | No | Health check |
| `/test-dataverse` | Yes | Test Dataverse connection |
| `/test-rules` | Yes | Fetch and display rules |
| `/mcp` | Yes | MCP Streamable HTTP transport |

## Authentication

Include API key in requests:

```http
x-api-key: your-api-key
```

Or as Bearer token:

```http
Authorization: Bearer your-api-key
```

## Dataverse Schema

The MCP server expects a `cr_productcatalogs` table with these columns:

| Column | Type | Description |
|--------|------|-------------|
| `cr_productcode` | Text | Unique product code |
| `cr_productname` | Text | Display name |
| `cr_category` | Choice | Product category (100-600) |
| `cr_basepoints` | Number | Base points |
| `cr_crmbonuspoints` | Number | CRM bonus points |
| `cr_ptrbonuspoints` | Number | PTR bonus points |
| `cr_isamountbased` | Boolean | Amount-based calculation |
| `cr_amountthreshold` | Currency | Divisor for amount calc |
| `cr_pointsperamount` | Number | Points per unit |
| `cr_maxpoints` | Number | Maximum cap |
| `cr_tierrulesjson` | Text | JSON for tiered rules |
| `cr_onlineeducationmultiplier` | Decimal | Multiplier |
| `cr_referralsplit` | Decimal | Referral split |
| `cr_active` | Boolean | Is product active |

## Docker Build

```bash
docker build -t branch-sales-mcp .
docker run -p 8080:8080 --env-file .env branch-sales-mcp
```

## Deploy to Azure

See [../DEPLOY.md](../DEPLOY.md) for full Azure deployment instructions.

## Copilot Studio Configuration

1. Go to Copilot Studio → Actions → Add MCP Server
2. Configure:
   - **URL**: `https://your-container-app.azurecontainerapps.io/mcp`
   - **Authentication**: API Key
   - **Header Name**: `x-api-key`
   - **API Key Value**: Your MCP_API_KEY value

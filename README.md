# Branch Sales MCP Solution

A Microsoft Copilot Studio agent with MCP (Model Context Protocol) server for calculating bank branch product sales points.

## Overview

This solution helps bank branch sellers and managers calculate incentive points for product sales. It consists of:

- **MCP Server**: Node.js server fetching scoring rules from Dataverse and providing point calculations via MCP protocol
- **Web App**: React frontend for managing sales and viewing product rules
- **Copilot Studio Agent**: AI assistant that uses MCP tools to answer point queries
- **Dataverse**: Data storage for products, sales, and scoring rules

## Features

- Calculate points for products defined in Dataverse
- Support CRM bonuses, PTR bonuses, and referral splits
- Amount-based calculations (per-unit and tiered)
- Maximum point caps
- Sales tracking per seller/branch
- On-the-fly recalculation with current rules
- Dynamic rules fetched from Dataverse (5-minute cache)

## MCP Tools

| Tool | Description |
|------|-------------|
| `calculate_points` | Calculate points for a product sale |
| `list_products` | List all products from Dataverse |
| `get_product_rules` | Get detailed rules for a product |
| `record_sale` | Record a sale in Dataverse |
| `get_sales_summary` | Get sales summary with calculated points |
| `refresh_rules` | Force refresh of rules cache from Dataverse |

## Project Structure

```
BranchProducts/
├── mcp-server/           # MCP server (Node.js + Express)
│   ├── server.js         # Main server with calculation engine
│   ├── Dockerfile
│   └── .env.template
├── webapp/               # Web frontend (React + Fluent UI)
│   ├── src/
│   │   ├── components/   # React components
│   │   ├── services/     # Dataverse & MCP clients
│   │   └── config/       # MSAL auth config
│   ├── Dockerfile
│   └── .env.template
├── Branch Performance/   # Copilot Studio agent
│   ├── agent.mcs.yml     # Agent definition
│   └── topics/           # System topics
├── MVP/
│   └── dataverse/        # PowerShell scripts for Dataverse setup
├── DEPLOY.md             # Azure deployment guide
└── README.md             # This file
```

## Quick Start

### Prerequisites

- Node.js 20+
- Azure subscription
- Power Platform environment with Dataverse
- Copilot Studio access

### Local Development

**MCP Server:**

```bash
cd mcp-server
cp .env.template .env
# Edit .env with your values
npm install
npm start
```

**Web App:**

```bash
cd webapp
cp .env.template .env
# Edit .env with your values
npm install
npm run dev
```

### Deploy to Azure

See [DEPLOY.md](DEPLOY.md) for full deployment instructions.

## Sample Queries

Try these with the Copilot Studio agent:

```
What products are available?
```

```
How do I calculate points for a loan?
```

```
Show sales summary
```

```
What bonuses can I get?
```

## Technology Stack

- **MCP Server**: Node.js, Express, @modelcontextprotocol/sdk
- **Web App**: React 18, Vite, Fluent UI 9, MSAL React
- **Infrastructure**: Azure Container Apps, Azure Container Registry
- **Data**: Microsoft Dataverse
- **AI**: Microsoft Copilot Studio with MCP actions

## Configuration

### Environment Variables

**MCP Server** (`.env`):

| Variable | Description |
|----------|-------------|
| MCP_API_KEY | API key for authentication |
| DATAVERSE_URL | Dataverse environment URL |
| DATAVERSE_CLIENT_ID | App registration client ID |
| DATAVERSE_CLIENT_SECRET | App registration secret |
| DATAVERSE_TENANT_ID | Azure tenant ID |

**Web App** (`.env`):

| Variable | Description |
|----------|-------------|
| VITE_AZURE_CLIENT_ID | App registration client ID |
| VITE_AZURE_TENANT_ID | Azure tenant ID |
| VITE_DATAVERSE_URL | Dataverse environment URL |
| VITE_MCP_URL | MCP server URL |
| VITE_MCP_API_KEY | MCP API key |

## Security

- MCP endpoints require API key authentication
- Web app uses MSAL with PKCE flow (no implicit grant)
- Dataverse uses OAuth 2.0 client credentials
- No secrets in code - all configuration via environment variables

## License

MIT

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## Support

For issues and questions, open a GitHub issue.

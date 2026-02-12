# Branch Sales Web App

React web application for managing branch sales and viewing product scoring rules.

## Features

- **Sales List**: View all sales with status badges
- **New Sale**: Create sales with live MCP point calculation
- **Product Rules**: View and edit product scoring rules
- **Authentication**: Azure AD login via MSAL

## Technology Stack

- React 18
- TypeScript
- Vite
- Fluent UI 9
- MSAL React (Azure AD authentication)

## Setup

```bash
# Copy and configure environment
cp .env.example .env
# Edit .env with your values

# Install dependencies
npm install

# Start development server
npm run dev
```

## Environment Variables

| Variable | Description |
|----------|-------------|
| VITE_AZURE_CLIENT_ID | Azure App Registration client ID |
| VITE_AZURE_TENANT_ID | Azure tenant ID |
| VITE_REDIRECT_URI | OAuth redirect URI |
| VITE_DATAVERSE_URL | Dataverse environment URL |
| VITE_MCP_URL | MCP server URL |
| VITE_MCP_API_KEY | MCP API key |

## Build

```bash
npm run build
```

Output will be in the `dist/` folder.

## Docker

```bash
docker build -t branch-sales-webapp .
docker run -p 80:80 branch-sales-webapp
```

## Deploy to Azure

See [../DEPLOY.md](../DEPLOY.md) for full Azure deployment instructions.

## App Registration Requirements

1. **Platform**: Single-page application (SPA)
2. **Redirect URIs**: 
   - `http://localhost:5173` (development)
   - Your production URL
3. **API Permissions**: Dynamics CRM `user_impersonation`
4. **Implicit Grant**: Not required (using PKCE)

## Project Structure

```
src/
├── components/
│   ├── Header.tsx       # App header with sign in/out
│   ├── SalesList.tsx    # Sales list with actions
│   ├── SaleForm.tsx     # New sale form
│   └── ProductRules.tsx # Product rules editor
├── services/
│   ├── dataverseService.ts  # Dataverse API client
│   └── mcpService.ts        # MCP calculation client
├── config/
│   └── authConfig.ts    # MSAL configuration
├── App.tsx              # Main app component
└── main.tsx             # Entry point
```

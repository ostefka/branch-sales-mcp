import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import express from "express";
import crypto from "crypto";
import { z } from "zod";

// ============================================================================
// CONFIGURATION
// ============================================================================

const PORT = process.env.PORT || 8080;

// API Key for authentication - REQUIRED for production
const API_KEY = process.env.MCP_API_KEY;

// Dataverse configuration
const DATAVERSE_URL = process.env.DATAVERSE_URL;
const DATAVERSE_CLIENT_ID = process.env.DATAVERSE_CLIENT_ID;
const DATAVERSE_CLIENT_SECRET = process.env.DATAVERSE_CLIENT_SECRET;
const DATAVERSE_TENANT_ID = process.env.DATAVERSE_TENANT_ID;

// Cache TTL for product rules (5 minutes)
const RULES_CACHE_TTL = 5 * 60 * 1000;

if (!API_KEY) {
  console.warn("⚠️  WARNING: MCP_API_KEY not set - server is NOT secured!");
}

if (!DATAVERSE_CLIENT_ID || !DATAVERSE_CLIENT_SECRET || !DATAVERSE_TENANT_ID) {
  console.warn("⚠️  WARNING: Dataverse credentials not fully configured!");
}

// ============================================================================
// REFERRAL MULTIPLIERS (Static - these rarely change)
// ============================================================================

const REFERRAL_MULTIPLIERS = {
  direct: 1.0,
  branch: 0.5,
  cc: 1.0,
  partner: 0.5,
  mobile: 0.5,
  online: 0.5,
};

// ============================================================================
// DATAVERSE CLIENT
// ============================================================================

let dataverseToken = null;
let tokenExpiry = 0;

async function getDataverseToken() {
  if (dataverseToken && Date.now() < tokenExpiry - 300000) {
    return dataverseToken;
  }

  console.log("[Dataverse] Acquiring new access token...");

  const tokenUrl = `https://login.microsoftonline.com/${DATAVERSE_TENANT_ID}/oauth2/v2.0/token`;
  const params = new URLSearchParams({
    client_id: DATAVERSE_CLIENT_ID,
    client_secret: DATAVERSE_CLIENT_SECRET,
    scope: `${DATAVERSE_URL}/.default`,
    grant_type: "client_credentials",
  });

  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to get Dataverse token: ${error}`);
  }

  const data = await response.json();
  dataverseToken = data.access_token;
  tokenExpiry = Date.now() + data.expires_in * 1000;

  console.log("[Dataverse] Token acquired successfully");
  return dataverseToken;
}

async function callDataverse(endpoint, method = "GET", body = null) {
  const token = await getDataverseToken();
  const url = `${DATAVERSE_URL}/api/data/v9.2/${endpoint}`;

  console.log(`[Dataverse] ${method} ${endpoint}`);

  const options = {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "OData-MaxVersion": "4.0",
      "OData-Version": "4.0",
      Accept: "application/json",
      Prefer: "return=representation",
    },
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(url, options);

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Dataverse API error ${response.status}: ${error}`);
  }

  if (response.status === 204) {
    return { success: true };
  }

  return response.json();
}

// ============================================================================
// PRODUCT RULES CACHE (Fetched from Dataverse)
// ============================================================================

let productRulesCache = null;
let productRulesCacheExpiry = 0;

async function getProductRules() {
  // Return cached rules if still valid
  if (productRulesCache && Date.now() < productRulesCacheExpiry) {
    return productRulesCache;
  }

  console.log("[Rules] Fetching product rules from Dataverse...");

  try {
    const result = await callDataverse(
      "cr_productcatalogs?$filter=cr_active eq true&$orderby=cr_category,cr_productname"
    );

    const rules = {};
    for (const product of result.value || []) {
      rules[product.cr_productcode] = {
        name: product.cr_productname,
        category: product.cr_category,
        basePoints: product.cr_basepoints || 0,
        crmBonus: product.cr_crmbonuspoints || 0,
        ptrBonus: product.cr_ptrbonuspoints || 0,
        amountBased: product.cr_isamountbased || false,
        amountDivisor: product.cr_amountthreshold || null,
        pointsPerUnit: product.cr_pointsperamount || null,
        maxPoints: product.cr_maxpoints || null,
        onlineEducationMultiplier: product.cr_onlineeducationmultiplier || null,
        referralSplit: product.cr_referralsplit || 0.5,
        tieredPoints: product.cr_tierrulesjson ? JSON.parse(product.cr_tierrulesjson) : null,
        notes: product.cr_notes || "",
      };
    }

    productRulesCache = rules;
    productRulesCacheExpiry = Date.now() + RULES_CACHE_TTL;

    console.log(`[Rules] Cached ${Object.keys(rules).length} product rules`);
    return rules;
  } catch (error) {
    console.error("[Rules] Failed to fetch rules:", error.message);
    // Return empty rules if Dataverse is unavailable
    if (productRulesCache) {
      console.log("[Rules] Using stale cache");
      return productRulesCache;
    }
    return {};
  }
}

// Force refresh of rules cache
function invalidateRulesCache() {
  productRulesCache = null;
  productRulesCacheExpiry = 0;
  console.log("[Rules] Cache invalidated");
}

// ============================================================================
// POINTS CALCULATION ENGINE
// ============================================================================

function calculatePoints(rule, productCode, options = {}) {
  const {
    crmUsed = false,
    ptrUsed = false,
    referralType = "direct",
    amount = 0,
    onlineEducation = false,
  } = options;

  if (!rule) {
    return {
      success: false,
      error: `Unknown product code: ${productCode}`,
    };
  }

  const steps = [];
  let basePoints = rule.basePoints;
  let bonusPoints = 0;

  // Step 1: Base points
  steps.push({
    step: "Base points",
    value: basePoints,
    reason: `Base points for ${rule.name}`,
  });

  // Step 2: Amount-based calculation (for funds, insurance, home savings)
  if (rule.amountBased && amount > 0) {
    if (rule.tieredPoints) {
      // Tiered points (e.g., Home Savings)
      const tier = rule.tieredPoints.find((t) => amount >= t.min && amount <= t.max);
      if (tier) {
        basePoints = tier.points;
        steps.push({
          step: "Tiered calculation",
          value: basePoints,
          reason: `Amount ${amount} falls in ${tier.min}-${tier.max} range`,
        });
      }
    } else if (rule.amountDivisor) {
      // Per-amount unit calculation (e.g., Funds, Insurance)
      const units = Math.floor(amount / rule.amountDivisor);
      const pointsPerUnit = rule.pointsPerUnit || rule.ptrBonus || 0;
      let calculatedPoints = units * pointsPerUnit;

      // Apply max cap if exists
      if (rule.maxPoints && calculatedPoints > rule.maxPoints) {
        steps.push({
          step: "Amount-based calculation",
          value: calculatedPoints,
          reason: `floor(${amount} / ${rule.amountDivisor}) × ${pointsPerUnit} = ${calculatedPoints} (before cap)`,
        });
        calculatedPoints = rule.maxPoints;
        steps.push({
          step: "Max cap applied",
          value: calculatedPoints,
          reason: `Capped at maximum ${rule.maxPoints} points`,
        });
      } else {
        steps.push({
          step: "Amount-based calculation",
          value: calculatedPoints,
          reason: `floor(${amount} / ${rule.amountDivisor}) × ${pointsPerUnit} = ${calculatedPoints}`,
        });
      }

      basePoints += calculatedPoints;
    }
  }

  // Step 3: CRM Bonus
  if (crmUsed && rule.crmBonus > 0) {
    bonusPoints += rule.crmBonus;
    steps.push({
      step: "CRM Bonus",
      value: rule.crmBonus,
      reason: "CRM was used for this sale",
    });
  }

  // Step 4: PTR Bonus (only for non-amount-based products)
  if (ptrUsed && rule.ptrBonus > 0 && !rule.amountBased) {
    bonusPoints += rule.ptrBonus;
    steps.push({
      step: "PTR Bonus",
      value: rule.ptrBonus,
      reason: "PTR/Financial Planning was used",
    });
  }

  // Step 5: Online Education multiplier
  let subtotal = basePoints + bonusPoints;
  if (onlineEducation && rule.onlineEducationMultiplier) {
    const beforeMultiplier = subtotal;
    subtotal = Math.floor(subtotal * rule.onlineEducationMultiplier);
    steps.push({
      step: "Online Education multiplier",
      value: subtotal,
      reason: `${beforeMultiplier} × ${rule.onlineEducationMultiplier} = ${subtotal}`,
    });
  }

  // Step 6: Referral adjustment
  const referralMultiplier = REFERRAL_MULTIPLIERS[referralType] || 1.0;
  let finalPoints = subtotal;

  if (referralMultiplier !== 1.0) {
    finalPoints = Math.floor(subtotal * referralMultiplier);
    steps.push({
      step: "Referral adjustment",
      value: finalPoints,
      reason: `${referralType} referral: ${subtotal} × ${referralMultiplier} = ${finalPoints}`,
    });
  }

  return {
    success: true,
    productCode,
    productName: rule.name,
    category: rule.category,
    basePoints,
    bonusPoints,
    totalPoints: finalPoints,
    steps,
    inputs: {
      crmUsed,
      ptrUsed,
      referralType,
      amount,
      onlineEducation,
    },
  };
}

// ============================================================================
// MCP SERVER FACTORY
// ============================================================================

function createMcpServer() {
  const mcpServer = new McpServer({
    name: "Branch Sales Points Calculator",
    version: "1.0.0",
  });

  // --------------------------------------------------------------------------
  // TOOL: Calculate Points
  // --------------------------------------------------------------------------
  mcpServer.tool(
    "calculate_points",
    "Calculate points for a product sale. Provide the product code and optional modifiers.",
    {
      productCode: z.string().describe("Product code (e.g., LOAN_PERSONAL, FUND_PREMIUM). Use list_products to see available codes."),
      crmUsed: z.boolean().optional().describe("Was CRM used for this sale?"),
      ptrUsed: z.boolean().optional().describe("Was PTR/Financial Planning used?"),
      referralType: z.string().optional().describe("Referral type: direct, branch, cc, partner, mobile, online"),
      amount: z.number().optional().describe("Sale amount (for investment/insurance products)"),
      onlineEducation: z.boolean().optional().describe("Was Online Education questionnaire completed same day?"),
    },
    async ({ productCode, crmUsed, ptrUsed, referralType, amount, onlineEducation }) => {
      console.log(`[Tool] calculate_points called: ${productCode}`);

      const rules = await getProductRules();
      const rule = rules[productCode.toUpperCase()];

      const result = calculatePoints(rule, productCode.toUpperCase(), {
        crmUsed: crmUsed || false,
        ptrUsed: ptrUsed || false,
        referralType: referralType || "direct",
        amount: amount || 0,
        onlineEducation: onlineEducation || false,
      });

      if (!result.success) {
        return {
          content: [{ type: "text", text: `Error: ${result.error}` }],
        };
      }

      // Format nice output
      const stepsText = result.steps
        .map((s) => `- ${s.step}: ${s.value} (${s.reason})`)
        .join("\n");

      const output = `
**${result.productName}** (${result.productCode})

**Calculation Steps:**
${stepsText}

**Total Points: ${result.totalPoints}**
      `.trim();

      return {
        content: [{ type: "text", text: output }],
      };
    }
  );

  // --------------------------------------------------------------------------
  // TOOL: List Products
  // --------------------------------------------------------------------------
  mcpServer.tool(
    "list_products",
    "List all available products with their scoring rules from Dataverse.",
    {},
    async () => {
      console.log("[Tool] list_products called");

      const rules = await getProductRules();
      const products = Object.entries(rules).map(([code, rule]) => ({
        code,
        name: rule.name,
        category: rule.category,
        basePoints: rule.basePoints,
        crmBonus: rule.crmBonus,
        ptrBonus: rule.ptrBonus,
        amountBased: rule.amountBased,
      }));

      if (products.length === 0) {
        return {
          content: [{ type: "text", text: "No products found. Please check that the Product Catalog table in Dataverse has active products." }],
        };
      }

      return {
        content: [{ type: "text", text: JSON.stringify(products, null, 2) }],
      };
    }
  );

  // --------------------------------------------------------------------------
  // TOOL: Get Product Rules
  // --------------------------------------------------------------------------
  mcpServer.tool(
    "get_product_rules",
    "Get detailed scoring rules for a specific product from Dataverse.",
    {
      productCode: z.string().describe("Product code to get rules for"),
    },
    async ({ productCode }) => {
      console.log(`[Tool] get_product_rules called: ${productCode}`);

      const rules = await getProductRules();
      const rule = rules[productCode.toUpperCase()];

      if (!rule) {
        return {
          content: [{ type: "text", text: `Unknown product code: ${productCode}. Use list_products to see available codes.` }],
        };
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              { code: productCode.toUpperCase(), ...rule },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // --------------------------------------------------------------------------
  // TOOL: Record Sale (writes to Dataverse)
  // --------------------------------------------------------------------------
  mcpServer.tool(
    "record_sale",
    "Record a product sale in Dataverse with calculated points.",
    {
      productCode: z.string().describe("Product code"),
      sellerName: z.string().describe("Name of the seller"),
      branchId: z.string().optional().describe("Branch identifier"),
      crmUsed: z.boolean().optional(),
      ptrUsed: z.boolean().optional(),
      referralType: z.string().optional(),
      amount: z.number().optional(),
    },
    async ({ productCode, sellerName, branchId, crmUsed, ptrUsed, referralType, amount }) => {
      console.log(`[Tool] record_sale called: ${productCode} by ${sellerName}`);

      // Get rules and calculate points
      const rules = await getProductRules();
      const rule = rules[productCode.toUpperCase()];

      const calc = calculatePoints(rule, productCode.toUpperCase(), {
        crmUsed: crmUsed || false,
        ptrUsed: ptrUsed || false,
        referralType: referralType || "direct",
        amount: amount || 0,
      });

      if (!calc.success) {
        return {
          content: [{ type: "text", text: `Error: ${calc.error}` }],
        };
      }

      try {
        // Create sale entry in Dataverse
        const saleRecord = {
          cr_productcode: productCode.toUpperCase(),
          cr_productname: calc.productName,
          cr_sellername: sellerName,
          cr_branchid: branchId || null,
          cr_crmused: crmUsed || false,
          cr_ptrused: ptrUsed || false,
          cr_referraltype: referralType || "direct",
          cr_saleamount: amount || 0,
          cr_basepoints: calc.basePoints,
          cr_bonuspoints: calc.bonusPoints,
          cr_totalpoints: calc.totalPoints,
          cr_saledate: new Date().toISOString(),
        };

        await callDataverse("cr_saleentries", "POST", saleRecord);

        return {
          content: [
            {
              type: "text",
              text: `Sale recorded successfully!\n\nProduct: ${calc.productName}\nSeller: ${sellerName}\nPoints: ${calc.totalPoints}`,
            },
          ],
        };
      } catch (error) {
        return {
          content: [{ type: "text", text: `Error recording sale: ${error.message}` }],
        };
      }
    }
  );

  // --------------------------------------------------------------------------
  // TOOL: Get Sales Summary
  // --------------------------------------------------------------------------
  mcpServer.tool(
    "get_sales_summary",
    "Get a summary of sales with points calculated using current rules from Dataverse.",
    {
      sellerName: z.string().optional().describe("Filter by seller name"),
      branchId: z.string().optional().describe("Filter by branch ID"),
    },
    async ({ sellerName, branchId }) => {
      console.log(`[Tool] get_sales_summary called`);

      try {
        // Fetch current rules
        const rules = await getProductRules();

        // Fetch sales with all fields needed for calculation
        let query = "cr_saleentries?$select=cr_saleentryid,cr_productcode,cr_productname,cr_sellername,cr_branchid,cr_totalpoints,cr_saledate,cr_crmused,cr_referraltype,cr_saleamount&$orderby=cr_saledate desc";
        const filters = [];

        if (sellerName) {
          filters.push(`contains(cr_sellername,'${sellerName}')`);
        }
        if (branchId) {
          filters.push(`cr_branchid eq '${branchId}'`);
        }

        if (filters.length > 0) {
          query += `&$filter=${filters.join(" and ")}`;
        }

        const result = await callDataverse(query);
        const sales = result.value || [];

        // Calculate points on-the-fly using current rules
        let totalCalculatedPoints = 0;
        const salesWithCalculation = sales.map((sale) => {
          const rule = rules[sale.cr_productcode];
          const calc = calculatePoints(rule, sale.cr_productcode, {
            crmUsed: sale.cr_crmused || false,
            referralType: sale.cr_referraltype || "direct",
            amount: sale.cr_saleamount || 0,
          });

          const calculatedPoints = calc.success ? calc.totalPoints : 0;
          totalCalculatedPoints += calculatedPoints;

          return {
            ...sale,
            calculatedPoints, // Points based on current rules
            storedPoints: sale.cr_totalpoints || 0, // Original stored points
          };
        });

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  totalSales: sales.length,
                  totalCalculatedPoints, // Sum of recalculated points
                  sales: salesWithCalculation.slice(0, 20), // Limit to 20 most recent
                },
                null,
                2
              ),
            },
          ],
        };
      } catch (error) {
        return {
          content: [{ type: "text", text: `Error: ${error.message}` }],
        };
      }
    }
  );

  // --------------------------------------------------------------------------
  // TOOL: Refresh Rules Cache
  // --------------------------------------------------------------------------
  mcpServer.tool(
    "refresh_rules",
    "Force refresh of product rules cache from Dataverse. Use after updating rules in Dataverse.",
    {},
    async () => {
      console.log("[Tool] refresh_rules called");
      invalidateRulesCache();
      const rules = await getProductRules();
      return {
        content: [
          {
            type: "text",
            text: `Rules cache refreshed. Loaded ${Object.keys(rules).length} products.`,
          },
        ],
      };
    }
  );

  // --------------------------------------------------------------------------
  // RESOURCE: Referral Rules Reference
  // --------------------------------------------------------------------------
  mcpServer.resource(
    "referral-rules",
    "branch://rules/referral",
    {
      description: "Referral channel multipliers reference",
      mimeType: "text/markdown",
    },
    async () => ({
      contents: [
        {
          uri: "branch://rules/referral",
          mimeType: "text/markdown",
          text: `# Referral Channel Multipliers

These multipliers are applied to points based on how the sale was referred:

| Channel | Multiplier | Description |
|---------|------------|-------------|
| Direct  | 100%       | Direct sale by advisor |
| Branch  | 50%        | Referral between branches |
| CC      | 100%       | Call center referral |
| Partner | 50%        | Partner channel |
| Mobile  | 50%        | Mobile banker referral |
| Online  | 50%        | Online channel |

The multiplier is applied after all bonuses are calculated.
`,
        },
      ],
    })
  );

  return mcpServer;
}

// ============================================================================
// EXPRESS SERVER
// ============================================================================

const app = express();

function validateApiKey(req, res, next) {
  if (!API_KEY) {
    return next();
  }

  const providedKey =
    req.headers["x-api-key"] ||
    req.headers["authorization"]?.replace("Bearer ", "") ||
    req.query.api_key;

  if (!providedKey) {
    console.log(`[Auth] Rejected - No API key provided from ${req.ip}`);
    return res.status(401).json({
      error: "Unauthorized",
      message: "API key required",
    });
  }

  if (providedKey !== API_KEY) {
    console.log(`[Auth] Rejected - Invalid API key from ${req.ip}`);
    return res.status(403).json({
      error: "Forbidden",
      message: "Invalid API key",
    });
  }

  next();
}

// Health check
app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    timestamp: new Date().toISOString(),
    secured: !!API_KEY,
    dataverseConfigured: !!(DATAVERSE_CLIENT_ID && DATAVERSE_CLIENT_SECRET),
  });
});

// Test Dataverse connectivity
app.get("/test-dataverse", validateApiKey, async (req, res) => {
  try {
    const startTime = Date.now();
    await getDataverseToken();
    const duration = Date.now() - startTime;

    res.json({
      success: true,
      message: "Successfully connected to Dataverse",
      duration: `${duration}ms`,
      endpoint: DATAVERSE_URL,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to connect to Dataverse",
      error: error.message,
    });
  }
});

// Test rules fetch
app.get("/test-rules", validateApiKey, async (req, res) => {
  try {
    const startTime = Date.now();
    const rules = await getProductRules();
    const duration = Date.now() - startTime;

    res.json({
      success: true,
      productCount: Object.keys(rules).length,
      products: Object.keys(rules),
      duration: `${duration}ms`,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// MCP Transport
const streamableTransports = new Map();

app.post("/mcp", validateApiKey, express.json(), async (req, res) => {
  const sessionId = req.headers["mcp-session-id"];

  console.log(`[MCP] POST /mcp (session: ${sessionId || "new"}, method: ${req.body?.method || "unknown"})`);

  try {
    if (sessionId && streamableTransports.has(sessionId)) {
      const transport = streamableTransports.get(sessionId);
      await transport.handleRequest(req, res, req.body);
      return;
    }

    if (!sessionId && isInitializeRequest(req.body)) {
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => crypto.randomUUID(),
        onsessioninitialized: (newSessionId) => {
          console.log(`[MCP] Session initialized: ${newSessionId}`);
          streamableTransports.set(newSessionId, transport);
        },
      });

      transport.onclose = () => {
        const sid = transport.sessionId;
        if (sid && streamableTransports.has(sid)) {
          console.log(`[MCP] Session closed: ${sid}`);
          streamableTransports.delete(sid);
        }
      };

      const mcpServer = createMcpServer();
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res, req.body);
      return;
    }

    res.status(400).json({
      jsonrpc: "2.0",
      error: { code: -32000, message: "Bad Request: No valid session ID" },
      id: null,
    });
  } catch (error) {
    console.error("[MCP] Error:", error);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: { code: -32603, message: "Internal server error" },
        id: null,
      });
    }
  }
});

app.get("/mcp", validateApiKey, async (req, res) => {
  const sessionId = req.headers["mcp-session-id"];
  if (!sessionId || !streamableTransports.has(sessionId)) {
    res.status(400).json({ error: "Invalid session" });
    return;
  }
  const transport = streamableTransports.get(sessionId);
  await transport.handleRequest(req, res);
});

app.delete("/mcp", validateApiKey, async (req, res) => {
  const sessionId = req.headers["mcp-session-id"];
  if (!sessionId || !streamableTransports.has(sessionId)) {
    res.status(400).json({ error: "Invalid session" });
    return;
  }
  const transport = streamableTransports.get(sessionId);
  await transport.handleRequest(req, res);
});

// Info endpoint
app.get("/", (req, res) => {
  res.json({
    name: "Branch Sales MCP Server",
    version: "1.0.0",
    description: "MCP Server for Branch Sales Points Calculation - reads rules from Dataverse",
    endpoints: {
      mcp: "/mcp",
      health: "/health",
      testDataverse: "/test-dataverse",
      testRules: "/test-rules",
    },
    tools: [
      "calculate_points - Calculate points for a sale",
      "list_products - List all products from Dataverse",
      "get_product_rules - Get rules for a product",
      "record_sale - Record a sale in Dataverse",
      "get_sales_summary - Get sales summary",
      "refresh_rules - Refresh rules cache from Dataverse",
    ],
  });
});

// Start server
app.listen(PORT, "0.0.0.0", () => {
  const dataverseDisplay = DATAVERSE_URL ? DATAVERSE_URL.substring(0, 35) + "..." : "NOT CONFIGURED";
  console.log(`
╔═══════════════════════════════════════════════════════════════╗
║         BRANCH SALES MCP SERVER - RUNNING                      ║
╠═══════════════════════════════════════════════════════════════╣
║  URL: http://0.0.0.0:${PORT}                                       ║
║  MCP Endpoint: POST /mcp                                       ║
║  Security: ${API_KEY ? "API KEY REQUIRED ✓" : "⚠️  NOT SECURED"}                               ║
║  Dataverse: ${dataverseDisplay.padEnd(35)}                    ║
║  Rules: Fetched from Dataverse (cached 5 min)                  ║
║  Tools: 6                                                      ║
╚═══════════════════════════════════════════════════════════════╝
  `);
});

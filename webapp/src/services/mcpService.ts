const MCP_URL = import.meta.env.VITE_MCP_URL || "";
const MCP_API_KEY = import.meta.env.VITE_MCP_API_KEY || "";

export interface CalculationResult {
  success: boolean;
  productCode: string;
  productName: string;
  category: number;
  basePoints: number;
  bonusPoints: number;
  totalPoints: number;
  steps: Array<{
    step: string;
    value: number;
    reason: string;
  }>;
  inputs: {
    crmUsed: boolean;
    ptrUsed: boolean;
    referralType: string;
    amount: number;
    onlineEducation: boolean;
  };
  error?: string;
}

export async function calculatePoints(
  productCode: string,
  options: {
    crmUsed?: boolean;
    ptrUsed?: boolean;
    referralType?: string;
    amount?: number;
    onlineEducation?: boolean;
  } = {}
): Promise<CalculationResult> {
  const params = new URLSearchParams({
    product: productCode,
    crm: String(options.crmUsed || false),
    ptr: String(options.ptrUsed || false),
    referral: options.referralType || "direct",
    amount: String(options.amount || 0),
  });

  const response = await fetch(`${MCP_URL}/test-calculate?${params}`, {
    headers: {
      "x-api-key": MCP_API_KEY,
    },
  });

  if (!response.ok) {
    throw new Error(`MCP calculation failed: ${response.status}`);
  }

  return response.json();
}

export async function listProducts(): Promise<Array<{
  code: string;
  name: string;
  category: number;
  basePoints: number;
  crmBonus: number;
  ptrBonus: number;
  amountBased: boolean;
}>> {
  const response = await fetch(`${MCP_URL}/`, {
    headers: {
      "x-api-key": MCP_API_KEY,
    },
  });

  if (!response.ok) {
    throw new Error(`MCP list products failed: ${response.status}`);
  }

  return response.json();
}

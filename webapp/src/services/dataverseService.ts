import { IPublicClientApplication } from "@azure/msal-browser";
import { dataverseScopes } from "../config/authConfig";

const DATAVERSE_URL = import.meta.env.VITE_DATAVERSE_URL || "";

// Types
export interface SaleEntry {
  cr_saleentryid?: string;
  cr_saletitle: string;
  cr_productcode: string;
  cr_productname?: string;
  cr_sellername?: string;
  cr_branchid?: string;
  cr_productcategory: number;
  cr_saleamount?: number;
  cr_monthlydeposit?: number;
  cr_crmused: boolean;
  cr_ptrused: boolean;
  cr_referraltype?: string;
  cr_status: number;
  cr_saledate: string;
  cr_basepoints?: number;
  cr_bonuspoints?: number;
  cr_totalpoints?: number;
  cr_calculationdetails?: string;
  createdon?: string;
  modifiedon?: string;
}

export interface ProductCatalog {
  cr_productcatalogid?: string;
  cr_productname: string;
  cr_productcode: string;
  cr_category: number;
  cr_basepoints: number;
  cr_crmbonuspoints: number;
  cr_ptrbonuspoints: number;
  cr_isamountbased: boolean;
  cr_pointsperamount?: number;
  cr_amountthreshold?: number;
  cr_maxpoints?: number;
  cr_istiered: boolean;
  cr_tierrulesjson?: string;
  cr_referralsplit?: number;
  cr_onlineeducationmultiplier?: number;
  cr_active: boolean;
  cr_notes?: string;
}

// Token handling
async function getAccessToken(msalInstance: IPublicClientApplication): Promise<string> {
  const accounts = msalInstance.getAllAccounts();
  if (accounts.length === 0) {
    throw new Error("No accounts found. Please sign in.");
  }

  try {
    const response = await msalInstance.acquireTokenSilent({
      ...dataverseScopes,
      account: accounts[0],
    });
    return response.accessToken;
  } catch {
    const response = await msalInstance.acquireTokenPopup(dataverseScopes);
    return response.accessToken;
  }
}

async function fetchDataverse(
  msalInstance: IPublicClientApplication,
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> {
  const token = await getAccessToken(msalInstance);
  
  const response = await fetch(`${DATAVERSE_URL}/api/data/v9.2/${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "OData-MaxVersion": "4.0",
      "OData-Version": "4.0",
      Accept: "application/json",
      Prefer: "return=representation",
      ...options.headers,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Dataverse API error: ${response.status} - ${errorText}`);
  }

  return response;
}

// Sale Entry operations
export async function getSales(
  msalInstance: IPublicClientApplication
): Promise<SaleEntry[]> {
  const response = await fetchDataverse(
    msalInstance,
    "cr_saleentries?$orderby=createdon desc"
  );
  const data = await response.json();
  return data.value;
}

export async function getSale(
  msalInstance: IPublicClientApplication,
  saleId: string
): Promise<SaleEntry> {
  const response = await fetchDataverse(
    msalInstance,
    `cr_saleentries(${saleId})`
  );
  return response.json();
}

export async function createSale(
  msalInstance: IPublicClientApplication,
  sale: Omit<SaleEntry, "cr_saleentryid" | "createdon" | "modifiedon">
): Promise<SaleEntry> {
  const response = await fetchDataverse(msalInstance, "cr_saleentries", {
    method: "POST",
    body: JSON.stringify(sale),
  });
  return response.json();
}

export async function updateSale(
  msalInstance: IPublicClientApplication,
  saleId: string,
  updates: Partial<SaleEntry>
): Promise<void> {
  await fetchDataverse(msalInstance, `cr_saleentries(${saleId})`, {
    method: "PATCH",
    body: JSON.stringify(updates),
  });
}

export async function deleteSale(
  msalInstance: IPublicClientApplication,
  saleId: string
): Promise<void> {
  await fetchDataverse(msalInstance, `cr_saleentries(${saleId})`, {
    method: "DELETE",
  });
}

// Product Catalog operations
export async function getProducts(
  msalInstance: IPublicClientApplication
): Promise<ProductCatalog[]> {
  const response = await fetchDataverse(
    msalInstance,
    "cr_productcatalogs?$filter=cr_active eq true&$orderby=cr_category,cr_productname"
  );
  const data = await response.json();
  return data.value;
}

export async function getProduct(
  msalInstance: IPublicClientApplication,
  productId: string
): Promise<ProductCatalog> {
  const response = await fetchDataverse(
    msalInstance,
    `cr_productcatalogs(${productId})`
  );
  return response.json();
}

export async function updateProduct(
  msalInstance: IPublicClientApplication,
  productId: string,
  updates: Partial<ProductCatalog>
): Promise<void> {
  await fetchDataverse(msalInstance, `cr_productcatalogs(${productId})`, {
    method: "PATCH",
    body: JSON.stringify(updates),
  });
}

// Lookups
export const CATEGORIES = [
  { value: 100, label: "Consumer Loans" },
  { value: 200, label: "Loan Protection" },
  { value: 300, label: "Investment Products" },
  { value: 400, label: "Deposit Products" },
  { value: 500, label: "Insurance" },
  { value: 600, label: "Group Member Products" },
];

export const SALE_STATUS = [
  { value: 1, label: "Draft", color: "warning" },
  { value: 2, label: "Submitted", color: "informative" },
  { value: 3, label: "Approved", color: "success" },
  { value: 4, label: "Rejected", color: "danger" },
];

export const REFERRAL_TYPES = [
  { value: "direct", label: "Direct Sale" },
  { value: "branch", label: "Branch Referral (50%)" },
  { value: "cc", label: "CC Referral (100%)" },
  { value: "mobile", label: "Mobile Banker (50%)" },
  { value: "partner", label: "Partner (50%)" },
  { value: "online", label: "Online (50%)" },
];

export function getCategoryLabel(value: number): string {
  return CATEGORIES.find(c => c.value === value)?.label || "Unknown";
}

export function getStatusLabel(value: number): string {
  return SALE_STATUS.find(s => s.value === value)?.label || "Unknown";
}

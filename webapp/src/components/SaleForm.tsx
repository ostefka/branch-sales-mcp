import React, { useState, useEffect } from "react";
import { useMsal } from "@azure/msal-react";
import {
  makeStyles,
  tokens,
  Card,
  CardHeader,
  Button,
  Input,
  Label,
  Dropdown,
  Option,
  Switch,
  Spinner,
  Text,
} from "@fluentui/react-components";
import { Save24Regular } from "@fluentui/react-icons";
import {
  createSale,
  getProducts,
  ProductCatalog,
  CATEGORIES,
  REFERRAL_TYPES,
} from "../services/dataverseService";
import { calculatePoints, CalculationResult } from "../services/mcpService";

const useStyles = makeStyles({
  form: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalL,
    padding: tokens.spacingHorizontalL,
  },
  row: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: tokens.spacingHorizontalL,
  },
  field: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalS,
  },
  switches: {
    display: "flex",
    gap: tokens.spacingHorizontalXL,
  },
  calculation: {
    backgroundColor: tokens.colorNeutralBackground3,
    padding: tokens.spacingHorizontalL,
    borderRadius: tokens.borderRadiusMedium,
  },
  calcResult: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalS,
  },
  calcSteps: {
    fontSize: tokens.fontSizeBase200,
    color: tokens.colorNeutralForeground2,
  },
  totalPoints: {
    fontSize: tokens.fontSizeBase600,
    fontWeight: tokens.fontWeightBold,
    color: tokens.colorBrandForeground1,
  },
  actions: {
    display: "flex",
    justifyContent: "flex-end",
    gap: tokens.spacingHorizontalM,
  },
});

interface SaleFormProps {
  onSaleCreated: () => void;
}

export const SaleForm: React.FC<SaleFormProps> = ({ onSaleCreated }) => {
  const styles = useStyles();
  const { instance } = useMsal();

  const [products, setProducts] = useState<ProductCatalog[]>([]);
  const [loading, setLoading] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [calcResult, setCalcResult] = useState<CalculationResult | null>(null);

  // Form state
  const [productCode, setProductCode] = useState("");
  const [sellerName, setSellerName] = useState("");
  const [branchId, setBranchId] = useState("");
  const [saleDate, setSaleDate] = useState(new Date().toISOString().split("T")[0]);
  const [amount, setAmount] = useState("");
  const [crmUsed, setCrmUsed] = useState(false);
  const [ptrUsed, setPtrUsed] = useState(false);
  const [referralType, setReferralType] = useState("direct");

  useEffect(() => {
    loadProducts();
  }, []);

  const loadProducts = async () => {
    try {
      const data = await getProducts(instance);
      setProducts(data);
    } catch (err) {
      console.error("Failed to load products:", err);
    }
  };

  const handleCalculate = async () => {
    if (!productCode) return;

    setCalculating(true);
    try {
      const result = await calculatePoints(productCode, {
        crmUsed,
        ptrUsed,
        referralType,
        amount: parseFloat(amount) || 0,
      });
      setCalcResult(result);
    } catch (err) {
      console.error("Calculation failed:", err);
      alert("Failed to calculate points");
    } finally {
      setCalculating(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productCode) {
      alert("Please select a product");
      return;
    }

    setLoading(true);
    try {
      const product = products.find(p => p.cr_productcode === productCode);
      
      await createSale(instance, {
        cr_saletitle: `${product?.cr_productname || productCode} - ${sellerName} - ${saleDate}`,
        cr_productcode: productCode,
        cr_productname: product?.cr_productname || productCode,
        cr_sellername: sellerName,
        cr_branchid: branchId,
        cr_productcategory: product?.cr_category || 100,
        cr_saleamount: parseFloat(amount) || 0,
        cr_crmused: crmUsed,
        cr_ptrused: ptrUsed,
        cr_referraltype: referralType,
        cr_status: 1, // Draft
        cr_saledate: saleDate,
        cr_basepoints: calcResult?.basePoints,
        cr_bonuspoints: calcResult?.bonusPoints,
        cr_totalpoints: calcResult?.totalPoints,
      });

      // Reset form
      setProductCode("");
      setSellerName("");
      setAmount("");
      setCrmUsed(false);
      setPtrUsed(false);
      setReferralType("direct");
      setCalcResult(null);

      onSaleCreated();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to create sale");
    } finally {
      setLoading(false);
    }
  };

  const selectedProduct = products.find(p => p.cr_productcode === productCode);

  return (
    <Card>
      <CardHeader header={<Text size={500} weight="semibold">New Sale Entry</Text>} />
      <form className={styles.form} onSubmit={handleSubmit}>
        <div className={styles.row}>
          <div className={styles.field}>
            <Label required>Product</Label>
            <Dropdown
              placeholder="Select product"
              value={selectedProduct?.cr_productname || ""}
              onOptionSelect={(_, data) => {
                setProductCode(data.optionValue as string);
                setCalcResult(null);
              }}
            >
              {CATEGORIES.map((cat) => (
                <React.Fragment key={cat.value}>
                  <Option disabled value={`cat-${cat.value}`}>
                    {cat.label}
                  </Option>
                  {products
                    .filter((p) => p.cr_category === cat.value)
                    .map((p) => (
                      <Option key={p.cr_productcode} value={p.cr_productcode}>
                        {p.cr_productname}
                      </Option>
                    ))}
                </React.Fragment>
              ))}
            </Dropdown>
          </div>

          <div className={styles.field}>
            <Label required>Sale Date</Label>
            <Input
              type="date"
              value={saleDate}
              onChange={(_, data) => setSaleDate(data.value)}
            />
          </div>
        </div>

        <div className={styles.row}>
          <div className={styles.field}>
            <Label>Seller Name</Label>
            <Input
              value={sellerName}
              onChange={(_, data) => setSellerName(data.value)}
              placeholder="e.g., Anna Kovács"
            />
          </div>

          <div className={styles.field}>
            <Label>Branch ID</Label>
            <Input
              value={branchId}
              onChange={(_, data) => setBranchId(data.value)}
              placeholder="e.g., BRANCH_001"
            />
          </div>
        </div>

        <div className={styles.row}>
          <div className={styles.field}>
            <Label>Amount (HUF)</Label>
            <Input
              type="number"
              value={amount}
              onChange={(_, data) => setAmount(data.value)}
              placeholder="Sale amount or monthly deposit"
            />
          </div>

          <div className={styles.field}>
            <Label>Referral Type</Label>
            <Dropdown
              value={REFERRAL_TYPES.find(r => r.value === referralType)?.label || ""}
              onOptionSelect={(_, data) => {
                setReferralType(data.optionValue as string);
                setCalcResult(null);
              }}
            >
              {REFERRAL_TYPES.map((r) => (
                <Option key={r.value} value={r.value}>
                  {r.label}
                </Option>
              ))}
            </Dropdown>
          </div>
        </div>

        <div className={styles.switches}>
          <Switch
            checked={crmUsed}
            onChange={(_, data) => {
              setCrmUsed(data.checked);
              setCalcResult(null);
            }}
            label="CRM Used"
          />
          <Switch
            checked={ptrUsed}
            onChange={(_, data) => {
              setPtrUsed(data.checked);
              setCalcResult(null);
            }}
            label="PTR/Financial Planning Used"
          />
        </div>

        {productCode && (
          <div className={styles.calculation}>
            <div className={styles.calcResult}>
              <Button onClick={handleCalculate} disabled={calculating}>
                {calculating ? <Spinner size="tiny" /> : "Calculate Points"}
              </Button>

              {calcResult && (
                <>
                  <div className={styles.calcSteps}>
                    {calcResult.steps.map((step, i) => (
                      <div key={i}>
                        • {step.step}: {step.value} ({step.reason})
                      </div>
                    ))}
                  </div>
                  <div className={styles.totalPoints}>
                    Total Points: {calcResult.totalPoints}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        <div className={styles.actions}>
          <Button
            appearance="primary"
            type="submit"
            icon={<Save24Regular />}
            disabled={loading || !productCode}
          >
            {loading ? <Spinner size="tiny" /> : "Save Sale"}
          </Button>
        </div>
      </form>
    </Card>
  );
};

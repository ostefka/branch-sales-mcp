import React, { useEffect, useState } from "react";
import { useMsal } from "@azure/msal-react";
import {
  makeStyles,
  tokens,
  Table,
  TableHeader,
  TableRow,
  TableHeaderCell,
  TableBody,
  TableCell,
  Button,
  Spinner,
  Card,
  CardHeader,
  Text,
  Badge,
  Input,
  Dialog,
  DialogSurface,
  DialogBody,
  DialogTitle,
  DialogContent,
  DialogActions,
} from "@fluentui/react-components";
import {
  Edit24Regular,
  ArrowSync24Regular,
  Save24Regular,
  Dismiss24Regular,
} from "@fluentui/react-icons";
import {
  ProductCatalog,
  getProducts,
  updateProduct,
  getCategoryLabel,
} from "../services/dataverseService";

const useStyles = makeStyles({
  container: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalL,
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },
  table: {
    width: "100%",
  },
  loading: {
    display: "flex",
    justifyContent: "center",
    padding: tokens.spacingVerticalXXL,
  },
  formField: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalS,
    marginBottom: tokens.spacingVerticalM,
  },
});

export const ProductRules: React.FC = () => {
  const styles = useStyles();
  const { instance } = useMsal();
  const [products, setProducts] = useState<ProductCatalog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editProduct, setEditProduct] = useState<ProductCatalog | null>(null);
  const [saving, setSaving] = useState(false);

  // Edit form state
  const [editBasePoints, setEditBasePoints] = useState("");
  const [editCrmBonus, setEditCrmBonus] = useState("");
  const [editPtrBonus, setEditPtrBonus] = useState("");
  const [editMaxPoints, setEditMaxPoints] = useState("");

  const loadProducts = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getProducts(instance);
      setProducts(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load products");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const handleEdit = (product: ProductCatalog) => {
    setEditProduct(product);
    setEditBasePoints(String(product.cr_basepoints || 0));
    setEditCrmBonus(String(product.cr_crmbonuspoints || 0));
    setEditPtrBonus(String(product.cr_ptrbonuspoints || 0));
    setEditMaxPoints(String(product.cr_maxpoints || ""));
  };

  const handleSave = async () => {
    if (!editProduct?.cr_productcatalogid) return;

    setSaving(true);
    try {
      await updateProduct(instance, editProduct.cr_productcatalogid, {
        cr_basepoints: parseInt(editBasePoints) || 0,
        cr_crmbonuspoints: parseInt(editCrmBonus) || 0,
        cr_ptrbonuspoints: parseInt(editPtrBonus) || 0,
        cr_maxpoints: editMaxPoints ? parseInt(editMaxPoints) : undefined,
      });
      setEditProduct(null);
      loadProducts();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className={styles.loading}>
        <Spinner label="Loading products..." />
      </div>
    );
  }

  if (error) {
    return (
      <Card>
        <CardHeader
          header={<Text color="danger">Error: {error}</Text>}
          action={
            <Button icon={<ArrowSync24Regular />} onClick={loadProducts}>
              Retry
            </Button>
          }
        />
      </Card>
    );
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <Text size={500} weight="semibold">
          Product Scoring Rules ({products.length})
        </Text>
        <Button icon={<ArrowSync24Regular />} onClick={loadProducts}>
          Refresh
        </Button>
      </div>

      <Table className={styles.table}>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>Product</TableHeaderCell>
            <TableHeaderCell>Code</TableHeaderCell>
            <TableHeaderCell>Category</TableHeaderCell>
            <TableHeaderCell>Base Pts</TableHeaderCell>
            <TableHeaderCell>CRM Bonus</TableHeaderCell>
            <TableHeaderCell>PTR Bonus</TableHeaderCell>
            <TableHeaderCell>Amount-Based</TableHeaderCell>
            <TableHeaderCell>Max Pts</TableHeaderCell>
            <TableHeaderCell>Actions</TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {products.map((product) => (
            <TableRow key={product.cr_productcatalogid}>
              <TableCell>
                <Text weight="semibold">{product.cr_productname}</Text>
              </TableCell>
              <TableCell>
                <Badge appearance="outline">{product.cr_productcode}</Badge>
              </TableCell>
              <TableCell>{getCategoryLabel(product.cr_category)}</TableCell>
              <TableCell>{product.cr_basepoints}</TableCell>
              <TableCell>{product.cr_crmbonuspoints || "-"}</TableCell>
              <TableCell>{product.cr_ptrbonuspoints || "-"}</TableCell>
              <TableCell>{product.cr_isamountbased ? "Yes" : "No"}</TableCell>
              <TableCell>{product.cr_maxpoints || "-"}</TableCell>
              <TableCell>
                <Button
                  icon={<Edit24Regular />}
                  size="small"
                  onClick={() => handleEdit(product)}
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {/* Edit Dialog */}
      <Dialog open={!!editProduct} onOpenChange={(_, data) => !data.open && setEditProduct(null)}>
        <DialogSurface>
          <DialogBody>
            <DialogTitle>Edit {editProduct?.cr_productname}</DialogTitle>
            <DialogContent>
              <div className={styles.formField}>
                <label>Base Points</label>
                <Input
                  type="number"
                  value={editBasePoints}
                  onChange={(_, data) => setEditBasePoints(data.value)}
                />
              </div>
              <div className={styles.formField}>
                <label>CRM Bonus Points</label>
                <Input
                  type="number"
                  value={editCrmBonus}
                  onChange={(_, data) => setEditCrmBonus(data.value)}
                />
              </div>
              <div className={styles.formField}>
                <label>PTR Bonus Points</label>
                <Input
                  type="number"
                  value={editPtrBonus}
                  onChange={(_, data) => setEditPtrBonus(data.value)}
                />
              </div>
              <div className={styles.formField}>
                <label>Max Points Cap</label>
                <Input
                  type="number"
                  value={editMaxPoints}
                  onChange={(_, data) => setEditMaxPoints(data.value)}
                  placeholder="Leave empty for no cap"
                />
              </div>
            </DialogContent>
            <DialogActions>
              <Button
                appearance="secondary"
                icon={<Dismiss24Regular />}
                onClick={() => setEditProduct(null)}
              >
                Cancel
              </Button>
              <Button
                appearance="primary"
                icon={<Save24Regular />}
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? <Spinner size="tiny" /> : "Save"}
              </Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </div>
  );
};

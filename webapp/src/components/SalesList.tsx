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
  Badge,
  Button,
  Spinner,
  Card,
  CardHeader,
  Text,
} from "@fluentui/react-components";
import {
  Eye24Regular,
  Delete24Regular,
  ArrowSync24Regular,
} from "@fluentui/react-icons";
import {
  SaleEntry,
  getSales,
  deleteSale,
  getCategoryLabel,
  getStatusLabel,
  SALE_STATUS,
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
  actions: {
    display: "flex",
    gap: tokens.spacingHorizontalS,
  },
  loading: {
    display: "flex",
    justifyContent: "center",
    padding: tokens.spacingVerticalXXL,
  },
});

interface SalesListProps {
  refreshTrigger: number;
  onViewSale: (sale: SaleEntry) => void;
}

export const SalesList: React.FC<SalesListProps> = ({ refreshTrigger, onViewSale }) => {
  const styles = useStyles();
  const { instance } = useMsal();
  const [sales, setSales] = useState<SaleEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSales = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getSales(instance);
      setSales(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sales");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSales();
  }, [refreshTrigger]);

  const handleDelete = async (saleId: string) => {
    if (!confirm("Delete this sale entry?")) return;
    try {
      await deleteSale(instance, saleId);
      loadSales();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Delete failed");
    }
  };

  const getStatusBadge = (status: number) => {
    const statusInfo = SALE_STATUS.find(s => s.value === status);
    const color = statusInfo?.color as "warning" | "informative" | "success" | "danger" | undefined;
    return <Badge color={color}>{getStatusLabel(status)}</Badge>;
  };

  if (loading) {
    return (
      <div className={styles.loading}>
        <Spinner label="Loading sales..." />
      </div>
    );
  }

  if (error) {
    return (
      <Card>
        <CardHeader
          header={<Text color="danger">Error: {error}</Text>}
          action={
            <Button icon={<ArrowSync24Regular />} onClick={loadSales}>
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
          Sales ({sales.length})
        </Text>
        <Button icon={<ArrowSync24Regular />} onClick={loadSales}>
          Refresh
        </Button>
      </div>

      <Table className={styles.table}>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>Date</TableHeaderCell>
            <TableHeaderCell>Product</TableHeaderCell>
            <TableHeaderCell>Category</TableHeaderCell>
            <TableHeaderCell>Seller</TableHeaderCell>
            <TableHeaderCell>Branch</TableHeaderCell>
            <TableHeaderCell>CRM</TableHeaderCell>
            <TableHeaderCell>Status</TableHeaderCell>
            <TableHeaderCell>Actions</TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sales.map((sale) => (
            <TableRow key={sale.cr_saleentryid}>
              <TableCell>
                {sale.cr_saledate
                  ? new Date(sale.cr_saledate).toLocaleDateString()
                  : "-"}
              </TableCell>
              <TableCell>
                <Text weight="semibold">{sale.cr_productname || sale.cr_productcode}</Text>
              </TableCell>
              <TableCell>{getCategoryLabel(sale.cr_productcategory)}</TableCell>
              <TableCell>{sale.cr_sellername || "-"}</TableCell>
              <TableCell>{sale.cr_branchid || "-"}</TableCell>
              <TableCell>{sale.cr_crmused ? "Yes" : "No"}</TableCell>
              <TableCell>{getStatusBadge(sale.cr_status)}</TableCell>
              <TableCell>
                <div className={styles.actions}>
                  <Button
                    icon={<Eye24Regular />}
                    size="small"
                    onClick={() => onViewSale(sale)}
                  />
                  <Button
                    icon={<Delete24Regular />}
                    size="small"
                    onClick={() => handleDelete(sale.cr_saleentryid!)}
                  />
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {sales.length === 0 && (
        <Card>
          <CardHeader header={<Text>No sales found. Add a new sale to get started.</Text>} />
        </Card>
      )}
    </div>
  );
};

import { useState } from "react";
import { useIsAuthenticated } from "@azure/msal-react";
import {
  FluentProvider,
  webLightTheme,
  makeStyles,
  tokens,
  Tab,
  TabList,
  Text,
  Card,
  CardHeader,
} from "@fluentui/react-components";
import {
  Add24Regular,
  List24Regular,
  Settings24Regular,
  Calculator24Regular,
} from "@fluentui/react-icons";
import { Header } from "./components/Header";
import { SalesList } from "./components/SalesList";
import { SaleForm } from "./components/SaleForm";
import { ProductRules } from "./components/ProductRules";
import { SaleEntry } from "./services/dataverseService";

const useStyles = makeStyles({
  app: {
    minHeight: "100vh",
    backgroundColor: tokens.colorNeutralBackground2,
  },
  main: {
    padding: tokens.spacingHorizontalXL,
    maxWidth: "1400px",
    margin: "0 auto",
  },
  tabs: {
    marginBottom: tokens.spacingVerticalL,
  },
  loginPrompt: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    minHeight: "60vh",
    gap: tokens.spacingVerticalL,
  },
  modal: {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1000,
  },
  modalContent: {
    backgroundColor: tokens.colorNeutralBackground1,
    borderRadius: tokens.borderRadiusLarge,
    maxWidth: "90vw",
    maxHeight: "90vh",
    overflow: "auto",
    minWidth: "600px",
  },
});

type TabValue = "sales" | "new-sale" | "rules";

function App() {
  const styles = useStyles();
  const isAuthenticated = useIsAuthenticated();
  const [selectedTab, setSelectedTab] = useState<TabValue>("sales");
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [_selectedSale, setSelectedSale] = useState<SaleEntry | null>(null);

  const handleSaleCreated = () => {
    setRefreshTrigger((prev) => prev + 1);
    setSelectedTab("sales");
  };

  const handleViewSale = (sale: SaleEntry) => {
    setSelectedSale(sale);
    // For now, just log - could open a detail modal
    console.log("View sale:", sale);
  };

  return (
    <FluentProvider theme={webLightTheme}>
      <div className={styles.app}>
        <Header />
        <main className={styles.main}>
          {isAuthenticated ? (
            <>
              <TabList
                className={styles.tabs}
                selectedValue={selectedTab}
                onTabSelect={(_, data) => setSelectedTab(data.value as TabValue)}
              >
                <Tab value="sales" icon={<List24Regular />}>
                  Sales
                </Tab>
                <Tab value="new-sale" icon={<Add24Regular />}>
                  New Sale
                </Tab>
                <Tab value="rules" icon={<Settings24Regular />}>
                  Product Rules
                </Tab>
              </TabList>

              {selectedTab === "sales" && (
                <SalesList
                  refreshTrigger={refreshTrigger}
                  onViewSale={handleViewSale}
                />
              )}

              {selectedTab === "new-sale" && (
                <SaleForm onSaleCreated={handleSaleCreated} />
              )}

              {selectedTab === "rules" && <ProductRules />}
            </>
          ) : (
            <Card className={styles.loginPrompt}>
              <CardHeader
                image={<Calculator24Regular style={{ fontSize: 48 }} />}
                header={<Text size={600} weight="semibold">Branch Sales Portal</Text>}
                description="Please sign in with your organizational account to continue"
              />
            </Card>
          )}
        </main>
      </div>
    </FluentProvider>
  );
}

export default App;

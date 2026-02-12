import React from "react";
import { useMsal, useIsAuthenticated } from "@azure/msal-react";
import {
  makeStyles,
  tokens,
  Button,
  Text,
  Avatar,
  Popover,
  PopoverTrigger,
  PopoverSurface,
} from "@fluentui/react-components";
import {
  SignOut24Regular,
  MoneyCalculator24Regular,
} from "@fluentui/react-icons";
import { loginRequest } from "../config/authConfig";

const useStyles = makeStyles({
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalXL}`,
    backgroundColor: tokens.colorBrandBackground,
    color: tokens.colorNeutralForegroundOnBrand,
    boxShadow: tokens.shadow4,
  },
  logo: {
    display: "flex",
    alignItems: "center",
    gap: tokens.spacingHorizontalM,
  },
  title: {
    color: tokens.colorNeutralForegroundOnBrand,
    margin: 0,
  },
  user: {
    display: "flex",
    alignItems: "center",
    gap: tokens.spacingHorizontalM,
  },
  userInfo: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
  },
  userName: {
    color: tokens.colorNeutralForegroundOnBrand,
    fontWeight: tokens.fontWeightSemibold,
  },
  userEmail: {
    color: tokens.colorNeutralForegroundOnBrand,
    opacity: 0.8,
    fontSize: tokens.fontSizeBase200,
  },
  popoverContent: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalM,
    padding: tokens.spacingVerticalS,
  },
});

export const Header: React.FC = () => {
  const styles = useStyles();
  const { instance, accounts } = useMsal();
  const isAuthenticated = useIsAuthenticated();

  const account = accounts[0];

  const handleLogin = async () => {
    try {
      const response = await instance.loginPopup(loginRequest);
      if (response.account) {
        instance.setActiveAccount(response.account);
      }
    } catch (error) {
      console.error("Login failed:", error);
    }
  };

  const handleLogout = () => {
    instance.logoutPopup().catch((error) => {
      console.error("Logout failed:", error);
    });
  };

  return (
    <header className={styles.header}>
      <div className={styles.logo}>
        <MoneyCalculator24Regular />
        <h1 className={styles.title}>Branch Sales Portal</h1>
      </div>

      <div className={styles.user}>
        {isAuthenticated && account ? (
          <>
            <div className={styles.userInfo}>
              <Text className={styles.userName}>{account.name}</Text>
              <Text className={styles.userEmail}>{account.username}</Text>
            </div>
            <Popover withArrow>
              <PopoverTrigger>
                <Avatar
                  name={account.name}
                  size={36}
                  style={{ cursor: "pointer" }}
                />
              </PopoverTrigger>
              <PopoverSurface>
                <div className={styles.popoverContent}>
                  <Text weight="semibold">{account.name}</Text>
                  <Text size={200}>{account.username}</Text>
                  <Button
                    appearance="secondary"
                    icon={<SignOut24Regular />}
                    onClick={handleLogout}
                  >
                    Sign Out
                  </Button>
                </div>
              </PopoverSurface>
            </Popover>
          </>
        ) : (
          <Button appearance="secondary" onClick={handleLogin}>
            Sign In
          </Button>
        )}
      </div>
    </header>
  );
};

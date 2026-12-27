import { useState } from "react";
import { View, StyleSheet, Pressable, type ViewStyle } from "react-native";
import { router } from "expo-router";
import { useTheme, useTreatment, withAlpha } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import { SansSerifText, SansSerifBoldText } from "@mrmeg/expo-ui/components/StyledText";
import { Button, ButtonIcon, ButtonText } from "@mrmeg/expo-ui/components/Button";
import { Switch } from "@mrmeg/expo-ui/components/Switch";
import { Badge, type BadgeTone } from "@mrmeg/expo-ui/components/Badge";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import {
  Item,
  ItemGroup,
  ItemContent,
  ItemTitle,
  ItemDescription,
  ItemActions,
} from "@mrmeg/expo-ui/components/Item";
import { Alert } from "@mrmeg/expo-ui/components/Alert";
import { Collapsible, CollapsibleContent } from "@mrmeg/expo-ui/components/Collapsible";
import { notify } from "@mrmeg/expo-ui/state";
import { useAuthStore } from "@/client/features/auth/stores/authStore";
import { useAuth } from "@/client/features/auth/hooks/useAuth";
import { isAuthError, type SocialAuthProviderName } from "@/client/features/auth/provider";
import { AuthGate } from "@/client/features/app";
import {
  ChangePasswordSheet,
  EditProfileSheet,
  useAccountCapabilities,
  useChangePassword,
  useHydrateProfile,
  useProfileStore,
} from "@/client/features/profile";
import Config from "@/client/config";
import {
  useBillingActions,
  useBillingSummary,
  isEntitled,
  type BillingProblem,
  type BillingSummary,
} from "@/client/features/billing";
import type { Theme } from "@mrmeg/expo-ui/constants";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { NativeHeaderScrollView } from "@/client/lib/navigation/nativeHeaderScroll";
import { PageHeading } from "@/client/features/navigation/PageHeading";
import { stackScreenOf } from "@/client/features/navigation/navDestinations";
import { tabScreenEdges, tabTitleFor, useTabHeaderTitle, useTabScrollProps } from "@/client/features/navigation/tabTitle";
import { isAuthEnabled } from "@/client/features/app/isAuthEnabled";
import { routeMetadata } from "@/client/lib/pageSeo";

export const generateMetadata = routeMetadata;

/**
 * Profile screen - displays user information and account settings.
 */
export default function ProfileRoute() {
  // Signed out, the gate shows the sign-in screen, which does not scroll under a header.
  const showsProfile = useAuthStore((s) => s.state) === "authenticated" || !isAuthEnabled();
  useTabHeaderTitle("profile", { scrollsUnderHeader: showsProfile });
  return (
    <AuthGate>
      <ProfileScreen />
    </AuthGate>
  );
}

function ProfileScreen() {
  const tabScrollProps = useTabScrollProps("profile");
  const { theme, getShadowStyle } = useTheme();
  const glassChrome = useTreatment("chrome") === "glass";
  const styles = themedStyles(theme);
  const { signOut } = useAuth();
  const { user, state: authState } = useAuthStore();
  const billingQuery = useBillingSummary();
  const billing = billingQuery.data;
  const entitled = billing ? isEntitled(billing) : false;
  const statusLabel = statusToLabel(billing?.status);
  const statusTone: BadgeTone = entitled ? "success" : billing?.status === "past_due" ? "warning" : "neutral";

  const billingActions = useBillingActions();
  const billingEnabled = Config.billingEnabled;
  const canManage = entitled || Boolean(billing?.customerId);
  const billingAction = !billingEnabled
    ? null
    : canManage
      ? ("manage" as const)
      : ("upgrade" as const);

  // Preferences persist in the profile store (device-local; the template ships
  // no profile API). Web reads persistence after mount so SSR and the first
  // client render agree.
  useHydrateProfile();
  const displayName = useProfileStore((s) => s.displayName);
  const publicProfile = useProfileStore((s) => s.publicProfile);
  const analytics = useProfileStore((s) => s.analytics);
  const emailNotifications = useProfileStore((s) => s.emailNotifications);
  const pushNotifications = useProfileStore((s) => s.pushNotifications);
  const marketingEmails = useProfileStore((s) => s.marketingEmails);
  const setPreference = useProfileStore((s) => s.setPreference);

  const { signInWithProvider, deleteAccount } = useAuth();
  const capabilities = useAccountCapabilities(user?.email);
  const changePassword = useChangePassword(user?.email);
  const [editOpen, setEditOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const isAuthenticated = authState === "authenticated";
  const fallbackName = user?.username || "Your profile";
  const headerName = displayName || fallbackName;
  const showDangerZone = isAuthenticated || capabilities.canDeleteAccount;

  const handleEditProfile = () => setEditOpen(true);

  const handleConnect = async (provider: SocialAuthProviderName) => {
    try {
      await signInWithProvider(provider);
    } catch (err) {
      notify({
        type: "error",
        messages: [
          isAuthError(err) && err.message
            ? err.message
            : `We couldn't start ${PROVIDER_LABELS[provider]} sign-in.`,
        ],
        duration: 3000,
      });
    }
  };

  const handleDeleteAccount = () => {
    Alert.show({
      title: "Delete account",
      message: "This action cannot be undone. Your account and its data will be permanently deleted.",
      buttons: [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteAccount();
              notify({ type: "success", messages: ["Account deleted"], duration: 2000 });
            } catch (err) {
              notify({
                type: "error",
                messages: [isAuthError(err) && err.message ? err.message : "We couldn't delete your account. Try again."],
                duration: 3000,
              });
            }
          },
        },
      ],
    });
  };

  const handleManageBilling = async () => {
    const result = await billingActions.startPortal();
    if (result.status === "failed" && result.problem) {
      notify({
        type: "error",
        messages: messagesForProblem(result.problem),
        duration: 4000,
      });
    }
  };

  const handleSignOut = async () => {
    Alert.show({
      title: "Sign out",
      message: "Are you sure you want to sign out?",
      buttons: [
        { text: "Cancel", style: "cancel" },
        {
          text: "Sign out",
          style: "destructive",
          onPress: async () => {
            try {
              await signOut();
              notify({
                type: "success",
                messages: ["Signed out successfully"],
                duration: 2000,
              });
            } catch {
              notify({
                type: "error",
                messages: ["Failed to sign out"],
                duration: 2000,
              });
            }
          },
        },
      ],
    });
  };

  return (
    <>
      {/* Keep the ScrollView as the screen's first native child — the native
          tab bar finds it via first-subview traversal to drive
          minimizeBehavior and scroll edge effects on iOS 26. `Screen scroll`
          renders its ScrollView as its root; on web the document scrolls. */}
      <Screen
        edges={tabScreenEdges("profile")}
        padded={false}
        scroll
        scrollComponent={NativeHeaderScrollView}
        testID="profile-screen"
        contentContainerStyle={styles.content}
        scrollProps={{ showsVerticalScrollIndicator: false, ...tabScrollProps }}
      >
        <View style={styles.column}>
          <PageHeading screen={stackScreenOf("profile")} title={tabTitleFor("profile")} style={styles.pageHeading} />
          {/* Profile Header: free-form, so it pads itself. The grouped rows below
            carry the screen's 16pt inset, so the scroll view adds none. */}
          <View style={styles.headerSection}>
            <Pressable
              onPress={handleEditProfile}
              accessibilityRole="button"
              accessibilityLabel="Edit profile"
              testID="profile-avatar"
            >
              <View
                style={[
                  styles.avatar,
                  glassChrome
                    ? ({ boxShadow: `0px 14px 120px -18px ${withAlpha(theme.colors.accent, 0.18)}` } as ViewStyle)
                    : getShadowStyle("soft"),
                ]}
              >
                <Icon name="user" color={theme.colors.primaryForeground} size={48} />
              </View>
            </Pressable>
            <SansSerifBoldText size="xl" style={[styles.name, !user?.email && styles.nameSpaced]}>
              {headerName}
            </SansSerifBoldText>
            {user?.email ? (
              <SansSerifText size="base" style={styles.email}>
                {user.email}
              </SansSerifText>
            ) : null}
            <Button
              preset="outline"
              size="sm"
              style={styles.editButton}
              onPress={handleEditProfile}
            >
              <ButtonIcon name="pencil" size={14} style={styles.editButtonIcon} />
              <ButtonText>Edit profile</ButtonText>
            </Button>
          </View>

          <AccountInfoSection
            theme={theme}
            userId={user?.userId}
            billing={billing}
            statusTone={statusTone}
            statusLabel={statusLabel}
            billingAction={billingAction}
            isCreatingPortal={billingActions.isCreatingPortal}
            onManageBilling={handleManageBilling}
            onUpgrade={handleUpgrade}
          />

          <View>
            <ItemGroup title="Account settings">
              {capabilities.canResetPassword && (
                <Item onPress={changePassword.start}>
                  <ItemContent>
                    <ItemTitle>Change password</ItemTitle>
                    <ItemDescription>We email a code to {user?.email}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Icon name="chevron-right" size={18} color={theme.colors.mutedForeground} />
                  </ItemActions>
                </Item>
              )}
              <Item onPress={() => setPrivacyOpen((open) => !open)}>
                <ItemContent>
                  <ItemTitle>Privacy settings</ItemTitle>
                </ItemContent>
                <ItemActions>
                  <Icon
                    name={privacyOpen ? "chevron-up" : "chevron-down"}
                    size={18}
                    color={theme.colors.mutedForeground}
                  />
                </ItemActions>
              </Item>
            </ItemGroup>
            <Collapsible open={privacyOpen} onOpenChange={setPrivacyOpen}>
              <CollapsibleContent>
                <ItemGroup testID="profile-privacy-settings">
                  <Item>
                    <ItemContent>
                      <ItemTitle>Public profile</ItemTitle>
                      <ItemDescription>Let others find your profile</ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <Switch
                        checked={publicProfile}
                        onCheckedChange={(value) => setPreference("publicProfile", value)}
                      />
                    </ItemActions>
                  </Item>
                  <Item>
                    <ItemContent>
                      <ItemTitle>Share analytics</ItemTitle>
                      <ItemDescription>Anonymous usage data helps improve the app</ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <Switch
                        checked={analytics}
                        onCheckedChange={(value) => setPreference("analytics", value)}
                      />
                    </ItemActions>
                  </Item>
                </ItemGroup>
              </CollapsibleContent>
            </Collapsible>
          </View>

          <ItemGroup title="Notifications">
            <Item>
              <ItemContent>
                <ItemTitle>Email notifications</ItemTitle>
              </ItemContent>
              <ItemActions>
                <Switch
                  checked={emailNotifications}
                  onCheckedChange={(value) => setPreference("emailNotifications", value)}
                />
              </ItemActions>
            </Item>
            <Item>
              <ItemContent>
                <ItemTitle>Push notifications</ItemTitle>
              </ItemContent>
              <ItemActions>
                <Switch
                  checked={pushNotifications}
                  onCheckedChange={(value) => setPreference("pushNotifications", value)}
                />
              </ItemActions>
            </Item>
            <Item>
              <ItemContent>
                <ItemTitle>Marketing emails</ItemTitle>
              </ItemContent>
              <ItemActions>
                <Switch
                  checked={marketingEmails}
                  onCheckedChange={(value) => setPreference("marketingEmails", value)}
                />
              </ItemActions>
            </Item>
          </ItemGroup>

          {capabilities.socialProviders.length > 0 && (
            <ItemGroup
              title="Connected accounts"
              footer="Signing in with a provider links it to this account."
            >
              {capabilities.socialProviders.map((provider) => {
                const label = PROVIDER_LABELS[provider];
                return (
                  <Item key={provider} onPress={() => handleConnect(provider)}>
                    <ItemContent>
                      <ItemTitle>{label}</ItemTitle>
                      <ItemDescription>Connect with {label} sign-in</ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <Icon name="link-horizontal" size={18} color={theme.colors.primary} />
                    </ItemActions>
                  </Item>
                );
              })}
            </ItemGroup>
          )}

          {showDangerZone && (
            <ItemGroup title="Danger zone">
              {isAuthenticated && (
                <Item onPress={handleSignOut}>
                  <Icon name="log-out" size={20} color={theme.colors.destructive} />
                  <ItemContent>
                    <ItemTitle style={styles.destructiveLabel}>Sign out</ItemTitle>
                  </ItemContent>
                </Item>
              )}
              {capabilities.canDeleteAccount && (
                <Item onPress={handleDeleteAccount}>
                  <Icon name="trash" size={20} color={theme.colors.destructive} />
                  <ItemContent>
                    <ItemTitle style={styles.destructiveLabel}>Delete account</ItemTitle>
                  </ItemContent>
                </Item>
              )}
            </ItemGroup>
          )}
        </View>
      </Screen>
      <EditProfileSheet
        open={editOpen}
        onOpenChange={setEditOpen}
        authEnabled={capabilities.authEnabled}
        fallbackName={fallbackName}
      />
      {capabilities.canResetPassword && user?.email ? (
        <ChangePasswordSheet flow={changePassword} email={user.email} />
      ) : null}
    </>
  );
}

/** Names of the federated providers the env can list. */
const PROVIDER_LABELS: Record<SocialAuthProviderName, string> = {
  google: "Google",
  apple: "Apple",
};

function AccountInfoSection({
  theme,
  userId,
  billing,
  statusTone,
  statusLabel,
  billingAction,
  isCreatingPortal,
  onManageBilling,
  onUpgrade,
}: {
  theme: Theme;
  userId?: string;
  billing?: BillingSummary;
  statusTone: BadgeTone;
  statusLabel: string;
  billingAction: "manage" | "upgrade" | null;
  isCreatingPortal: boolean;
  onManageBilling: () => void;
  onUpgrade: () => void;
}) {
  return (
    <ItemGroup title="Account info">
      <Item>
        <ItemContent>
          <ItemTitle>User ID</ItemTitle>
        </ItemContent>
        <ItemActions>
          <ItemDescription>{userId ? userId.slice(0, 8) + "…" : "—"}</ItemDescription>
        </ItemActions>
      </Item>
      <Item>
        <ItemContent>
          <ItemTitle>Plan</ItemTitle>
        </ItemContent>
        <ItemActions>
          <ItemDescription>{billing?.planLabel ?? "Free"}</ItemDescription>
        </ItemActions>
      </Item>
      <Item>
        <ItemContent>
          <ItemTitle>Renews</ItemTitle>
        </ItemContent>
        <ItemActions>
          <ItemDescription>
            {formatPeriodEnd(billing?.currentPeriodEnd, billing?.cancelAtPeriodEnd)}
          </ItemDescription>
        </ItemActions>
      </Item>
      <Item>
        <ItemContent>
          <ItemTitle>Status</ItemTitle>
        </ItemContent>
        <ItemActions>
          <Badge variant="tinted" tone={statusTone} text={statusLabel} />
        </ItemActions>
      </Item>
      {billing?.cancelAtPeriodEnd && (
        <Item>
          <Icon name="triangle-exclamation-point" size={20} color="foreground" />
          <ItemContent>
            <ItemDescription>
              Your plan is scheduled to end. Re-enable from Manage
              subscription to keep access.
            </ItemDescription>
          </ItemContent>
        </Item>
      )}
      {billing?.status === "past_due" && (
        <Item>
          <Icon name="triangle-exclamation-point" size={20} color="foreground" />
          <ItemContent>
            <ItemDescription>
              Your last payment failed. Update your payment method in Manage
              subscription.
            </ItemDescription>
          </ItemContent>
        </Item>
      )}
      {billingAction && (
        <Item
          onPress={billingAction === "manage" ? onManageBilling : onUpgrade}
          disabled={isCreatingPortal}
        >
          <ItemContent>
            <ItemTitle style={{ color: theme.colors.link }}>
              {billingAction === "manage"
                ? isCreatingPortal
                  ? "Opening…"
                  : "Manage subscription"
                : "Upgrade"}
            </ItemTitle>
          </ItemContent>
          <ItemActions>
            <Icon name="chevron-right" size={18} color={theme.colors.link} />
          </ItemActions>
        </Item>
      )}
    </ItemGroup>
  );
}

function handleUpgrade() {
  router.push("/(main)/(demos)/screen-pricing");
}

function statusToLabel(status: BillingSummary["status"] | undefined): string {
  switch (status) {
  case "trialing":
    return "Trial";
  case "active":
    return "Active";
  case "past_due":
    return "Past due";
  case "canceled":
    return "Canceled";
  case "incomplete":
    return "Incomplete";
  case "free":
  case undefined:
  default:
    return "Free";
  }
}

function formatPeriodEnd(
  iso: string | null | undefined,
  cancelAtPeriodEnd: boolean | undefined,
): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const formatted = date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return cancelAtPeriodEnd ? `Ends ${formatted}` : formatted;
}

// Wide screens cap and centre the column instead of boxing it.
const MAX_CONTENT_WIDTH = 640;

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      paddingTop: spacing.md,
      paddingBottom: spacing.xxl,
    },
    column: {
      width: "100%",
      maxWidth: MAX_CONTENT_WIDTH,
      alignSelf: "center",
      gap: spacing.sectionSpacing,
    },
    pageHeading: {
      marginHorizontal: spacing.screenPadding,
    },
    headerSection: {
      alignItems: "center",
      paddingHorizontal: spacing.screenPadding,
    },
    avatar: {
      width: 100,
      height: 100,
      borderRadius: spacing.radiusFull,
      backgroundColor: theme.colors.primary,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: spacing.md,
    },
    name: {
      color: theme.colors.foreground,
      marginBottom: spacing.xs,
    },
    nameSpaced: {
      marginBottom: spacing.md,
    },
    email: {
      color: theme.colors.mutedForeground,
      marginBottom: spacing.md,
    },
    // The header centres its children, but the button sizes to its label and
    // sits at the start; centre it with the name above it.
    editButton: {
      alignSelf: "center",
    },
    editButtonIcon: {
      marginRight: spacing.xs,
    },
    destructiveLabel: {
      color: theme.colors.destructive,
    },
  });

const themedStyles = createThemedStyles(createStyles);

function messagesForProblem(problem: BillingProblem): string[] {
  switch (problem.kind) {
  case "unauthorized":
    return ["Sign in to manage billing."];
  case "billing-disabled":
    return ["Billing isn't enabled in this environment."];
  case "no-customer":
    return ["You don't have a Stripe customer yet. Subscribe first."];
  case "billing-conflict":
    return ["Your account is linked to multiple Stripe customers. Contact support."];
  case "configuration-missing":
    return [problem.message || "Billing configuration is incomplete."];
  case "unknown-plan":
    return ["That plan isn't available right now."];
  case "bad-request":
    return [problem.message || "We couldn't process that request."];
  case "network-error":
    return ["Connection interrupted. Try again."];
  case "server-error":
  default:
    return [problem.message || "Something went wrong. Please try again."];
  }
}

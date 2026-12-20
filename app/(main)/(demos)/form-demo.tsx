import { useMemo, useState, useCallback } from "react";
import {
  View,
  StyleSheet,
  // eslint-disable-next-line expo-ui/no-raw-primitives -- moving this screen to the design-system KeyboardAvoidingView changes native keyboard handling and needs an on-device check first
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import {
  SansSerifText,
  SansSerifBoldText,
} from "@mrmeg/expo-ui/components/StyledText";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { TextInput } from "@mrmeg/expo-ui/components/TextInput";
import { Checkbox } from "@mrmeg/expo-ui/components/Checkbox";
import { notify } from "@mrmeg/expo-ui/state";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { NativeHeaderScrollView } from "@/client/lib/navigation/nativeHeaderScroll";
import {
  passwordStrength as computePasswordStrength,
  validateFormDemoField,
  type FormDemoValues,
} from "@/client/logic/forms/formDemo";

type FormData = FormDemoValues;

interface FormErrors {
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  agreeToTerms?: string;
}

/**
 * Form validation demo screen.
 * Demonstrates common form validation patterns.
 */
export default function FormDemoScreen() {
  const { theme } = useTheme();
  const styles = themedStyles(theme);

  // Form state
  const [formData, setFormData] = useState<FormData>({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    agreeToTerms: false,
  });

  // Error state
  const [errors, setErrors] = useState<FormErrors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Update field value
  const updateField = useCallback((field: keyof FormData, value: string | boolean) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  }, [errors]);

  // Validate single field
  const validateField = useCallback((field: keyof FormData): boolean => {
    const error = validateFormDemoField(field, formData);
    setErrors((prev) => ({ ...prev, [field]: error }));
    return !error;
  }, [formData]);

  // Mark field as touched (for showing errors after blur)
  const markFieldTouched = useCallback((field: keyof FormData) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    validateField(field);
  }, [validateField]);

  // Validate entire form
  const validateForm = useCallback((): boolean => {
    const fields: (keyof FormData)[] = ["name", "email", "password", "confirmPassword", "agreeToTerms"];
    let isValid = true;

    // Mark all fields as touched
    const allTouched: Record<string, boolean> = {};
    fields.forEach((field) => {
      allTouched[field] = true;
      if (!validateField(field)) {
        isValid = false;
      }
    });
    setTouched(allTouched);

    return isValid;
  }, [validateField]);

  // Handle form submission
  const handleSubmit = useCallback(async () => {
    if (!validateForm()) {
      notify.error("Fix the errors before submitting", { duration: 3000 });
      return;
    }

    setIsSubmitting(true);

    // Simulate API call
    await new Promise((resolve) => setTimeout(resolve, 1500));

    setIsSubmitting(false);

    // Show success notification
    notify.success("Form submitted", {
      messages: [`Welcome, ${formData.name}!`, "Your account has been created."],
      duration: 4000,
    });

    // Reset form
    setFormData({
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      agreeToTerms: false,
    });
    setErrors({});
    setTouched({});
  }, [validateForm, formData.name]);

  // Reset form
  const handleReset = useCallback(() => {
    setFormData({
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      agreeToTerms: false,
    });
    setErrors({});
    setTouched({});
  }, []);

  const passwordStrength = useMemo((): { label: string; color: string; width: `${number}%` } => {
    if (!formData.password) return { label: "", color: theme.colors.muted, width: "0%" };
    const strength = computePasswordStrength(formData.password);

    if (strength === "weak") return { label: "Weak", color: theme.colors.destructive, width: "25%" };
    if (strength === "fair") return { label: "Fair", color: theme.colors.warning, width: "50%" };
    if (strength === "good") return { label: "Good", color: theme.colors.primary, width: "75%" };
    return { label: "Strong", color: theme.colors.success, width: "100%" };
  }, [
    formData.password,
    theme.colors.destructive,
    theme.colors.muted,
    theme.colors.primary,
    theme.colors.success,
    theme.colors.warning,
  ]);

  // The scroll view runs to the bottom of the screen and pads its content by
  // the home-indicator inset (`edges={["bottom"]}`), so rows scroll under the
  // indicator. A safe-area wrapper around it would cut the page off above it.
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.keyboardView}
    >
      <Screen
        edges={["bottom"]}
        padded={false}
        scroll
        scrollComponent={NativeHeaderScrollView}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        scrollProps={{ showsVerticalScrollIndicator: false, keyboardShouldPersistTaps: "handled" }}
        testID="form-demo-scroll"
      >
        <FormDemoHeader styles={styles} />
        <ValidationForm
          styles={styles}
          formData={formData}
          errors={errors}
          touched={touched}
          passwordStrength={passwordStrength}
          isSubmitting={isSubmitting}
          onUpdateField={updateField}
          onBlur={markFieldTouched}
          onSubmit={handleSubmit}
          onReset={handleReset}
          onAgreeTouched={() =>
            setTouched((prev) => ({ ...prev, agreeToTerms: true }))
          }
        />
        <ValidationFeatures styles={styles} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

type FormDemoStyles = ReturnType<typeof createStyles>;

function FormDemoHeader({ styles }: { styles: FormDemoStyles }) {
  return (
    <View style={styles.header}>
      <SansSerifBoldText size="xl" style={styles.title}>
        Form validation demo
      </SansSerifBoldText>
      <SansSerifText size="base" style={styles.subtitle}>
        Demonstrates client-side validation patterns
      </SansSerifText>
    </View>
  );
}

function ValidationForm({
  styles,
  formData,
  errors,
  touched,
  passwordStrength,
  isSubmitting,
  onUpdateField,
  onBlur,
  onSubmit,
  onReset,
  onAgreeTouched,
}: {
  styles: FormDemoStyles;
  formData: FormData;
  errors: FormErrors;
  touched: Record<string, boolean>;
  passwordStrength: { label: string; color: string; width: `${number}%` };
  isSubmitting: boolean;
  onUpdateField: (field: keyof FormData, value: string | boolean) => void;
  onBlur: (field: keyof FormData) => void;
  onSubmit: () => void;
  onReset: () => void;
  onAgreeTouched: () => void;
}) {
  // No card around the form: the fields span the column on the screen's
  // 16pt gutter.
  return (
    <View>
      <View style={styles.field}>
        <TextInput
          label="Full name"
          placeholder="John Doe"
          value={formData.name}
          onChangeText={(value) => onUpdateField("name", value)}
          onBlur={() => onBlur("name")}
          autoCapitalize="words"
          autoComplete="name"
        />
        {touched.name && errors.name && (
          <SansSerifText size="sm" style={styles.errorText}>{errors.name}</SansSerifText>
        )}
      </View>

      <View style={styles.field}>
        <TextInput
          label="Email"
          placeholder="john@example.com"
          value={formData.email}
          onChangeText={(value) => onUpdateField("email", value)}
          onBlur={() => onBlur("email")}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
        />
        {touched.email && errors.email && (
          <SansSerifText size="sm" style={styles.errorText}>{errors.email}</SansSerifText>
        )}
      </View>

      <View style={styles.field}>
        <TextInput
          label="Password"
          placeholder="Enter a strong password"
          value={formData.password}
          onChangeText={(value) => onUpdateField("password", value)}
          onBlur={() => onBlur("password")}
          secureTextEntry
          autoComplete="new-password"
        />
        {!!formData.password && (
          <View style={styles.strengthContainer}>
            <View style={styles.strengthBar}>
              <View
                style={[
                  styles.strengthFill,
                  {
                    width: passwordStrength.width,
                    backgroundColor: passwordStrength.color,
                  },
                ]}
              />
            </View>
            <SansSerifText
              size="sm"
              fontWeight="medium"
              style={[styles.strengthLabel, { color: passwordStrength.color }]}
            >
              {passwordStrength.label}
            </SansSerifText>
          </View>
        )}
        {touched.password && errors.password && (
          <SansSerifText size="sm" style={styles.errorText}>{errors.password}</SansSerifText>
        )}
      </View>

      <View style={styles.field}>
        <TextInput
          label="Confirm password"
          placeholder="Re-enter your password"
          value={formData.confirmPassword}
          onChangeText={(value) => onUpdateField("confirmPassword", value)}
          onBlur={() => onBlur("confirmPassword")}
          secureTextEntry
          autoComplete="new-password"
        />
        {touched.confirmPassword && errors.confirmPassword && (
          <SansSerifText size="sm" style={styles.errorText}>
            {errors.confirmPassword}
          </SansSerifText>
        )}
      </View>

      {/* The Checkbox's own label: tapping the text toggles it, and it names
          the control for screen readers. */}
      <View style={styles.checkboxField}>
        <Checkbox
          label="I agree to the Terms of Service and Privacy Policy"
          checked={formData.agreeToTerms}
          error={Boolean(touched.agreeToTerms && errors.agreeToTerms)}
          onCheckedChange={(checked) => {
            onUpdateField("agreeToTerms", checked);
            onAgreeTouched();
          }}
        />
      </View>
      {touched.agreeToTerms && errors.agreeToTerms && (
        <SansSerifText size="sm" style={styles.errorText}>
          {errors.agreeToTerms}
        </SansSerifText>
      )}

      <View style={styles.buttonRow}>
        <Button preset="ghost" onPress={onReset} style={styles.resetButton}>
          <SansSerifText style={styles.resetButtonText}>Reset</SansSerifText>
        </Button>
        <Button
          preset="default"
          onPress={onSubmit}
          loading={isSubmitting}
          style={styles.submitButton}
        >
          <SansSerifBoldText style={styles.submitButtonText}>
            Create account
          </SansSerifBoldText>
        </Button>
      </View>
    </View>
  );
}

function ValidationFeatures({ styles }: { styles: FormDemoStyles }) {
  return (
    <View style={styles.infoSection}>
      <SansSerifBoldText size="lg" style={styles.infoTitle}>
        Validation features
      </SansSerifBoldText>
      <View style={styles.infoList}>
        <SansSerifText size="base" style={styles.infoItem}>
          • Real-time validation on blur
        </SansSerifText>
        <SansSerifText size="base" style={styles.infoItem}>
          • Password strength indicator
        </SansSerifText>
        <SansSerifText size="base" style={styles.infoItem}>
          • Password confirmation matching
        </SansSerifText>
        <SansSerifText size="base" style={styles.infoItem}>
          • Email format validation
        </SansSerifText>
        <SansSerifText size="base" style={styles.infoItem}>
          • Required field checking
        </SansSerifText>
        <SansSerifText size="base" style={styles.infoItem}>
          • Clear error messages
        </SansSerifText>
      </View>
    </View>
  );
}

// Wide screens cap and centre the column instead of boxing it.
const MAX_CONTENT_WIDTH = 640;

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    keyboardView: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    scroll: {
      flex: 1,
    },
    content: {
      width: "100%",
      maxWidth: MAX_CONTENT_WIDTH,
      alignSelf: "center",
      paddingHorizontal: spacing.screenPadding,
    },
    header: {
      paddingVertical: spacing.lg,
    },
    title: {
      color: theme.colors.foreground,
      marginBottom: spacing.xs,
    },
    subtitle: {
      color: theme.colors.mutedForeground,
    },
    field: {
      marginBottom: spacing.md,
    },
    errorText: {
      color: theme.colors.destructive,
      marginTop: spacing.xs,
    },
    strengthContainer: {
      flexDirection: "row",
      alignItems: "center",
      marginTop: spacing.xs,
      gap: spacing.sm,
    },
    strengthBar: {
      flex: 1,
      height: 4,
      backgroundColor: theme.colors.muted,
      borderRadius: spacing.radiusXs,
      overflow: "hidden",
    },
    strengthFill: {
      height: "100%",
      borderRadius: spacing.radiusXs,
    },
    strengthLabel: {
      minWidth: 50,
    },
    checkboxField: {
      marginTop: spacing.sm,
      marginBottom: spacing.xs,
    },
    // The row wraps: at a large text size the two labels are wider than the
    // screen together, so Create account takes its own line under Reset
    // instead of running off the edge. Each button starts at its label's
    // width and they share spare room one to two.
    buttonRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm,
      marginTop: spacing.lg,
    },
    resetButton: {
      flexGrow: 1,
    },
    resetButtonText: {
      color: theme.colors.mutedForeground,
    },
    submitButton: {
      flexGrow: 2,
    },
    submitButtonText: {
      color: theme.colors.primaryForeground,
    },
    infoSection: {
      paddingVertical: spacing.xl,
    },
    infoTitle: {
      color: theme.colors.foreground,
      marginBottom: spacing.md,
    },
    infoList: {
      gap: spacing.xs,
    },
    infoItem: {
      color: theme.colors.mutedForeground,
    },
  });

const themedStyles = createThemedStyles(createStyles);

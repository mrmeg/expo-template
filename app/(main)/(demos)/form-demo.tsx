import { useMemo, useState, useCallback } from "react";
import {
  View,
  StyleSheet,
  // eslint-disable-next-line expo-ui/no-raw-primitives -- moving this screen to the design-system KeyboardAvoidingView changes native keyboard handling and needs an on-device check first
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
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

// Form field types
interface FormData {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  agreeToTerms: boolean;
}

interface FormErrors {
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  agreeToTerms?: string;
}

// Validation rules
const validateEmail = (email: string): boolean => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

const validatePassword = (password: string): string[] => {
  const errors: string[] = [];
  if (password.length < 8) errors.push("At least 8 characters");
  if (!/[A-Z]/.test(password)) errors.push("One uppercase letter");
  if (!/[a-z]/.test(password)) errors.push("One lowercase letter");
  if (!/[0-9]/.test(password)) errors.push("One number");
  return errors;
};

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
    let error: string | undefined;

    switch (field) {
    case "name":
      if (!formData.name.trim()) {
        error = "Name is required";
      } else if (formData.name.trim().length < 2) {
        error = "Name must be at least 2 characters";
      }
      break;

    case "email":
      if (!formData.email.trim()) {
        error = "Email is required";
      } else if (!validateEmail(formData.email)) {
        error = "Please enter a valid email address";
      }
      break;

    case "password":
      if (!formData.password) {
        error = "Password is required";
      } else {
        const passwordErrors = validatePassword(formData.password);
        if (passwordErrors.length > 0) {
          error = `Password needs: ${passwordErrors.join(", ")}`;
        }
      }
      break;

    case "confirmPassword":
      if (!formData.confirmPassword) {
        error = "Please confirm your password";
      } else if (formData.password !== formData.confirmPassword) {
        error = "Passwords do not match";
      }
      break;

    case "agreeToTerms":
      if (!formData.agreeToTerms) {
        error = "You must agree to the terms";
      }
      break;
    }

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
    const errors = validatePassword(formData.password);
    const score = 4 - errors.length;

    if (score <= 1) return { label: "Weak", color: theme.colors.destructive, width: "25%" };
    if (score === 2) return { label: "Fair", color: theme.colors.warning, width: "50%" };
    if (score === 3) return { label: "Good", color: theme.colors.primary, width: "75%" };
    return { label: "Strong", color: theme.colors.success, width: "100%" };
  }, [
    formData.password,
    theme.colors.destructive,
    theme.colors.muted,
    theme.colors.primary,
    theme.colors.success,
    theme.colors.warning,
  ]);

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.keyboardView}
      >
        <Screen
          edges={[]}
          padded={false}
          scroll
          scrollComponent={NativeHeaderScrollView}
          style={styles.scroll}
          contentContainerStyle={styles.content}
          scrollProps={{ showsVerticalScrollIndicator: false, keyboardShouldPersistTaps: "handled" }}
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
    </SafeAreaView>
  );
}

type FormDemoStyles = ReturnType<typeof createStyles>;

function FormDemoHeader({ styles }: { styles: FormDemoStyles }) {
  return (
    <View style={styles.header}>
      <SansSerifBoldText size="xl" style={styles.title}>
        Form Validation Demo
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

      <View style={styles.checkboxField}>
        <Checkbox
          checked={formData.agreeToTerms}
          onCheckedChange={(checked) => {
            onUpdateField("agreeToTerms", checked);
            onAgreeTouched();
          }}
        />
        <SansSerifText size="base" style={styles.checkboxLabel}>
          I agree to the Terms of Service and Privacy Policy
        </SansSerifText>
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
            Create Account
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
        Validation Features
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
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    keyboardView: {
      flex: 1,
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
      flexDirection: "row",
      alignItems: "flex-start",
      gap: spacing.sm,
      marginTop: spacing.sm,
      marginBottom: spacing.xs,
    },
    checkboxLabel: {
      flex: 1,
      color: theme.colors.foreground,
    },
    buttonRow: {
      flexDirection: "row",
      gap: spacing.sm,
      marginTop: spacing.lg,
    },
    resetButton: {
      flex: 1,
    },
    resetButtonText: {
      color: theme.colors.mutedForeground,
    },
    submitButton: {
      flex: 2,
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

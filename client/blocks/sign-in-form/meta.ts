import type { BlockEntry } from "../types";

export const meta: BlockEntry = {
  id: "sign-in-form",
  label: "Sign-in form",
  description: "A piece of the product beside the form that opens it",
  category: "auth",
  recipe: ["Label", "TextInput", "Button", "Separator", "StyledText"],
  icon: "log-in",
  order: 60,
};

import React from "react";
import { useIsFocused, useRouter, type Href } from "expo-router";
import { SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { goBackOr } from "@/client/features/navigation/backBehavior";
import { DetailHeroScreen } from "./Screen";
import { SCREEN_TEMPLATES } from "../registry.generated";
import { BLOCKS } from "@/client/blocks/registry.generated";

// The subject is the template library itself, so every figure is read from the
// registries rather than typed in.
const TEMPLATE_COUNT = SCREEN_TEMPLATES.length;
const BLOCK_COUNT = BLOCKS.length;

const TEMPLATES_ROUTE = "/(main)/(demos)/templates" as Href;

export default function DetailHeroDemo() {
  const router = useRouter();
  const { theme } = useTheme();
  // "Browse templates" pushes a screen over this one: the hero lets go of the
  // status bar ink while it is covered.
  const focused = useIsFocused();

  return (
    <DetailHeroScreen
      title="Screen templates"
      subtitle="Whole screens you copy into an app"
      heroIcon="panels-top-left"
      onBack={() => goBackOr(router, TEMPLATES_ROUTE)}
      focused={focused}
      stats={[
        { value: String(TEMPLATE_COUNT), label: TEMPLATE_COUNT === 1 ? "Template" : "Templates" },
        { value: String(BLOCK_COUNT), label: BLOCK_COUNT === 1 ? "Block" : "Blocks" },
      ]}
      sections={[
        {
          title: "About",
          content: (
            <SansSerifText size="base" style={{ color: theme.colors.mutedForeground }}>
              Each template is one folder under client/templates. Copy the folder into
              your app, keep Screen.tsx, and replace the sample data in demo.tsx with
              your own. Blocks are smaller sections, one folder each under client/blocks.
            </SansSerifText>
          ),
        },
      ]}
      listTitle="In each template folder"
      listItems={[
        "Screen.tsx, the component you copy",
        "demo.tsx, the sample this route renders",
        "meta.ts, its entry in the gallery",
        "README.md, how to use it",
      ]}
      primaryAction={{
        label: "Browse templates",
        onPress: () => router.push(TEMPLATES_ROUTE),
      }}
    />
  );
}

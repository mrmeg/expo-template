import React from "react";
import { notify } from "@mrmeg/expo-ui/state";
import { FaqScreen, type FaqItem } from "./Screen";

const ITEMS: FaqItem[] = [
  {
    question: "Is there a free plan?",
    answer: "Yes. The free plan covers up to 3 projects with core features included, and needs no credit card.",
  },
  {
    question: "Can I cancel anytime?",
    answer: "You can cancel or downgrade your plan at any time from account settings. Changes take effect at the end of your current billing period.",
  },
  {
    question: "Do you offer a discount for annual billing?",
    answer: "Yes. Switching to annual billing saves 20% compared to paying monthly, applied automatically at checkout.",
  },
  {
    question: "What platforms are supported?",
    answer: "The app runs on iOS, Android, and web from a single codebase, sharing the same components and business logic.",
  },
  {
    question: "How do I migrate an existing project?",
    answer: "Follow the migration guide in the docs. It walks through a tiered assessment and a recommended order for adopting each piece.",
  },
  {
    question: "Where can I get support?",
    answer: "Use the contact button below, or reach out through the community channels linked in the docs footer.",
  },
];

export default function ScreenFaqDemo() {
  return (
    <FaqScreen
      title="Frequently asked questions"
      description="Everything you need to know before you get started."
      items={ITEMS}
      footerTitle="Still need help?"
      footerDescription="Send us your question and we'll reply by email."
      footerActionLabel="Contact support"
      onFooterAction={() => notify.info("You pressed Contact support")}
    />
  );
}

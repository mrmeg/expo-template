/**
 * `asChild` on the three panels, with the real primitives. Their `Slot` takes
 * exactly one element and draws nothing for anything else, so a second child
 * beside it, `null` included, makes the panel disappear.
 */
import React from "react";
import { render, screen } from "@testing-library/react-native";
import { Text, View } from "react-native";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "../Accordion";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../Collapsible";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../Tabs";

const cases: Array<[string, React.ReactElement]> = [
  [
    "TabsContent",
    <Tabs key="tabs" value="plan" onValueChange={() => {}}>
      <TabsList>
        <TabsTrigger value="plan">
          <Text>Plan</Text>
        </TabsTrigger>
      </TabsList>
      <TabsContent value="plan" asChild>
        <View testID="own">
          <Text>Monthly</Text>
        </View>
      </TabsContent>
    </Tabs>,
  ],
  [
    "AccordionContent",
    <Accordion key="accordion" type="single" collapsible defaultValue="plan">
      <AccordionItem value="plan">
        <AccordionTrigger>
          <Text>Plan</Text>
        </AccordionTrigger>
        <AccordionContent asChild>
          <Text>Monthly</Text>
        </AccordionContent>
      </AccordionItem>
    </Accordion>,
  ],
  [
    "CollapsibleContent",
    <Collapsible key="collapsible" defaultOpen>
      <CollapsibleTrigger>
        <Text>Plan</Text>
      </CollapsibleTrigger>
      <CollapsibleContent asChild>
        <Text>Monthly</Text>
      </CollapsibleContent>
    </Collapsible>,
  ],
];

it.each(cases)("%s draws its panel with `asChild`", async (_name, element) => {
  await render(element);
  expect(screen.getByText("Monthly")).toBeTruthy();
});

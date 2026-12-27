import React from "react";
import { notify } from "@mrmeg/expo-ui/state";
import { LanesToday } from "@/client/showcase/samplePool";
import { ProductScreen } from "./Screen";

export default function ScreenProductDemo() {
  return (
    <ProductScreen
      title="Harbour Baths"
      summary="A 25-metre public pool on Quay Street. Check which lanes are free and book one for today."
      action={{ label: "Book a lane", onPress: () => notify.info("You pressed Book a lane") }}
      // The live timetable, not a picture of one.
      product={<LanesToday />}
      facts={[
        { label: "Price", value: "£4.80 a swim, £2.40 under 16 (sample prices)" },
        { label: "Open", value: "06:30 to 21:00, every day" },
        { label: "Bring", value: "A £1 coin for the locker. Goggles and caps are at the desk." },
      ]}
    />
  );
}

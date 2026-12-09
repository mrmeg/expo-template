import React from "react";
import { TestimonialsScreen, type Testimonial } from "./Screen";

const TESTIMONIALS: Testimonial[] = [
  {
    quote: "A short quote fits on a few lines.",
    name: "Sample quote",
    role: "A customer",
  },
  {
    quote: "A longer quote wraps onto more lines, and every card in the row keeps the same height.",
    name: "Sample quote",
    role: "A customer",
  },
  {
    quote: "Replace these with what your own customers have said, with their permission.",
    name: "Sample quote",
    role: "A customer",
  },
];

export default function ScreenTestimonialsDemo() {
  return (
    <TestimonialsScreen
      title="What customers say"
      description="Sample quotes that show the layout. Replace them with real ones."
      testimonials={TESTIMONIALS}
    />
  );
}

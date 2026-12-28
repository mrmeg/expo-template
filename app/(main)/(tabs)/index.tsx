import ExploreScreen from "@/client/showcase/ExploreScreen";
import { routeMetadata } from "@/client/lib/pageSeo";

export const generateMetadata = routeMetadata;

export default function ExploreRoute() {
  return <ExploreScreen />;
}

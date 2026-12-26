// Both exports are declarations on purpose. `expo export`'s loader detection
// only recognizes a declared `loader`, and it only strips the screen from the
// loader bundle when `default` is declared too — specifier re-exports are
// skipped either way. See docs/server-guide.md → Data Loaders, guarded by
// server/__tests__/loaderExportShape.test.ts.
import { tasksLoader } from "@/client/features/tasks/loader";
import TasksScreen from "@/client/features/tasks/TasksScreen";
import { routeMetadata } from "@/client/lib/pageSeo";

export const loader = tasksLoader;
export const generateMetadata = routeMetadata;
export default TasksScreen;

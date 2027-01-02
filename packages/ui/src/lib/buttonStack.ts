import { createContext } from "react";

/**
 * True in a column of a dialog's buttons, where each `Button` is as wide as the
 * column. A context and not a prop: the button is often inside a `Dialog.Close`
 * or a component of the app. Internal (the exports map blocks it).
 */
export const ButtonStackContext = createContext(false);

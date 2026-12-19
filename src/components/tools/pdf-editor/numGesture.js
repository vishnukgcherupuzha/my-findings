import { createContext } from "react";
/** Lets a panel group each number-field gesture (scrub, hold, typing) into one undo step. */
export const NumGesture = createContext({ begin: () => {}, end: () => {} });

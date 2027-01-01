import { Platform } from "react-native";

export const usesNativeTabs = Platform.OS === "ios" && parseInt(String(Platform.Version), 10) >= 26;

export const PAGE_TRANSITION_MS = 180;
export const TAB_TRANSITION_MS = 130;

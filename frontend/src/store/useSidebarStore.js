import { create } from "zustand";

// Desktop (lg+): the sidebar can collapse to an icon rail; the choice is remembered per browser.
// Phones/tablets (< lg): the sidebar is an off-canvas drawer, closed by default.
const COLLAPSED_KEY = "lofitalk-sidebar-collapsed";

const readCollapsed = () => {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
};

export const DESKTOP_QUERY = "(min-width: 1024px)"; // Tailwind `lg`

export const useSidebarStore = create((set) => ({
  collapsed: readCollapsed(),
  mobileOpen: false,
  setCollapsed: (collapsed) => {
    try {
      localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0");
    } catch {
      // storage unavailable: the choice still applies for this session
    }
    set({ collapsed });
  },
  openMobile: () => set({ mobileOpen: true }),
  closeMobile: () => set({ mobileOpen: false }),
}));

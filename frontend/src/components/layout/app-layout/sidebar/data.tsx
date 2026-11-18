import {
  ArrowLeftRightIcon,
  BoltIcon,
  CheckCircleIcon,
  FolderIcon,
  LayoutGridIcon,
  PageIcon,
  PieChartIcon,
  SearchIcon,
  TaskIcon,
} from "@/icons";
import type { NavItem } from "./types";

/**
 * The only sidebar entries in Phase 0. Each item maps to one placeholder
 * page in `src/pages/app/`. Demo entries from the TailAdmin template
 * (Calendar, Profile, Forms, Tables, Charts, UI Elements, Auth, eCommerce)
 * were removed; the Blank page stays reachable directly at /blank.
 */
export const navItems: NavItem[] = [
  {
    icon: <LayoutGridIcon className="size-6" />,
    key: "home",
    path: "/",
  },
  {
    icon: <TaskIcon className="size-6" />,
    key: "myTasks",
    path: "/my-tasks",
  },
  {
    icon: <PageIcon className="size-6" />,
    key: "notes",
    path: "/notes",
  },
  {
    icon: <FolderIcon className="size-6" />,
    key: "files",
    path: "/files",
  },
  {
    icon: <SearchIcon className="size-6" />,
    key: "search",
    path: "/search",
  },
  {
    icon: <CheckCircleIcon className="size-6" />,
    key: "review",
    path: "/review",
  },
  {
    icon: <ArrowLeftRightIcon className="size-6" />,
    key: "handover",
    path: "/handover",
  },
  {
    icon: <PieChartIcon className="size-6" />,
    key: "overview",
    path: "/overview",
  },
  {
    icon: <BoltIcon className="size-6" />,
    key: "settings",
    path: "/settings",
  },
];

export const othersItems: NavItem[] = [];

export const supportItems: NavItem[] = [];

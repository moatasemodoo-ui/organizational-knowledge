import {
  ArrowLeftRightIcon,
  BellIcon,
  BoltIcon,
  CheckCircleIcon,
  DocIcon,
  FolderIcon,
  KeyIcon,
  LayerIcon,
  LayoutGridIcon,
  PageIcon,
  PieChartIcon,
  SearchIcon,
  TaskIcon,
  UsersIcon,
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
    icon: <LayoutGridIcon className="size-5" />,
    key: "home",
    path: "/",
  },
  {
    icon: <TaskIcon className="size-5" />,
    key: "myTasks",
    path: "/my-tasks",
  },
  {
    icon: <PageIcon className="size-5" />,
    key: "notes",
    path: "/notes",
  },
  {
    icon: <FolderIcon className="size-5" />,
    key: "files",
    path: "/files",
  },
  {
    icon: <SearchIcon className="size-5" />,
    key: "search",
    path: "/search",
  },
  {
    icon: <PageIcon className="size-5" />,
    key: "documents",
    path: "/documents",
  },
  {
    icon: <LayerIcon className="size-5" />,
    key: "projects",
    path: "/projects",
  },
  {
    icon: <CheckCircleIcon className="size-5" />,
    key: "review",
    path: "/review",
  },
  {
    icon: <ArrowLeftRightIcon className="size-5" />,
    key: "handover",
    path: "/handover",
    roles: ["system_administrator", "knowledge_manager"],
  },
  {
    icon: <PieChartIcon className="size-5" />,
    key: "overview",
    path: "/overview",
    roles: ["system_administrator", "knowledge_manager"],
  },
  {
    icon: <BellIcon className="size-5" />,
    key: "notifications",
    path: "/notifications",
  },
  {
    icon: <DocIcon className="size-5" />,
    key: "audit",
    path: "/admin/audit",
    roles: ["system_administrator", "knowledge_manager"],
  },
  {
    icon: <BoltIcon className="size-5" />,
    key: "settings",
    path: "/settings",
    roles: ["system_administrator"],
  },
  {
    icon: <UsersIcon className="size-5" />,
    key: "users",
    path: "/admin/users",
    roles: ["system_administrator"],
  },
  {
    icon: <LayerIcon className="size-5" />,
    key: "departments",
    path: "/admin/departments",
    roles: ["system_administrator", "knowledge_manager"],
  },
  {
    icon: <LayerIcon className="size-5" />,
    key: "templates",
    path: "/admin/templates",
  },
  {
    icon: <KeyIcon className="size-5" />,
    key: "resetRequests",
    path: "/admin/reset-requests",
    roles: ["system_administrator"],
  },
];

export const othersItems: NavItem[] = [];

export const supportItems: NavItem[] = [];

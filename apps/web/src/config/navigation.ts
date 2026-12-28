import {
  BarChart3,
  Boxes,
  CalendarCheck,
  CalendarDays,
  Building,
  Building2,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Layers,
  LayoutDashboard,
  PackageOpen,
  Palette,
  Settings,
  Tags,
  TriangleAlert,
  Truck,
  UserCog,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: `/${string}`;
  icon: LucideIcon;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export interface ModulePlaceholder extends NavItem {
  description: string;
}

/** Modules that do not exist yet. Each renders an empty state until it is built. */
export const modulePlaceholders = {
  rentals: {
    label: "Rentals",
    href: "/rentals",
    icon: ClipboardList,
    description: "Hand-overs and returns across every branch.",
  },
  reports: {
    label: "Reports",
    href: "/reports",
    icon: BarChart3,
    description: "Utilisation, revenue and operational reporting.",
  },
  settings: {
    label: "Settings",
    href: "/settings",
    icon: Settings,
    description: "Company profile, roles, permissions and preferences.",
  },
} satisfies Record<string, ModulePlaceholder>;

export type ModuleSlug = keyof typeof modulePlaceholders;

const inventory: NavItem[] = [
  { label: "Equipment", href: "/equipment", icon: Boxes },
  { label: "Categories", href: "/categories", icon: Tags },
  { label: "Stock Overview", href: "/stock", icon: Layers },
  { label: "Maintenance", href: "/maintenance", icon: Wrench },
];

const dashboard: NavItem = { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard };

export const navigation: NavSection[] = [
  {
    title: "Operations",
    items: [
      dashboard,
      { label: "Bookings", href: "/bookings", icon: CalendarCheck },
      { label: "Availability", href: "/calendar", icon: CalendarDays },
      { label: "Quotations", href: "/quotations", icon: FileText },
      { label: "Rental Orders", href: "/rental-orders", icon: ClipboardCheck },
      { label: "Dispatch", href: "/dispatches", icon: Truck },
      { label: "Returns", href: "/returns", icon: PackageOpen },
      { label: "Damage & Missing", href: "/damage", icon: TriangleAlert },
    ],
  },
  { title: "Contacts", items: [{ label: "Customers", href: "/customers", icon: Users }] },
  { title: "Inventory", items: inventory },
  {
    title: "Manage",
    items: [modulePlaceholders.reports],
  },
];

/** Pinned to the foot of the sidebar, apart from the sections above. */
export const settingsItem: NavItem = modulePlaceholders.settings;

/** Pages listed under Settings. */
export const settingsChildren: (NavItem & { description: string })[] = [
  {
    label: "Company Profile",
    href: "/settings/company",
    icon: Building,
    description: "Business details, contacts, address and categories",
  },
  {
    label: "Branches",
    href: "/settings/branches",
    icon: Building2,
    description: "Locations, their contacts and the default branch",
  },
  {
    label: "Staff & Roles",
    href: "/settings/staff",
    icon: UserCog,
    description: "Invitations, roles and branch assignments",
  },
  {
    label: "Documents",
    href: "/settings/documents",
    icon: FileText,
    description: "Tax, logo and terms on quotations and orders",
  },
  {
    label: "Appearance",
    href: "/settings/appearance",
    icon: Palette,
    description: "Color mode, accent color and interface preferences",
  },
];

export function findNavItem(pathname: string): NavItem | undefined {
  return [...navigation.flatMap((section) => section.items), settingsItem].find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
}

/** Titles for pages nested under a navigation item. */
export const childPageLabels: Record<string, string> = {
  ...Object.fromEntries(settingsChildren.map((item) => [item.href, item.label])),
};

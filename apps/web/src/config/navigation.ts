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

/** Only modules that exist are listed; placeholder routes stay reachable by address. */
export const navigation: NavSection[] = [
  { title: "Overview", items: [{ label: "Dashboard", href: "/dashboard", icon: LayoutDashboard }] },
  {
    title: "Inventory",
    items: [
      { label: "Equipment", href: "/equipment", icon: Boxes },
      { label: "Categories", href: "/categories", icon: Tags },
      { label: "Stock Overview", href: "/stock", icon: Layers },
      { label: "Maintenance", href: "/maintenance", icon: Wrench },
    ],
  },
  {
    title: "Rental Operations",
    items: [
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
  { title: "Administration", items: [...settingsChildren, modulePlaceholders.settings] },
];

/** The most specific item wins, so /settings/branches is not read as /settings. */
export function findNavItem(pathname: string): NavItem | undefined {
  return [
    ...navigation.flatMap((section) => section.items),
    modulePlaceholders.rentals,
    modulePlaceholders.reports,
  ]
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

export function findNavSection(href: string): NavSection | undefined {
  return navigation.find((section) => section.items.some((item) => item.href === href));
}

// Static sample data for the visual demo only. No business rules live here; delete this
// file when the dashboard is connected to real data.
import { Boxes, CircleCheck, ClipboardList, Undo2 } from "lucide-react";

export const kpis = [
  {
    label: "Total Equipment",
    value: "1,248",
    icon: Boxes,
    change: "+32",
    note: "added this month",
  },
  {
    label: "Active Rentals",
    value: "386",
    icon: ClipboardList,
    change: "+8.4%",
    note: "vs. last month",
  },
  {
    label: "Available Equipment",
    value: "792",
    icon: CircleCheck,
    change: "63%",
    note: "of total fleet",
  },
  { label: "Pending Returns", value: "27", icon: Undo2, change: "2", note: "past due date" },
];

export const monthlyRentals = [
  { month: "Jan", value: 214 },
  { month: "Feb", value: 231 },
  { month: "Mar", value: 268 },
  { month: "Apr", value: 259 },
  { month: "May", value: 297 },
  { month: "Jun", value: 334 },
  { month: "Jul", value: 352 },
  { month: "Aug", value: 341 },
  { month: "Sep", value: 367 },
  { month: "Oct", value: 372 },
  { month: "Nov", value: 356 },
  { month: "Dec", value: 386 },
];

export const categoryUtilization = [
  { name: "Earthmoving", rented: 88, total: 214 },
  { name: "Aerial platforms", rented: 71, total: 186 },
  { name: "Power & lighting", rented: 96, total: 312 },
  { name: "Compaction", rented: 52, total: 168 },
  { name: "Tools & accessories", rented: 79, total: 368 },
];

export type ReturnStatus = "overdue" | "today" | "upcoming";

export const upcomingReturns: {
  id: string;
  equipment: string;
  customer: string;
  branch: string;
  due: string;
  status: ReturnStatus;
}[] = [
  {
    id: "RN-2041",
    equipment: "Mini excavator 1.8 t",
    customer: "Northfield Builders",
    branch: "Central",
    due: "2 days ago",
    status: "overdue",
  },
  {
    id: "RN-2057",
    equipment: "Scissor lift 8 m",
    customer: "Brightline Electrical",
    branch: "Harbour",
    due: "Yesterday",
    status: "overdue",
  },
  {
    id: "RN-2063",
    equipment: "Diesel generator 60 kVA",
    customer: "Summit Events",
    branch: "Central",
    due: "Today, 17:00",
    status: "today",
  },
  {
    id: "RN-2070",
    equipment: "Plate compactor",
    customer: "Greenway Landscapes",
    branch: "Westgate",
    due: "Tomorrow",
    status: "upcoming",
  },
  {
    id: "RN-2074",
    equipment: "Tower light LED",
    customer: "Ironbridge Civil",
    branch: "Harbour",
    due: "In 3 days",
    status: "upcoming",
  },
];

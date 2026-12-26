// Static sample data for the visual demo only. No business rules live here; delete this
// file when the dashboard is connected to real data.
export const fleet = {
  total: 1248,
  addedThisMonth: 32,
  segments: [
    { key: "rented", label: "Active Rentals", value: 386, note: "+8.4% vs. last month" },
    { key: "available", label: "Available Equipment", value: 792, note: "63% of total fleet" },
    { key: "idle", label: "In maintenance", value: 70, note: "Not rentable today" },
  ],
} as const;

export const pendingReturns = { total: 27, overdue: 2 };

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

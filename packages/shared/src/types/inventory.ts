import type {
  MaintenanceStatus,
  MaintenanceType,
  MovementType,
  RatePeriod,
  TrackingType,
  UnitStatus,
} from "../schemas/inventory";

export interface CategorySummary {
  id: string;
  name: string;
  code: string;
  description: string | null;
  parentId: string | null;
  isActive: boolean;
  equipmentCount: number;
  createdAt: string;
}

export interface Quantities {
  total: number;
  available: number;
  rented: number;
  maintenance: number;
}

export interface BranchQuantities extends Quantities {
  branchId: string;
  branchName: string;
}

export interface EquipmentSummary extends Quantities {
  id: string;
  name: string;
  code: string;
  categoryId: string;
  categoryName: string;
  trackingType: TrackingType;
  description: string | null;
  brand: string | null;
  model: string | null;
  manufacturer: string | null;
  imageUrl: string | null;
  unitOfMeasure: string;
  /** Money is a decimal string, in the company's currency. */
  rentalRate: string | null;
  ratePeriod: RatePeriod | null;
  securityDeposit: string | null;
  replacementValue: string | null;
  purchaseCost: string | null;
  minStockLevel: number | null;
  lowStock: boolean;
  isActive: boolean;
  branches: BranchQuantities[];
}

export interface UnitDetail {
  id: string;
  equipmentId: string;
  assetNumber: string;
  serialNumber: string | null;
  branchId: string;
  branchName: string;
  purchaseDate: string | null;
  purchaseCost: string | null;
  status: UnitStatus;
  notes: string | null;
}

export interface MovementDetail {
  id: string;
  equipmentId: string;
  equipmentName: string;
  branchName: string;
  type: MovementType;
  quantity: number;
  balanceAfter: number;
  reason: string;
  notes: string | null;
  createdBy: string;
  createdAt: string;
}

export interface MaintenanceDetail {
  id: string;
  equipmentId: string;
  equipmentName: string;
  unitId: string | null;
  assetNumber: string | null;
  branchId: string;
  branchName: string;
  quantity: number;
  type: MaintenanceType;
  status: MaintenanceStatus;
  description: string;
  notes: string | null;
  reportedDate: string;
  startDate: string | null;
  completionDate: string | null;
  cost: string | null;
  createdBy: string;
}

export interface InventoryOverview {
  summary: Quantities & { types: number; lowStock: number };
  branches: BranchQuantities[];
  items: EquipmentSummary[];
}

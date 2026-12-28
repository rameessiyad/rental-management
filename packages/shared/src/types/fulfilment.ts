import type {
  DispatchStatus,
  MissingResolution,
  ReturnCondition,
  ReturnStatus,
} from "../schemas/fulfilment";
import type { MaintenanceStatus, TrackingType } from "../schemas/inventory";
import type { BookingUnit } from "./booking";

/** A dispatch or a return: goods moving out of, or back into, a branch. */
export interface MovementSummary<Status = DispatchStatus | ReturnStatus> {
  id: string;
  number: string;
  status: Status;
  orderId: string;
  orderNumber: string;
  customerName: string;
  branchName: string;
  date: string;
  totalItems: number;
}

export interface MovementPage<Status = DispatchStatus | ReturnStatus> {
  items: MovementSummary<Status>[];
  total: number;
  page: number;
  pageSize: number;
}

export interface DispatchDetail extends MovementSummary<DispatchStatus> {
  preparedBy: string;
  dispatchedBy: string;
  receivedBy: string | null;
  acknowledgedAt: string | null;
  notes: string | null;
  internalRemarks: string | null;
  deliveryInstructions: string | null;
  items: {
    equipmentId: string;
    name: string;
    code: string;
    quantity: number;
    condition: string;
    accessories: string | null;
    remarks: string | null;
    units: BookingUnit[];
  }[];
}

export interface Inspection {
  id: string;
  unit: BookingUnit | null;
  condition: ReturnCondition;
  quantity: number;
  remarks: string | null;
  missingAccessories: string | null;
}

export interface ReturnDetail extends MovementSummary<ReturnStatus> {
  receivedBy: string;
  returnedBy: string | null;
  inspectedBy: string | null;
  inspectedAt: string | null;
  notes: string | null;
  items: {
    id: string;
    equipmentId: string;
    name: string;
    code: string;
    trackingType: TrackingType;
    orderedQuantity: number;
    dispatchedQuantity: number;
    previouslyReturned: number;
    quantity: number;
    /** Still with the customer after this return. */
    outstanding: number;
    units: BookingUnit[];
    results: Inspection[];
  }[];
}

/** What can still go out on, or come back from, a rental order. */
export interface Fulfilment {
  orderId: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string | null;
  branchName: string;
  startAt: string;
  endAt: string;
  items: {
    equipmentId: string;
    name: string;
    code: string;
    trackingType: TrackingType;
    ordered: number;
    dispatched: number;
    returned: number;
    /** Ordered but not yet dispatched. */
    toDispatch: number;
    /** With the customer. */
    toReturn: number;
    /** On the shelf now. */
    inStock: number;
    /** Serialized: units that may be handed over, those reserved for this order first. */
    availableUnits: (BookingUnit & { reserved: boolean })[];
    outUnits: BookingUnit[];
  }[];
}

export interface Incident {
  id: string;
  equipmentName: string;
  equipmentCode: string;
  unit: BookingUnit | null;
  quantity: number;
  condition: ReturnCondition;
  remarks: string | null;
  missingAccessories: string | null;
  customerName: string;
  orderId: string;
  orderNumber: string;
  returnId: string;
  returnNumber: string;
  reportedAt: string;
  repairStatus: MaintenanceStatus | null;
  /** Missing goods only. */
  resolution: MissingResolution | null;
  openQuantity: number;
  repairCost: string | null;
  replacementCost: string | null;
  /** Recorded for billing later. Nothing is charged. */
  potentialCharge: string | null;
  internalRemarks: string | null;
}

export interface IncidentPage {
  items: Incident[];
  total: number;
  page: number;
  pageSize: number;
}

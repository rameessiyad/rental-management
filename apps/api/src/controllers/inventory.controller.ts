import type {
  AdjustmentData,
  CategoryData,
  EquipmentData,
  MaintenanceData,
  MaintenanceStatusData,
  UnitData,
  UnitStatus,
  UpdateCategoryData,
  UpdateEquipmentData,
  UpdateMaintenanceData,
  UpdateUnitData,
} from "@rental/shared";
import { handle } from "../lib/handle";
import * as categories from "../services/category.service";
import * as equipment from "../services/equipment.service";
import * as maintenance from "../services/maintenance.service";
import * as stock from "../services/stock.service";

export const category = {
  list: handle((t) => categories.listCategories(t)),
  detail: handle((t, r) => categories.getCategory(t, r.id)),
  create: handle<CategoryData>((t, r) => categories.createCategory(t, r.body), 201),
  update: handle<UpdateCategoryData>((t, r) => categories.updateCategory(t, r.id, r.body)),
  remove: handle((t, r) => categories.deleteCategory(t, r.id)),
};

export const item = {
  list: handle((t) => equipment.listEquipment(t)),
  detail: handle((t, r) => equipment.getEquipment(t, r.id)),
  create: handle<EquipmentData>((t, r) => equipment.createEquipment(t, r.body), 201),
  update: handle<UpdateEquipmentData>((t, r) => equipment.updateEquipment(t, r.id, r.body)),
  units: handle((t, r) => equipment.listUnits(t, r.id)),
  addUnit: handle<UnitData>((t, r) => equipment.createUnit(t, r.id, r.body), 201),
  updateUnit: handle<UpdateUnitData>((t, r) => equipment.updateUnit(t, r.id, r.body)),
  unitStatus: handle<{ status: UnitStatus }>((t, r) =>
    equipment.setUnitStatus(t, r.id, r.body.status),
  ),
};

export const inventory = {
  overview: handle((t, r) => stock.getOverview(t, r.query as stock.OverviewFilters)),
  movements: handle((t, r) => stock.listMovements(t, r.query.equipmentId)),
  adjust: handle<AdjustmentData>((t, r) => stock.adjustStock(t, r.body), 201),
};

export const repair = {
  list: handle((t, r) => maintenance.listMaintenance(t, r.query.equipmentId)),
  damaged: handle((t) => maintenance.listDamagedUnits(t)),
  detail: handle((t, r) => maintenance.getMaintenance(t, r.id)),
  create: handle<MaintenanceData>((t, r) => maintenance.createMaintenance(t, r.body), 201),
  update: handle<UpdateMaintenanceData>((t, r) => maintenance.updateMaintenance(t, r.id, r.body)),
  status: handle<MaintenanceStatusData>((t, r) =>
    maintenance.setMaintenanceStatus(t, r.id, r.body),
  ),
};

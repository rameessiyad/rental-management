import {
  Permission,
  type AddressData,
  type CustomerData,
  type CustomerListQuery,
  type DuplicateCheckData,
  type UpdateAddressData,
  type UpdateCustomerData,
} from "@rental/shared";
import { handle } from "../lib/handle";
import { HttpError } from "../lib/http-error";
import * as customers from "../services/customer.service";

export const list = handle((t, r) =>
  customers.listCustomers(t, r.query as unknown as CustomerListQuery),
);

export const lookup = handle((t, r) => {
  const includeInactive = r.query.includeInactive === "true";
  if (includeInactive && !t.permissions.includes(Permission.CUSTOMER_MANAGE)) {
    throw HttpError.forbidden();
  }
  return customers.lookupCustomers(t, r.query.search ?? "", includeInactive);
});

export const nextCode = handle((t) => customers.nextCode(t));
export const duplicates = handle<DuplicateCheckData>((t, r) => customers.findDuplicates(t, r.body));
export const detail = handle((t, r) => customers.getCustomer(t, r.id));
export const create = handle<CustomerData>((t, r) => customers.createCustomer(t, r.body), 201);
export const update = handle<UpdateCustomerData>((t, r) =>
  customers.updateCustomer(t, r.id, r.body),
);
export const remove = handle((t, r) => customers.deleteCustomer(t, r.id));

export const addresses = handle((t, r) => customers.listAddresses(t, r.id));
export const addAddress = handle<AddressData>((t, r) => customers.addAddress(t, r.id, r.body), 201);
export const updateAddress = handle<UpdateAddressData>((t, r) =>
  customers.updateAddress(t, r.id, r.addressId, r.body),
);
export const removeAddress = handle((t, r) => customers.removeAddress(t, r.id, r.addressId));

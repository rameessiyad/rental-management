// The one definition of "how much is free". The availability search, the calendar, booking
// details and confirmation all go through it. It works on plain data and touches no database.

/** [start, end) in milliseconds: touching periods do not overlap. */
export interface Span {
  start: number;
  end: number;
}

export interface Demand extends Span {
  quantity: number;
  /** Serialized units set aside for this demand. */
  unitIds: string[];
}

export const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

/** The most that is committed at any one instant inside the window. */
function peak(window: Span, demands: (Span & { quantity: number })[]) {
  const changes = demands
    .filter((demand) => demand.quantity > 0 && overlaps(window, demand))
    .flatMap((demand) => [
      [Math.max(demand.start, window.start), demand.quantity] as const,
      [Math.min(demand.end, window.end), -demand.quantity] as const,
    ])
    // At the same instant, returns are counted before departures.
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let current = 0;
  let most = 0;
  for (const [, change] of changes) {
    current += change;
    most = Math.max(most, current);
  }
  return most;
}

export interface Stock {
  /** Bulk: usable quantity at the branch. Ignored for serialized equipment. */
  quantity: number;
  /** Serialized: usable units at the branch. Null for bulk equipment. */
  unitIds: string[] | null;
  demands: Demand[];
}

export function availability(window: Span, { quantity, unitIds, demands }: Stock) {
  if (!unitIds) {
    return {
      capacity: quantity,
      available: Math.max(0, quantity - peak(window, demands)),
      freeUnitIds: [] as string[],
    };
  }
  const usable = new Set(unitIds);
  const taken = new Set(
    demands.filter((demand) => overlaps(window, demand)).flatMap((demand) => demand.unitIds),
  );
  const freeUnitIds = unitIds.filter((id) => !taken.has(id));
  // A demand whose unit has since been damaged or moved still needs one of the others.
  const unfilled = demands.map((demand) => ({
    ...demand,
    quantity: demand.quantity - demand.unitIds.filter((id) => usable.has(id)).length,
  }));
  return {
    capacity: unitIds.length,
    available: Math.max(0, freeUnitIds.length - peak(window, unfilled)),
    freeUnitIds,
  };
}

import type { BranchQuantities } from "@rental/shared";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function BranchTable({ branches }: { branches: BranchQuantities[] }) {
  if (branches.length === 0) {
    return <p className="text-muted-foreground p-5 text-sm">No branch holds any stock yet.</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Branch</TableHead>
          <TableHead className="text-right">Total</TableHead>
          <TableHead className="text-right">Available</TableHead>
          <TableHead className="text-right">Rented</TableHead>
          <TableHead className="text-right">Maintenance</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {branches.map((branch) => (
          <TableRow key={branch.branchId}>
            <TableCell className="font-bold">{branch.branchName}</TableCell>
            <TableCell className="text-right tabular-nums">{branch.total}</TableCell>
            <TableCell className="text-right font-bold tabular-nums">{branch.available}</TableCell>
            <TableCell className="text-right tabular-nums">{branch.rented}</TableCell>
            <TableCell className="text-right tabular-nums">{branch.maintenance}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

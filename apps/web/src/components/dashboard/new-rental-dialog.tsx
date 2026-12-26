import { Plus } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

/** Explains that bookings are not built yet; deliberately collects nothing. */
export function NewRentalDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button>
          <Plus />
          New rental
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rentals are on the way</DialogTitle>
          <DialogDescription>
            Creating bookings arrives with the rentals module in a later phase. Nothing can be
            recorded yet.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">Close</Button>
          </DialogClose>
          <Button asChild>
            <Link href="/rentals">Go to Rentals</Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

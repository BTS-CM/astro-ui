import React from "react";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/** Props for {@link DexSubscriptionErrorDialog}. */
interface DexSubscriptionErrorDialogProps {
	open: boolean;
	error?: { message?: string } | null;
	onOpenChange: (open: boolean) => void;
}

// @lat: [[ui-components#Trading and market components]]
export default function DexSubscriptionErrorDialog({
	open,
	error,
	onOpenChange,
}: DexSubscriptionErrorDialogProps) {
	const handleRedirect = () => {
		window.location.href = "/nodes.html";
	};

	return (
		<AlertDialog open={open} onOpenChange={onOpenChange}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Market subscription failed</AlertDialogTitle>
					<AlertDialogDescription>
						Live order book subscription failed{error?.message ? `: ${error.message}` : "."} Please
						try a different node. You will be redirected to the nodes page to change the connected
						node.
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogAction onClick={handleRedirect}>Go to nodes page</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}

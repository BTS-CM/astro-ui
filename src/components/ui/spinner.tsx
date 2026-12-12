import { cn } from "cn";
import { Loader2Icon } from "lucide-react";

// @lat: [[ui-components#UI primitives]]
function Spinner({ className, ...props }: React.ComponentProps<typeof Loader2Icon>) {
	return (
		<Loader2Icon
			role="status"
			aria-label="Loading"
			className={cn("size-4 animate-spin", className)}
			{...props}
		/>
	);
}

export { Spinner };

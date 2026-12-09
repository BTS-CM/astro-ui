import * as React from "react";
import { cn } from "cn";
import { ChevronLeftIcon, ChevronRightIcon, MoreHorizontalIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
// @lat: [[ui-components#UI primitives]]
function Pagination({
  className,
  ...props
}) {
  return <nav role="navigation" aria-label="pagination" data-slot="pagination" className={cn("mx-auto flex w-full justify-center", className)} {...props} />;
}
// @lat: [[ui-components#UI primitives]]
function PaginationContent({
  className,
  ...props
}) {
  return <ul data-slot="pagination-content" className={cn("flex flex-row items-center gap-1", className)} {...props} />;
}
// @lat: [[ui-components#UI primitives]]
function PaginationItem({
  ...props
}) {
  return <li data-slot="pagination-item" {...props} />;
}
// @lat: [[ui-components#UI primitives]]
function PaginationLink({
  className,
  isActive,
  size = "icon",
  ...props
}) {
  return <a aria-current={isActive ? "page" : undefined} data-slot="pagination-link" data-active={isActive} className={cn(buttonVariants({
    variant: isActive ? "outline" : "ghost",
    size
  }), className)} {...props} />;
}
// @lat: [[ui-components#UI primitives]]
function PaginationPrevious({
  className,
  ...props
}) {
  return <PaginationLink aria-label="Go to previous page" size="default" className={cn("gap-1 px-2.5 sm:pl-2.5", className)} {...props}>
      <ChevronLeftIcon />
      <span className="hidden sm:block">Previous</span>
    </PaginationLink>;
}
// @lat: [[ui-components#UI primitives]]
function PaginationNext({
  className,
  ...props
}) {
  return <PaginationLink aria-label="Go to next page" size="default" className={cn("gap-1 px-2.5 sm:pr-2.5", className)} {...props}>
      <span className="hidden sm:block">Next</span>
      <ChevronRightIcon />
    </PaginationLink>;
}
// @lat: [[ui-components#UI primitives]]
function PaginationEllipsis({
  className,
  ...props
}) {
  return <span aria-hidden data-slot="pagination-ellipsis" className={cn("flex size-9 items-center justify-center", className)} {...props}>
      <MoreHorizontalIcon className="size-4" />
      <span className="sr-only">More pages</span>
    </span>;
}
export { Pagination, PaginationContent, PaginationLink, PaginationItem, PaginationPrevious, PaginationNext, PaginationEllipsis };

import { type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface DataTableProps {
  children: ReactNode;
  className?: string;
}

export function DataTable({ children, className }: DataTableProps) {
  return (
    <div className={cn("overflow-x-auto rounded-lg border", className)}>
      <div className="min-w-full inline-block align-middle">
        <table className="w-full text-sm">
          {children}
        </table>
      </div>
    </div>
  );
}

interface DataTableHeaderProps {
  children: ReactNode;
  className?: string;
}

export function DataTableHeader({ children, className }: DataTableHeaderProps) {
  return (
    <thead className={cn("bg-muted/50", className)}>
      {children}
    </thead>
  );
}

interface DataTableBodyProps {
  children: ReactNode;
  className?: string;
}

export function DataTableBody({ children, className }: DataTableBodyProps) {
  return (
    <tbody className={className}>
      {children}
    </tbody>
  );
}

interface DataTableRowProps {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
}

export function DataTableRow({ children, onClick, className }: DataTableRowProps) {
  return (
    <tr
      onClick={onClick}
      className={cn(
        "border-b last:border-0 transition-colors",
        onClick && "cursor-pointer hover:bg-muted/50",
        !onClick && "hover:bg-muted/30",
        className
      )}
    >
      {children}
    </tr>
  );
}

interface DataTableHeadProps {
  children: ReactNode;
  className?: string;
  hideOnMobile?: boolean;
}

export function DataTableHead({ children, className, hideOnMobile = false }: DataTableHeadProps) {
  return (
    <th 
      className={cn(
        "px-4 py-3 text-left font-medium text-muted-foreground text-xs uppercase tracking-wider",
        hideOnMobile && "hidden sm:table-cell",
        className
      )}
    >
      {children}
    </th>
  );
}

interface DataTableCellProps {
  children: ReactNode;
  className?: string;
  hideOnMobile?: boolean;
}

export function DataTableCell({ children, className, hideOnMobile = false }: DataTableCellProps) {
  return (
    <td 
      className={cn(
        "px-4 py-3",
        hideOnMobile && "hidden sm:table-cell",
        className
      )}
    >
      {children}
    </td>
  );
}

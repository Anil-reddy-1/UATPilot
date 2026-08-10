import { Loader2 } from "lucide-react";

interface LoadingStateProps {
  message?: string;
  className?: string;
  size?: "sm" | "md" | "lg";
}

export function LoadingState({ 
  message = "Loading…", 
  className = "",
  size = "md"
}: LoadingStateProps) {
  const sizeClasses = {
    sm: "h-4 w-4",
    md: "h-6 w-6",
    lg: "h-8 w-8"
  };

  const paddingClasses = {
    sm: "py-8",
    md: "py-12",
    lg: "py-16"
  };

  return (
    <div className={`flex flex-col items-center justify-center text-muted-foreground ${paddingClasses[size]} ${className}`}>
      <Loader2 className={`${sizeClasses[size]} animate-spin mb-3`} />
      <p className="text-sm font-medium">{message}</p>
    </div>
  );
}

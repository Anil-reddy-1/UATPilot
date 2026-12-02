import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ShieldAlert } from "lucide-react";
import { TONE_CLASSES } from "@/lib/status";
import { cn } from "@/lib/utils";

export function Unauthorized() {
  return (
    <div className="flex items-center justify-center p-6 lg:p-12">
      <Card className="max-w-sm w-full text-center">
        <CardContent className="space-y-4 py-6">
          <div className={cn("mx-auto flex size-12 items-center justify-center rounded-xl", TONE_CLASSES.danger.soft)}>
            <ShieldAlert className="size-6" strokeWidth={1.75} aria-hidden />
          </div>
          <div>
            <h2 className="text-base font-semibold text-foreground">Access denied</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              This page isn't available for your role. Ask an admin if you think you should have access.
            </p>
          </div>
          <Button asChild>
            <Link to="/">Go to my dashboard</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

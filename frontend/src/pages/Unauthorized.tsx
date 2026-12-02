import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ShieldAlert } from "lucide-react";

export function Unauthorized() {
  return (
    <div className="flex items-center justify-center p-12">
      <Card className="max-w-sm w-full text-center">
        <CardContent className="pt-8 pb-8 space-y-4">
          <div className="h-14 w-14 rounded-full bg-destructive/10 flex items-center justify-center mx-auto">
            <ShieldAlert className="h-7 w-7 text-destructive" />
          </div>
          <div>
            <h2 className="text-lg font-semibold">Access denied</h2>
            <p className="text-sm text-muted-foreground mt-1">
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

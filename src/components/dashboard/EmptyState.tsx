import { LucideIcon, InboxIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  className?: string;
}

const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon = InboxIcon,
  title,
  description,
  className,
}) => {
  return (
    <div
      className={cn("instrument-panel flex items-center justify-center min-h-[200px]", className)}
    >
      <div className="flex flex-col items-center justify-center text-center p-6">
        <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center mb-4">
          <Icon className="h-6 w-6 text-muted-foreground" />
        </div>
        <h3 className="font-medium text-foreground text-sm mb-1">{title}</h3>
        {description && (
          <p className="text-xs text-muted-foreground max-w-[250px]">{description}</p>
        )}
      </div>
    </div>
  );
};

export default EmptyState;

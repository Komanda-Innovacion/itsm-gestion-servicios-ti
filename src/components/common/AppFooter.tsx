import { cn } from "@/lib/utils";

interface AppFooterProps {
  variant?: "public" | "app";
  className?: string;
}

const TEXTO_PIE = "Komanda · Gestión de Servicios de TI";

const AppFooter = ({ variant = "app", className }: AppFooterProps) => {
  if (variant === "public") {
    return <footer className={cn("login-sitefoot", className)}>{TEXTO_PIE}</footer>;
  }

  return (
    <footer
      className={cn(
        "border-t border-border/50 px-4 py-3 text-center text-xs text-muted-foreground",
        className,
      )}
    >
      {TEXTO_PIE}
    </footer>
  );
};

export default AppFooter;

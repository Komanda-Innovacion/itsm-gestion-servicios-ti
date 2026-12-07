import { cn } from "@/lib/utils";

interface AppFooterProps {
  variant?: "public" | "app";
  className?: string;
}

const AppFooter = ({ variant = "app", className }: AppFooterProps) => {
  const year = new Date().getFullYear();

  if (variant === "public") {
    return <footer className={cn("login-sitefoot", className)}>ITSM - Gestión de Servicios de TI | 2018 - {year}</footer>;
  }

  return (
    <footer
      className={cn(
        "border-t border-border/50 px-4 py-3 text-center text-xs text-muted-foreground",
        className,
      )}
    >
      ITSM - Gestión de Servicios de TI | 2018 - {year}
    </footer>
  );
};

export default AppFooter;

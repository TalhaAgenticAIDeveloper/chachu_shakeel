import { Link, useLocation } from "react-router-dom";
import { Package, FileText, History, Wallet, BarChart3, LogOut, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const Navbar = () => {
  const location = useLocation();

  const navLinks = [
    { to: "/products", label: "Products", icon: Package },
    { to: "/bill", label: "Bill", icon: FileText },
    { to: "/bill-history", label: "Bill History", icon: History },
    { to: "/loan", label: "Loan", icon: Wallet },
    { to: "/report", label: "Report", icon: BarChart3 },
    { to: "/withdraw", label: "Withdraw", icon: LogOut },
    { to: "/remaining", label: "Remaining", icon: AlertCircle },
  ];

  return (
    <nav className="sticky top-0 z-50 bg-card/95 backdrop-blur-sm border-b border-border">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-16">
          <Link to="/" className="flex items-center space-x-2">
            <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
              <span className="text-primary-foreground font-bold text-xl">C</span>
            </div>
            <span className="font-bold text-xl hidden sm:inline">Car Care</span>
          </Link>
          
          <div className="flex items-center space-x-1 overflow-x-auto">
            {navLinks.map((link) => {
              const Icon = link.icon;
              const isActive = location.pathname === link.to;
              
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={cn(
                    "flex items-center space-x-2 px-3 py-2 rounded-lg transition-all duration-200",
                    "hover:bg-muted whitespace-nowrap",
                    isActive && "bg-muted text-primary"
                  )}
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-sm hidden md:inline">{link.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
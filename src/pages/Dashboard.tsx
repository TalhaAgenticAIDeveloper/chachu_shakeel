import { Link } from "react-router-dom";
import { Package, FileText, History, Wallet, BarChart3, AlertCircle, DollarSign } from "lucide-react";
import { Card } from "@/components/ui/card";

const Dashboard = () => {
  const dashboardCards = [
    {
      title: "Products",
      description: "Manage your inventory",
      icon: Package,
      to: "/products",
      color: "from-blue-500 to-cyan-500",
    },
    {
      title: "Bill",
      description: "Create new bills",
      icon: FileText,
      to: "/bill",
      color: "from-green-500 to-emerald-500",
    },
    {
      title: "Bill History",
      description: "View all bills",
      icon: History,
      to: "/bill-history",
      color: "from-purple-500 to-pink-500",
    },
    {
      title: "Loan",
      description: "Track pending payments",
      icon: Wallet,
      to: "/loan",
      color: "from-orange-500 to-red-500",
    },
    {
      title: "Report",
      description: "Revenue & profit analysis",
      icon: BarChart3,
      to: "/report",
      color: "from-indigo-500 to-blue-500",
    },
    {
      title: "Withdraw",
      description: "Manage expenses",
      icon: DollarSign,
      to: "/withdraw",
      color: "from-yellow-500 to-amber-500",
    },
    {
      title: "Remaining",
      description: "Out of stock products",
      icon: AlertCircle,
      to: "/remaining",
      color: "from-red-500 to-orange-500",
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8">
        <div className="text-center mb-12 animate-fade-in">
          <h1 className="text-4xl md:text-5xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-primary to-accent">
            Workshop Management
          </h1>
          <p className="text-muted-foreground text-lg">
            Billing & Inventory System for Mechanical Workshop
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
          {dashboardCards.map((card, index) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.to}
                to={card.to}
                className="group animate-slide-up"
                style={{ animationDelay: `${index * 100}ms` }}
              >
                <Card className="relative overflow-hidden hover-scale cursor-pointer transition-all duration-300 hover:shadow-2xl hover:glow-effect h-full">
                  <div className={`absolute inset-0 bg-gradient-to-br ${card.color} opacity-10 group-hover:opacity-20 transition-opacity`} />
                  
                  <div className="relative p-8 flex flex-col items-center justify-center text-center space-y-4 h-full">
                    <div className={`w-20 h-20 rounded-2xl bg-gradient-to-br ${card.color} flex items-center justify-center group-hover:scale-110 transition-transform shadow-lg`}>
                      <Icon className="w-10 h-10 text-white" />
                    </div>
                    
                    <div>
                      <h2 className="text-2xl font-bold mb-2">{card.title}</h2>
                      <p className="text-muted-foreground">{card.description}</p>
                    </div>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
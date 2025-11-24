import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Navbar from "@/components/Navbar";
import { BarChart3, TrendingUp, DollarSign, Wallet, AlertCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { format, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfYear, endOfYear, subDays, subWeeks, subMonths, subYears } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, LineChart, Line } from "recharts";

type PeriodType = "daily" | "weekly" | "monthly" | "yearly";

const Report = () => {
  const [period, setPeriod] = useState<PeriodType>("monthly");
  const [startDate, setStartDate] = useState<Date>(startOfMonth(new Date()));
  const [endDate, setEndDate] = useState<Date>(endOfMonth(new Date()));

  const handlePeriodChange = (value: PeriodType) => {
    setPeriod(value);
    const now = new Date();
    
    switch (value) {
      case "daily":
        setStartDate(startOfDay(now));
        setEndDate(endOfDay(now));
        break;
      case "weekly":
        setStartDate(startOfWeek(now));
        setEndDate(endOfWeek(now));
        break;
      case "monthly":
        setStartDate(startOfMonth(now));
        setEndDate(endOfMonth(now));
        break;
      case "yearly":
        setStartDate(startOfYear(now));
        setEndDate(endOfYear(now));
        break;
    }
  };

  const { data: reportData, isLoading } = useQuery({
    queryKey: ["report", startDate, endDate],
    queryFn: async () => {
      // Fetch bills - ONLY completed (printed) bills affect reports
      const { data: bills, error: billsError } = await supabase
        .from("bills")
        .select("*")
        .eq("status", "completed")
        .gte("date", startDate.toISOString())
        .lte("date", endDate.toISOString());

      if (billsError) throw billsError;

      // Fetch bill items
      const billIds = bills?.map((b) => b.id) || [];
      const { data: billItems, error: itemsError } = await supabase
        .from("bill_items")
        .select("*")
        .in("bill_id", billIds);

      if (itemsError) throw itemsError;

      // Fetch products for cost calculation
      const { data: products, error: productsError } = await supabase
        .from("products")
        .select("*");

      if (productsError) throw productsError;

      // Fetch withdrawals
      const { data: withdrawals, error: withdrawalsError } = await supabase
        .from("withdrawals")
        .select("*")
        .gte("date", startDate.toISOString())
        .lte("date", endDate.toISOString());

      if (withdrawalsError) throw withdrawalsError;

      // Calculate metrics - Revenue is from Products Paid only
      let revenue = 0;
      bills?.forEach((bill) => {
        revenue += Number(bill.products_paid);
      });

      // Calculate expenses - separate product and other expenses
      const productExpenses = withdrawals?.filter(w => w.type === 'product').reduce((sum, w) => sum + Number(w.amount), 0) || 0;
      const otherExpenses = withdrawals?.filter(w => w.type === 'other').reduce((sum, w) => sum + Number(w.amount), 0) || 0;
      
      // Calculate profit: Revenue - Product Expenses - Other Expenses
      const profit = revenue - productExpenses - otherExpenses;

      return {
        revenue,
        productExpenses,
        otherExpenses,
        profit,
        bills: bills || [],
        withdrawals: withdrawals || [],
      };
    },
  });

  const chartConfig = {
    revenue: {
      label: "Revenue",
      color: "hsl(var(--primary))",
    },
    profit: {
      label: "Profit",
      color: "hsl(var(--chart-2))",
    },
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-8 h-8 text-primary" />
            <h1 className="text-3xl font-bold">Reports & Analytics</h1>
          </div>
        </div>

        <Tabs value={period} onValueChange={(v) => handlePeriodChange(v as PeriodType)} className="mb-6">
          <TabsList>
            <TabsTrigger value="daily">Daily</TabsTrigger>
            <TabsTrigger value="weekly">Weekly</TabsTrigger>
            <TabsTrigger value="monthly">Monthly</TabsTrigger>
            <TabsTrigger value="yearly">Yearly</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex gap-4 mb-6">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline">
                From: {format(startDate, "PPP")}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0">
              <Calendar
                mode="single"
                selected={startDate}
                onSelect={(date) => date && setStartDate(startOfDay(date))}
              />
            </PopoverContent>
          </Popover>

          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline">
                To: {format(endDate, "PPP")}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0">
              <Calendar
                mode="single"
                selected={endDate}
                onSelect={(date) => date && setEndDate(endOfDay(date))}
              />
            </PopoverContent>
          </Popover>
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <Card key={i}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-4 w-4" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-8 w-32 mb-1" />
                  <Skeleton className="h-3 w-20" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 mb-8">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
                  <DollarSign className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">Rs {reportData?.revenue.toFixed(2)}</div>
                  <p className="text-xs text-muted-foreground">
                    Products paid from completed bills
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Product Expenses</CardTitle>
                  <AlertCircle className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">Rs {reportData?.productExpenses.toFixed(2)}</div>
                  <p className="text-xs text-muted-foreground">
                    From withdrawals
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Other Expenses</CardTitle>
                  <Wallet className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">Rs {reportData?.otherExpenses.toFixed(2)}</div>
                  <p className="text-xs text-muted-foreground">
                    From withdrawals
                  </p>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-4 md:grid-cols-1 mb-8">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Profit</CardTitle>
                  <TrendingUp className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className={`text-2xl font-bold ${(reportData?.profit || 0) >= 0 ? "text-green-600" : "text-red-600"}`}>
                    Rs {reportData?.profit.toFixed(2)}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Revenue - Product Expenses - Other Expenses
                  </p>
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default Report;

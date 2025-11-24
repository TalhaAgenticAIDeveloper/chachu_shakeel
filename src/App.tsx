import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import Products from "./pages/Products";
import Bill from "./pages/Bill";
import BillHistory from "./pages/BillHistory";
import Loan from "./pages/Loan";
import Report from "./pages/Report";
import Withdraw from "./pages/Withdraw";
import Remaining from "./pages/Remaining";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/products" element={<Products />} />
          <Route path="/bill" element={<Bill />} />
          <Route path="/bill-history" element={<BillHistory />} />
          <Route path="/loan" element={<Loan />} />
          <Route path="/report" element={<Report />} />
          <Route path="/withdraw" element={<Withdraw />} />
          <Route path="/remaining" element={<Remaining />} />
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
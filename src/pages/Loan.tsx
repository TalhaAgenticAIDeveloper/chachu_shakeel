import Navbar from "@/components/Navbar";
import { DollarSign, ChevronDown, ChevronUp, IndianRupee } from "lucide-react";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";

interface Bill {
  id: string;
  bill_number: string;
  customer_name: string;
  mobile: string;
  car_name: string;
  car_number: string;
  date: string;
  grand_total: number;
  amount_paid: number;
  labour_paid: number;
  products_paid: number;
  labour_loan: number;
  products_loan: number;
  loan_amount: number;
  status: string;
}

interface CustomerLoan {
  customer_name: string;
  mobile: string;
  total_loan: number;
  bills: Bill[];
}

const Loan = () => {
  const [expandedCustomer, setExpandedCustomer] = useState<string | null>(null);
  const [paymentDialog, setPaymentDialog] = useState<{ bill: Bill; labourPayment: string; productsPayment: string } | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: bills = [], isLoading } = useQuery({
    queryKey: ["loan-bills"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bills")
        .select("*")
        .or("labour_loan.gt.0,products_loan.gt.0")
        .order("date", { ascending: false });
      
      if (error) throw error;
      return data as Bill[];
    },
  });

  const collectPaymentMutation = useMutation({
    mutationFn: async ({ billId, labourPayment, productsPayment }: { billId: string; labourPayment: number; productsPayment: number }) => {
      const bill = bills.find((b) => b.id === billId);
      if (!bill) throw new Error("Bill not found");

      // Validate payments don't exceed loans
      if (labourPayment > bill.labour_loan) {
        throw new Error("Labour payment cannot exceed labour loan");
      }
      if (productsPayment > bill.products_loan) {
        throw new Error("Products payment cannot exceed products loan");
      }
      
      // Labour payment only reduces labour loan (no revenue/profit impact)
      const newLabourPaid = bill.labour_paid + labourPayment;
      const newLabourLoan = Math.max(0, bill.labour_loan - labourPayment);
      
      // Products payment reduces products loan AND increases revenue/profit
      const newProductsPaid = bill.products_paid + productsPayment;
      const newProductsLoan = Math.max(0, bill.products_loan - productsPayment);
      
      const newTotalPaid = newLabourPaid + newProductsPaid;
      const newTotalLoan = newLabourLoan + newProductsLoan;

      const { error } = await supabase
        .from("bills")
        .update({
          amount_paid: newTotalPaid,
          labour_paid: newLabourPaid,
          products_paid: newProductsPaid,
          labour_loan: newLabourLoan,
          products_loan: newProductsLoan,
          loan_amount: newTotalLoan,
          status: newTotalLoan === 0 ? "completed" : bill.status,
        })
        .eq("id", billId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["loan-bills"] });
      queryClient.invalidateQueries({ queryKey: ["bills"] });
      toast({ title: "Payment collected successfully" });
      setPaymentDialog(null);
    },
    onError: () => {
      toast({ title: "Failed to collect payment", variant: "destructive" });
    },
  });

  const customerLoans: CustomerLoan[] = bills.reduce((acc, bill) => {
    const key = `${bill.customer_name}-${bill.mobile}`;
    const existing = acc.find((c) => `${c.customer_name}-${c.mobile}` === key);
    const totalLoan = bill.labour_loan + bill.products_loan;
    
    if (existing) {
      existing.total_loan += totalLoan;
      existing.bills.push(bill);
    } else {
      acc.push({
        customer_name: bill.customer_name,
        mobile: bill.mobile,
        total_loan: totalLoan,
        bills: [bill],
      });
    }
    
    return acc;
  }, [] as CustomerLoan[]);

  const totalPendingLoan = bills.reduce((sum, bill) => sum + bill.labour_loan + bill.products_loan, 0);

  const handlePayment = () => {
    if (!paymentDialog) return;
    
    const labourPayment = Number(paymentDialog.labourPayment) || 0;
    const productsPayment = Number(paymentDialog.productsPayment) || 0;
    
    if (labourPayment <= 0 && productsPayment <= 0) {
      toast({ title: "Please enter at least one payment amount", variant: "destructive" });
      return;
    }

    if (labourPayment > paymentDialog.bill.labour_loan) {
      toast({ 
        title: "Labour payment exceeds labour loan", 
        description: `Maximum payable: Rs ${paymentDialog.bill.labour_loan.toFixed(2)}`,
        variant: "destructive" 
      });
      return;
    }

    if (productsPayment > paymentDialog.bill.products_loan) {
      toast({ 
        title: "Products payment exceeds products loan", 
        description: `Maximum payable: Rs ${paymentDialog.bill.products_loan.toFixed(2)}`,
        variant: "destructive" 
      });
      return;
    }

    collectPaymentMutation.mutate({
      billId: paymentDialog.bill.id,
      labourPayment,
      productsPayment,
    });
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center gap-2 mb-8">
          <DollarSign className="w-8 h-8 text-primary" />
          <h1 className="text-3xl font-bold">Loan Management</h1>
        </div>

        <Card className="mb-8 bg-gradient-to-br from-primary/10 to-primary/5 border-primary/20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <IndianRupee className="w-5 h-5" />
              Total Pending Loan
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-4xl font-bold text-primary">Rs {totalPendingLoan.toFixed(2)}</p>
          </CardContent>
        </Card>

        {isLoading ? (
          <div className="text-center py-12 text-muted-foreground">Loading loan data...</div>
        ) : customerLoans.length === 0 ? (
          <div className="text-center py-12">
            <DollarSign className="w-16 h-16 mx-auto text-muted-foreground mb-4" />
            <p className="text-xl text-muted-foreground">No pending loans</p>
          </div>
        ) : (
          <div className="space-y-4">
            {customerLoans.map((customer) => {
              const isExpanded = expandedCustomer === `${customer.customer_name}-${customer.mobile}`;
              
              return (
                <Card key={`${customer.customer_name}-${customer.mobile}`} className="overflow-hidden">
                  <div
                    className="p-4 cursor-pointer hover:bg-accent/50 transition-colors flex items-center justify-between"
                    onClick={() => setExpandedCustomer(isExpanded ? null : `${customer.customer_name}-${customer.mobile}`)}
                  >
                    <div className="flex-1">
                      <h3 className="text-lg font-semibold">{customer.customer_name}</h3>
                      <p className="text-sm text-muted-foreground">Mobile: {customer.mobile}</p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="text-sm text-muted-foreground">Total Pending</p>
                        <p className="text-xl font-bold text-destructive">Rs {customer.total_loan.toFixed(2)}</p>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-5 h-5 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-muted-foreground" />
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Bill No.</TableHead>
                            <TableHead>Date</TableHead>
                            <TableHead>Car</TableHead>
                            <TableHead>Grand Total</TableHead>
                            <TableHead>Paid</TableHead>
                            <TableHead>Labour Loan</TableHead>
                            <TableHead>Products Loan</TableHead>
                            <TableHead>Action</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {customer.bills.map((bill) => {
                            const totalLoan = bill.labour_loan + bill.products_loan;
                            return (
                              <TableRow key={bill.id}>
                                <TableCell className="font-medium">{bill.bill_number}</TableCell>
                                <TableCell>{format(new Date(bill.date), "dd/MM/yyyy")}</TableCell>
                                <TableCell>{bill.car_name} - {bill.car_number}</TableCell>
                                <TableCell>Rs {bill.grand_total}</TableCell>
                                <TableCell>Rs {bill.amount_paid}</TableCell>
                                <TableCell className={bill.labour_loan > 0 ? "text-destructive font-semibold" : ""}>
                                  Rs {bill.labour_loan}
                                </TableCell>
                                <TableCell className={bill.products_loan > 0 ? "text-destructive font-semibold" : ""}>
                                  Rs {bill.products_loan}
                                </TableCell>
                                <TableCell>
                                 <Button
                                    size="sm"
                                    onClick={() => setPaymentDialog({ bill, labourPayment: "", productsPayment: "" })}
                                    disabled={totalLoan === 0}
                                  >
                                    Collect Payment
                                  </Button>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={!!paymentDialog} onOpenChange={() => setPaymentDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Collect Payment</DialogTitle>
          </DialogHeader>
          
          {paymentDialog && (
            <div className="space-y-6">
              <div className="p-4 rounded-lg bg-muted/50 space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Customer:</span>
                  <span className="font-semibold">{paymentDialog.bill.customer_name}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Bill Number:</span>
                  <span className="font-semibold">{paymentDialog.bill.bill_number}</span>
                </div>
                <div className="flex justify-between items-center pt-2 border-t">
                  <span className="text-sm text-muted-foreground">Labour Loan:</span>
                  <span className="font-bold text-destructive">Rs {paymentDialog.bill.labour_loan.toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Products Loan:</span>
                  <span className="font-bold text-destructive">Rs {paymentDialog.bill.products_loan.toFixed(2)}</span>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <Label htmlFor="labour-payment" className="text-base font-semibold">Labour Payment</Label>
                  <Input
                    id="labour-payment"
                    type="number"
                    value={paymentDialog.labourPayment}
                    onChange={(e) => setPaymentDialog({ ...paymentDialog, labourPayment: e.target.value })}
                    placeholder="0.00"
                    max={paymentDialog.bill.labour_loan}
                    min={0}
                    step="0.01"
                    className="mt-1.5 text-lg"
                  />
                  <p className="text-xs text-muted-foreground mt-1.5">
                    Reduces labour loan only
                  </p>
                </div>

                <div>
                  <Label htmlFor="product-payment" className="text-base font-semibold">Product Payment</Label>
                  <Input
                    id="product-payment"
                    type="number"
                    value={paymentDialog.productsPayment}
                    onChange={(e) => setPaymentDialog({ ...paymentDialog, productsPayment: e.target.value })}
                    placeholder="0.00"
                    max={paymentDialog.bill.products_loan}
                    min={0}
                    step="0.01"
                    className="mt-1.5 text-lg"
                  />
                  <p className="text-xs text-muted-foreground mt-1.5">
                    Reduces products loan and increases revenue
                  </p>
                </div>
              </div>

              <div className="flex gap-3 justify-end pt-2">
                <Button variant="outline" onClick={() => setPaymentDialog(null)}>
                  Cancel
                </Button>
                <Button 
                  onClick={handlePayment}
                  disabled={(Number(paymentDialog.labourPayment) || 0) === 0 && (Number(paymentDialog.productsPayment) || 0) === 0}
                  className="min-w-24"
                >
                  Save
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Loan;
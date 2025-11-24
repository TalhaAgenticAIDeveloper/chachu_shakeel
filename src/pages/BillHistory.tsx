import Navbar from "@/components/Navbar";
import { History, Search, Download, Edit, Filter, Trash2 } from "lucide-react";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import jsPDF from "jspdf";
import { useNavigate } from "react-router-dom";

interface BillItem {
  id: string;
  product_name: string;
  quantity: number;
  price: number;
  is_outsourced: boolean;
}

interface Bill {
  id: string;
  bill_number: string;
  customer_name: string;
  mobile: string;
  car_name: string;
  car_number: string;
  date: string;
  description: string | null;
  labour_charges: number;
  labour_discount: number;
  labour_paid: number;
  labour_loan: number;
  products_paid: number;
  products_loan: number;
  grand_total: number;
  amount_paid: number;
  loan_amount: number;
  status: string;
  created_at: string;
}

const BillHistory = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<"all" | "completed" | "frozen">("all");
  const [editingBill, setEditingBill] = useState<Bill | null>(null);
  const [editFormData, setEditFormData] = useState<Partial<Bill>>({});
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { data: bills = [], isLoading } = useQuery({
    queryKey: ["bills", selectedStatus],
    queryFn: async () => {
      let query = supabase
        .from("bills")
        .select("*")
        .order("created_at", { ascending: false });

      if (selectedStatus === "completed") {
        query = query.eq("status", "completed");
      } else if (selectedStatus === "frozen") {
        query = query.eq("status", "frozen");
      }

      const { data, error } = await query;
      if (error) throw error;
      return data as Bill[];
    },
  });

  const { data: billItems = [] } = useQuery({
    queryKey: ["bill-items", editingBill?.id],
    queryFn: async () => {
      if (!editingBill) return [];
      const { data, error } = await supabase
        .from("bill_items")
        .select("*")
        .eq("bill_id", editingBill.id);
      if (error) throw error;
      return data as BillItem[];
    },
    enabled: !!editingBill,
  });

  const updateBillMutation = useMutation({
    mutationFn: async (updatedBill: Partial<Bill> & { id: string }) => {
      const { error } = await supabase
        .from("bills")
        .update(updatedBill)
        .eq("id", updatedBill.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bills"] });
      toast({ title: "Bill updated successfully" });
      setEditingBill(null);
    },
    onError: () => {
      toast({ title: "Failed to update bill", variant: "destructive" });
    },
  });

  const deleteBillMutation = useMutation({
    mutationFn: async (billId: string) => {
      // First, fetch bill items
      const { data: items, error: itemsError } = await supabase
        .from("bill_items")
        .select("*")
        .eq("bill_id", billId);
      
      if (itemsError) throw itemsError;

      // Restore stock for non-outsourced products
      for (const item of items as BillItem[]) {
        if (!item.is_outsourced) {
          // Get current product
          const { data: product, error: productError } = await supabase
            .from("products")
            .select("quantity")
            .eq("name", item.product_name)
            .single();

          if (productError) throw productError;

          // Update product quantity
          const { error: updateError } = await supabase
            .from("products")
            .update({ quantity: product.quantity + item.quantity })
            .eq("name", item.product_name);

          if (updateError) throw updateError;
        }
      }

      // Delete bill items
      const { error: deleteItemsError } = await supabase
        .from("bill_items")
        .delete()
        .eq("bill_id", billId);
      
      if (deleteItemsError) throw deleteItemsError;

      // Delete bill
      const { error: deleteBillError } = await supabase
        .from("bills")
        .delete()
        .eq("id", billId);
      
      if (deleteBillError) throw deleteBillError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bills"] });
      toast({ title: "Bill deleted successfully. Stock and revenue have been restored." });
    },
    onError: () => {
      toast({ title: "Failed to delete bill", variant: "destructive" });
    },
  });

  const filteredBills = bills.filter((bill) => {
    const searchLower = searchTerm.toLowerCase();
    return (
      bill.customer_name.toLowerCase().includes(searchLower) ||
      bill.mobile.includes(searchLower) ||
      bill.car_name.toLowerCase().includes(searchLower) ||
      bill.car_number.toLowerCase().includes(searchLower) ||
      bill.bill_number.toLowerCase().includes(searchLower) ||
      format(new Date(bill.date), "yyyy-MM-dd").includes(searchLower)
    );
  });

  const handleEdit = async (bill: Bill) => {
    // Fetch bill items
    const { data: items, error } = await supabase
      .from("bill_items")
      .select("*")
      .eq("bill_id", bill.id);
    
    if (error) {
      toast({ title: "Failed to load bill items", variant: "destructive" });
      return;
    }

    // Navigate to Bill page with bill data and items
    navigate("/bill", { 
      state: { 
        editingBill: bill,
        editingBillItems: items || []
      } 
    });
  };

  const handleSaveEdit = () => {
    if (!editingBill) return;
    
    const grandTotal = Number(editFormData.grand_total || 0);
    const amountPaid = Number(editFormData.amount_paid || 0);
    const loanAmount = grandTotal - amountPaid;

    updateBillMutation.mutate({
      id: editingBill.id,
      ...editFormData,
      loan_amount: loanAmount,
    });
  };

  const generatePDF = (bill: Bill, items: BillItem[]) => {
    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a5",
    });

    // Header in three columns
    let y = 12;
    doc.setFontSize(7);
    
    // Left column: CAR CARE and email
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("CAR CARE", 10, y);
    y += 4;
    doc.setFontSize(7);
    doc.setFont("helvetica", "normal");
    doc.text("carcare2058@gmail.com", 10, y);
    
    // Center column: M Shahzad, phones, NTN
    y = 12;
    doc.setFont("helvetica", "bold");
    doc.text("M Shahzad", 75, y, { align: "center" });
    y += 3.5;
    doc.setFont("helvetica", "normal");
    doc.text("0336-6573332", 75, y, { align: "center" });
    y += 3.5;
    doc.text("0321-6673332", 75, y, { align: "center" });
    y += 3.5;
    doc.text("NTN No: 7932668-4", 75, y, { align: "center" });
    
    // Right column: Address
    y = 12;
    doc.text("26, Block B-I, near", 138, y, { align: "right" });
    y += 3.5;
    doc.text("Shad-e-Wal Chowk", 138, y, { align: "right" });
    y += 3.5;
    doc.text("Johar Town, Lahore", 138, y, { align: "right" });
    y += 3.5;
    doc.text("042-35308111", 138, y, { align: "right" });
    
    // Customer details in one row
    y += 8;
    doc.setFontSize(8);
    doc.text(`Bill No: ${bill.bill_number}  |  Name: ${bill.customer_name || 'N/A'}  |  Car No: ${bill.car_number || 'N/A'}  |  Phone: ${bill.mobile || 'N/A'}`, 10, y);

    // Items table
    y += 8;
    doc.setFontSize(9);
    doc.text("Item", 10, y);
    doc.text("Qty", 90, y);
    doc.text("Price", 110, y);
    doc.text("Total", 130, y);
    
    y += 5;
    doc.line(10, y, 140, y);
    
    y += 5;
    items.forEach((item) => {
      doc.text(item.product_name, 10, y);
      doc.text(item.quantity.toString(), 90, y);
      doc.text(`Rs ${item.price.toFixed(2)}`, 110, y);
      doc.text(`Rs ${(item.price * item.quantity).toFixed(2)}`, 130, y);
      y += 5;
    });

    // Totals in compact horizontal layout
    y += 5;
    doc.line(10, y, 140, y);
    y += 5;
    doc.setFontSize(9);
    
    const productsTotal = items.reduce((sum, item) => sum + item.quantity * item.price, 0);
    
    // First row: Products, Labour Charges, and Discount
    doc.text(`Products: Rs ${productsTotal.toFixed(2)}`, 10, y);
    doc.text(`Labour Charges: Rs ${bill.labour_charges.toFixed(2)}`, 60, y);
    doc.text(`Discount: Rs ${bill.labour_discount.toFixed(2)}`, 110, y);
    y += 5;
    // Second row: Total
    doc.setFontSize(11);
    doc.text(`Total: Rs ${bill.grand_total.toFixed(2)}`, 10, y);
    y += 7;
    doc.setFontSize(9);
    // Third row: Amount Paid and Balance Amount
    const amountPaid = bill.products_paid + bill.labour_paid;
    const balanceAmount = bill.products_loan + bill.labour_loan;
    doc.text(`Amount Paid: Rs ${amountPaid.toFixed(2)}`, 10, y);
    doc.text(`Balance Amount: Rs ${balanceAmount.toFixed(2)}`, 80, y);

    doc.save(`Bill_${bill.bill_number}.pdf`);
  };

  const handleDownload = async (bill: Bill) => {
    const { data: items, error } = await supabase
      .from("bill_items")
      .select("*")
      .eq("bill_id", bill.id);

    if (error) {
      toast({ title: "Failed to fetch bill items", variant: "destructive" });
      return;
    }

    generatePDF(bill, items as BillItem[]);
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center gap-2 mb-8">
          <History className="w-8 h-8 text-primary" />
          <h1 className="text-3xl font-bold">Bill History</h1>
        </div>

        <div className="mb-6 flex flex-col md:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
            <Input
              placeholder="Search by customer, mobile, car, bill number, or date..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        <Tabs value={selectedStatus} onValueChange={(v) => setSelectedStatus(v as any)} className="mb-6">
          <TabsList>
            <TabsTrigger value="all">All Bills</TabsTrigger>
            <TabsTrigger value="completed">Completed</TabsTrigger>
            <TabsTrigger value="frozen">Frozen</TabsTrigger>
          </TabsList>
        </Tabs>

        {isLoading ? (
          <div className="text-center py-12 text-muted-foreground">Loading bills...</div>
        ) : filteredBills.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">No bills found</div>
        ) : (
          <div className="rounded-lg border bg-card overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Bill No.</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Mobile</TableHead>
                  <TableHead>Car</TableHead>
                  <TableHead>Grand Total</TableHead>
                  <TableHead>Paid</TableHead>
                  <TableHead>Loan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredBills.map((bill) => (
                  <TableRow key={bill.id}>
                    <TableCell className="font-medium">{bill.bill_number}</TableCell>
                    <TableCell>{format(new Date(bill.date), "dd/MM/yyyy")}</TableCell>
                    <TableCell>{bill.customer_name}</TableCell>
                    <TableCell>{bill.mobile}</TableCell>
                    <TableCell>{bill.car_name} - {bill.car_number}</TableCell>
                    <TableCell>Rs {bill.grand_total}</TableCell>
                    <TableCell>Rs {bill.amount_paid}</TableCell>
                    <TableCell className={bill.loan_amount > 0 ? "text-destructive" : ""}>
                      Rs {bill.loan_amount}
                    </TableCell>
                    <TableCell>
                      <span className={`px-2 py-1 rounded text-xs ${
                        bill.status === "completed" ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground"
                      }`}>
                        {bill.status}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button size="sm" variant="ghost" onClick={() => handleEdit(bill)}>
                          <Edit className="w-4 h-4" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => handleDownload(bill)}>
                          <Download className="w-4 h-4" />
                        </Button>
                        <Button 
                          size="sm" 
                          variant="ghost" 
                          onClick={() => {
                            if (confirm("Are you sure you want to delete this bill? This will restore stock and reverse revenue.")) {
                              deleteBillMutation.mutate(bill.id);
                            }
                          }}
                        >
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <Dialog open={!!editingBill} onOpenChange={() => setEditingBill(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Bill - {editingBill?.bill_number}</DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Customer Name</Label>
                <Input
                  value={editFormData.customer_name || ""}
                  onChange={(e) => setEditFormData({ ...editFormData, customer_name: e.target.value })}
                />
              </div>
              <div>
                <Label>Mobile</Label>
                <Input
                  value={editFormData.mobile || ""}
                  onChange={(e) => setEditFormData({ ...editFormData, mobile: e.target.value })}
                />
              </div>
              <div>
                <Label>Car Name</Label>
                <Input
                  value={editFormData.car_name || ""}
                  onChange={(e) => setEditFormData({ ...editFormData, car_name: e.target.value })}
                />
              </div>
              <div>
                <Label>Car Number</Label>
                <Input
                  value={editFormData.car_number || ""}
                  onChange={(e) => setEditFormData({ ...editFormData, car_number: e.target.value })}
                />
              </div>
              <div>
                <Label>Labour Charges</Label>
                <Input
                  type="number"
                  value={editFormData.labour_charges || 0}
                  onChange={(e) => setEditFormData({ ...editFormData, labour_charges: Number(e.target.value) })}
                />
              </div>
              <div>
                <Label>Labour Discount</Label>
                <Input
                  type="number"
                  value={editFormData.labour_discount || 0}
                  onChange={(e) => setEditFormData({ ...editFormData, labour_discount: Number(e.target.value) })}
                />
              </div>
              <div>
                <Label>Grand Total</Label>
                <Input
                  type="number"
                  value={editFormData.grand_total || 0}
                  onChange={(e) => setEditFormData({ ...editFormData, grand_total: Number(e.target.value) })}
                />
              </div>
              <div>
                <Label>Amount Paid</Label>
                <Input
                  type="number"
                  value={editFormData.amount_paid || 0}
                  onChange={(e) => setEditFormData({ ...editFormData, amount_paid: Number(e.target.value) })}
                />
              </div>
              <div className="col-span-2">
                <Label>Description</Label>
                <Input
                  value={editFormData.description || ""}
                  onChange={(e) => setEditFormData({ ...editFormData, description: e.target.value })}
                />
              </div>
            </div>

            {billItems.length > 0 && (
              <div>
                <Label className="mb-2 block">Bill Items</Label>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead>Quantity</TableHead>
                      <TableHead>Price</TableHead>
                      <TableHead>Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {billItems.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell>{item.product_name}</TableCell>
                        <TableCell>{item.quantity}</TableCell>
                        <TableCell>Rs {item.price}</TableCell>
                        <TableCell>Rs {item.quantity * item.price}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setEditingBill(null)}>Cancel</Button>
              <Button onClick={handleSaveEdit}>Save Changes</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default BillHistory;
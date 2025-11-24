import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useLocation, useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import { FileText, Plus, Trash2, Search, Printer, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import jsPDF from "jspdf";

interface Product {
  id: string;
  name: string;
  sale_price: number;
  quantity: number;
}

interface BillItem {
  id: string;
  product_name: string;
  quantity: number;
  price: number;
  is_outsourced: boolean;
}

const Bill = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  
  // Check if we're editing an existing bill
  const editingBill = location.state?.editingBill;
  const editingBillItems = location.state?.editingBillItems || [];
  
  // Form state - pre-fill if editing
  const [customerName, setCustomerName] = useState(editingBill?.customer_name || "");
  const [mobile, setMobile] = useState(editingBill?.mobile || "");
  const [carName, setCarName] = useState(editingBill?.car_name || "");
  const [carNumber, setCarNumber] = useState(editingBill?.car_number || "");
  const [date, setDate] = useState(editingBill?.date ? new Date(editingBill.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]);
  const [description, setDescription] = useState(editingBill?.description || "");
  const [labourCharges, setLabourCharges] = useState(editingBill?.labour_charges || 0);
  const [labourDiscount, setLabourDiscount] = useState(editingBill?.labour_discount || 0);
  const [labourPaid, setLabourPaid] = useState(editingBill?.labour_paid || 0);
  const [productsPaid, setProductsPaid] = useState(editingBill?.products_paid || 0);
  const [billNumber, setBillNumber] = useState(editingBill?.bill_number || "");
  
  // Bill items state
  const [billItems, setBillItems] = useState<BillItem[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [productQuantity, setProductQuantity] = useState(1);
  const [openProductSearch, setOpenProductSearch] = useState(false);
  
  // Outsourced product state
  const [outsourcedName, setOutsourcedName] = useState("");
  const [outsourcedPrice, setOutsourcedPrice] = useState(0);
  const [outsourcedQuantity, setOutsourcedQuantity] = useState(1);

  // Fetch products
  const { data: products = [] } = useQuery({
    queryKey: ["products"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .order("name");
      if (error) throw error;
      return data as Product[];
    },
  });

  // Restore state from sessionStorage on mount (only if not editing)
  useEffect(() => {
    if (!editingBill) {
      const savedState = sessionStorage.getItem('billDraft');
      if (savedState) {
        try {
          const parsed = JSON.parse(savedState);
          setCustomerName(parsed.customerName || "");
          setMobile(parsed.mobile || "");
          setCarName(parsed.carName || "");
          setCarNumber(parsed.carNumber || "");
          setDate(parsed.date || new Date().toISOString().split('T')[0]);
          setDescription(parsed.description || "");
          setLabourCharges(parsed.labourCharges || 0);
          setLabourDiscount(parsed.labourDiscount || 0);
          setLabourPaid(parsed.labourPaid || 0);
          setProductsPaid(parsed.productsPaid || 0);
          setBillNumber(parsed.billNumber || "");
          setBillItems(parsed.billItems || []);
        } catch (e) {
          console.error("Failed to restore bill state:", e);
        }
      }
    }
  }, []);

  // Generate bill number only if not editing and no saved state
  useEffect(() => {
    if (!editingBill && !billNumber) {
      generateBillNumber().then(newBillNumber => {
        setBillNumber(newBillNumber);
      });
    }
  }, [editingBill, billNumber]);

  // Pre-fill bill items when editing
  useEffect(() => {
    if (editingBillItems.length > 0) {
      setBillItems(editingBillItems.map((item: any) => ({
        id: item.id || crypto.randomUUID(),
        product_name: item.product_name,
        quantity: item.quantity,
        price: item.price,
        is_outsourced: item.is_outsourced
      })));
    }
  }, [editingBillItems]);

  // Persist state to sessionStorage whenever it changes (only if not editing)
  useEffect(() => {
    if (!editingBill) {
      const state = {
        customerName,
        mobile,
        carName,
        carNumber,
        date,
        description,
        labourCharges,
        labourDiscount,
        labourPaid,
        productsPaid,
        billNumber,
        billItems,
      };
      sessionStorage.setItem('billDraft', JSON.stringify(state));
    }
  }, [
    customerName, mobile, carName, carNumber, date, description,
    labourCharges, labourDiscount, labourPaid, productsPaid,
    billNumber, billItems, editingBill
  ]);

  // Generate bill number
  const generateBillNumber = async () => {
    // Fetch the last bill number from the database
    const { data: lastBill, error } = await supabase
      .from("bills")
      .select("bill_number")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    
    if (error) {
      console.error("Error fetching last bill:", error);
      return "001"; // Default to 001 if error
    }
    
    // If no bills exist, start from 001
    if (!lastBill) {
      return "001";
    }
    
    // Parse the last bill number as integer
    const lastNumber = parseInt(lastBill.bill_number, 10);
    
    // If parsing fails, start from 001
    if (isNaN(lastNumber)) {
      return "001";
    }
    
    // Increment by 1
    const nextNumber = lastNumber + 1;
    
    // Apply padding rules
    // 1-9 → 001, 002, ... 009
    // 10-99 → 010, 011, ... 099
    // 100-999 → 100, 101, ... 999
    // 1000+ → 1000, 1001, ... (no padding)
    if (nextNumber < 10) {
      return `00${nextNumber}`;
    } else if (nextNumber < 100) {
      return `0${nextNumber}`;
    } else {
      return `${nextNumber}`;
    }
  };

  // Add product to bill with real-time stock update
  const addProductToBill = async () => {
    if (!selectedProduct) {
      toast({ title: "Please select a product", variant: "destructive" });
      return;
    }
    if (productQuantity <= 0) {
      toast({ title: "Quantity must be greater than 0", variant: "destructive" });
      return;
    }
    if (productQuantity > selectedProduct.quantity) {
      toast({ title: "Insufficient stock", variant: "destructive" });
      return;
    }

    // Check if product already exists in bill
    const existingItem = billItems.find(
      item => item.product_name === selectedProduct.name && !item.is_outsourced
    );

    if (existingItem) {
      // Update existing item quantity
      setBillItems(billItems.map(item =>
        item.id === existingItem.id
          ? { ...item, quantity: item.quantity + productQuantity }
          : item
      ));
    } else {
      // Add new item
      const newItem: BillItem = {
        id: crypto.randomUUID(),
        product_name: selectedProduct.name,
        quantity: productQuantity,
        price: selectedProduct.sale_price,
        is_outsourced: false,
      };
      setBillItems([...billItems, newItem]);
    }

    // Update stock immediately
    const { error } = await supabase
      .from("products")
      .update({ quantity: selectedProduct.quantity - productQuantity })
      .eq("id", selectedProduct.id);

    if (error) {
      toast({ title: "Failed to update stock", variant: "destructive" });
      return;
    }

    // Refresh products list
    queryClient.invalidateQueries({ queryKey: ["products"] });

    setSelectedProduct(null);
    setProductQuantity(1);
    setOpenProductSearch(false);
    toast({ title: existingItem ? "Product quantity updated" : "Product added to bill" });
  };

  // Add outsourced product
  const addOutsourcedProduct = () => {
    if (!outsourcedName.trim()) {
      toast({ title: "Please enter product name", variant: "destructive" });
      return;
    }
    if (outsourcedPrice <= 0) {
      toast({ title: "Price must be greater than 0", variant: "destructive" });
      return;
    }
    if (outsourcedQuantity <= 0) {
      toast({ title: "Quantity must be greater than 0", variant: "destructive" });
      return;
    }

    const newItem: BillItem = {
      id: crypto.randomUUID(),
      product_name: outsourcedName,
      quantity: outsourcedQuantity,
      price: outsourcedPrice,
      is_outsourced: true,
    };

    setBillItems([...billItems, newItem]);
    setOutsourcedName("");
    setOutsourcedPrice(0);
    setOutsourcedQuantity(1);
    toast({ title: "Outsourced product added" });
  };

  // Remove item from bill with stock restoration
  const removeItem = async (id: string) => {
    const item = billItems.find(i => i.id === id);
    if (!item) return;

    // If it's not outsourced, restore stock
    if (!item.is_outsourced) {
      const product = products.find(p => p.name === item.product_name);
      if (product) {
        const { error } = await supabase
          .from("products")
          .update({ quantity: product.quantity + item.quantity })
          .eq("id", product.id);

        if (error) {
          toast({ title: "Failed to restore stock", variant: "destructive" });
          return;
        }

        queryClient.invalidateQueries({ queryKey: ["products"] });
        toast({ title: "Stock restored" });
      }
    }

    setBillItems(billItems.filter(item => item.id !== id));
  };

  // Update item in bill with stock adjustment
  const updateItem = async (id: string, field: keyof BillItem, value: any) => {
    const item = billItems.find(i => i.id === id);
    if (!item) return;

    // If updating quantity for non-outsourced items, adjust stock
    if (field === 'quantity' && !item.is_outsourced) {
      const newQuantity = Number(value);
      const oldQuantity = item.quantity;
      const difference = newQuantity - oldQuantity;

      if (difference === 0) return;

      const product = products.find(p => p.name === item.product_name);
      if (!product) {
        toast({ title: "Product not found", variant: "destructive" });
        return;
      }

      const newStock = product.quantity - difference;
      
      if (newStock < 0) {
        toast({ title: "Insufficient stock", variant: "destructive" });
        return;
      }

      const { error } = await supabase
        .from("products")
        .update({ quantity: newStock })
        .eq("id", product.id);

      if (error) {
        toast({ title: "Failed to update stock", variant: "destructive" });
        return;
      }

      queryClient.invalidateQueries({ queryKey: ["products"] });
      
      if (difference > 0) {
        toast({ title: `Stock decreased by ${difference}` });
      } else {
        toast({ title: `Stock increased by ${Math.abs(difference)}` });
      }
    }

    setBillItems(billItems.map(item => 
      item.id === id ? { ...item, [field]: value } : item
    ));
  };

  // Calculate totals
  const productsTotal = billItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const netLabour = labourCharges - labourDiscount;
  const grandTotal = productsTotal + netLabour;
  const labourLoan = netLabour - labourPaid;
  const productsLoan = productsTotal - productsPaid;

  // Save bill mutation
  const saveBillMutation = useMutation({
    mutationFn: async ({ status, shouldPrint }: { status: string, shouldPrint: boolean }) => {
      if (billItems.length === 0) {
        throw new Error("Please add at least one product");
      }

      const currentBillNumber = billNumber || await generateBillNumber();

      // Calculate loan amounts only for completed bills
      const finalLabourLoan = status === "completed" ? labourLoan : 0;
      const finalProductsLoan = status === "completed" ? productsLoan : 0;
      const finalLoanAmount = status === "completed" ? (labourLoan + productsLoan) : 0;

      if (editingBill) {
        // Update existing bill
        const { data: bill, error: billError } = await supabase
          .from("bills")
          .update({
            bill_number: currentBillNumber,
            customer_name: customerName,
            mobile,
            car_name: carName,
            car_number: carNumber,
            date,
            description,
            labour_charges: labourCharges,
            labour_discount: labourDiscount,
            amount_paid: labourPaid + productsPaid,
            labour_paid: labourPaid,
            products_paid: productsPaid,
            labour_loan: finalLabourLoan,
            products_loan: finalProductsLoan,
            grand_total: grandTotal,
            loan_amount: finalLoanAmount,
            status,
          })
          .eq("id", editingBill.id)
          .select()
          .single();

        if (billError) throw billError;

        // Delete old bill items
        await supabase
          .from("bill_items")
          .delete()
          .eq("bill_id", editingBill.id);

        // Insert updated bill items
        for (const item of billItems) {
          const { error: itemError } = await supabase
            .from("bill_items")
            .insert({
              bill_id: bill.id,
              product_name: item.product_name,
              quantity: item.quantity,
              price: item.price,
              is_outsourced: item.is_outsourced,
            });

          if (itemError) throw itemError;
        }

        return { bill, billNumber: currentBillNumber, shouldPrint };
      } else {
        // Insert new bill
        const { data: bill, error: billError } = await supabase
          .from("bills")
          .insert({
            bill_number: currentBillNumber,
            customer_name: customerName,
            mobile,
            car_name: carName,
            car_number: carNumber,
            date,
            description,
            labour_charges: labourCharges,
            labour_discount: labourDiscount,
            amount_paid: labourPaid + productsPaid,
            labour_paid: labourPaid,
            products_paid: productsPaid,
            labour_loan: finalLabourLoan,
            products_loan: finalProductsLoan,
            grand_total: grandTotal,
            loan_amount: finalLoanAmount,
            status,
          })
          .select()
          .single();

        if (billError) throw billError;

        // Insert bill items (stock already updated in real-time)
        for (const item of billItems) {
          const { error: itemError } = await supabase
            .from("bill_items")
            .insert({
              bill_id: bill.id,
              product_name: item.product_name,
              quantity: item.quantity,
              price: item.price,
              is_outsourced: item.is_outsourced,
            });

          if (itemError) throw itemError;
        }

        return { bill, billNumber: currentBillNumber, shouldPrint };
      }
    },
    onSuccess: ({ bill, billNumber, shouldPrint }) => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["bills"] });
      
      // Clear sessionStorage since bill is saved
      sessionStorage.removeItem('billDraft');
      
      if (shouldPrint) {
        generatePDF(billNumber);
      }
      
      const action = editingBill ? "updated" : "saved";
      const status = bill.status;
      
      let toastMessage = "";
      if (status === "completed" && shouldPrint) {
        toastMessage = `Bill ${action} and printed`;
      } else if (status === "completed" && !shouldPrint) {
        toastMessage = `Bill ${action} successfully`;
      } else {
        toastMessage = `Bill frozen`;
      }
      
      toast({ title: toastMessage });

      // Navigate back to bill history if editing, otherwise reset form
      if (editingBill) {
        navigate("/bill-history");
      } else {
        // Reset form for new bill
        setCustomerName("");
        setMobile("");
        setCarName("");
        setCarNumber("");
        setDescription("");
        setLabourCharges(0);
        setLabourDiscount(0);
        setLabourPaid(0);
        setProductsPaid(0);
        setBillItems([]);
        setDate(new Date().toISOString().split('T')[0]);
        setBillNumber("");
      }
    },
    onError: (error: Error) => {
      toast({ 
        title: "Error saving bill", 
        description: error.message,
        variant: "destructive" 
      });
    },
  });

  // Generate PDF
  const generatePDF = (billNumber: string) => {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a5'
    });

    // Header in three columns
    let y = 15;
    doc.setFontSize(7);
    
    // Left column: CAR CARE, email, and NTN
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text("CAR CARE", 12, y);
    y += 4;
    doc.setFontSize(7);
    doc.setFont("helvetica", "normal");
    doc.text("carcare2058@gmail.com", 12, y);
    y += 3.5;
    doc.text("NTN No: 7932668-4", 12, y);
    
    // Center column: M Shahzad and phones
    y = 15;
    doc.setFont("helvetica", "bold");
    doc.text("M Shahzad", 75, y, { align: "center" });
    y += 3.5;
    doc.setFont("helvetica", "normal");
    doc.text("0336-6673332", 75, y, { align: "center" });
    y += 3.5;
    doc.text("0321-6673332", 75, y, { align: "center" });
    
    // Right column: Address
    y = 15;
    doc.text("26, Block B-I, near", 136, y, { align: "right" });
    y += 3.5;
    doc.text("Shad-e-Wal Chowk", 136, y, { align: "right" });
    y += 3.5;
    doc.text("Johar Town, Lahore", 136, y, { align: "right" });
    
    // Customer details in one row
    y += 6;
    doc.setFontSize(8);
    doc.text(`Bill No: ${billNumber}  |  Date: ${date}  |  Name: ${customerName || 'N/A'}  |  Car No: ${carNumber || 'N/A'}  |  Phone: ${mobile || 'N/A'}`, 12, y);

    // Items table
    y += 4.5;
    doc.setFontSize(9);
    doc.text("Item", 12, y);
    doc.text("Qty", 88, y);
    doc.text("Price", 108, y);
    doc.text("Total", 128, y);
    
    y += 2;
    doc.line(12, y, 136, y);
    
    y += 4;
    billItems.forEach(item => {
      doc.text(item.product_name, 12, y);
      doc.text(item.quantity.toString(), 88, y);
      doc.text(`Rs ${Math.round(item.price)}`, 108, y);
      doc.text(`Rs ${Math.round(item.price * item.quantity)}`, 128, y);
      y += 4.5;
    });

    // Totals in compact horizontal layout
    y += 0.5;
    doc.line(12, y, 136, y);
    y += 4;
    doc.setFontSize(9);
    // First row: Products, Labour Charges, and Discount
    doc.text(`Products: Rs ${Math.round(productsTotal)}`, 12, y);
    doc.text(`Labour Charges: Rs ${Math.round(labourCharges)}`, 58, y);
    doc.text(`Discount: Rs ${Math.round(labourDiscount)}`, 108, y);
    y += 5;
    // Second row: Total
    doc.setFontSize(10);
    doc.text(`Total: Rs ${Math.round(grandTotal)}`, 12, y);
    y += 5.5;
    doc.setFontSize(9);
    // Third row: Amount Paid and Balance Amount
    const amountPaid = productsPaid + labourPaid;
    const balanceAmount = productsLoan + labourLoan;
    doc.text(`Amount Paid: Rs ${Math.round(amountPaid)}`, 12, y);
    doc.text(`Balance Amount: Rs ${Math.round(balanceAmount)}`, 78, y);

    // Description at the end
    if (description && description.trim()) {
      y += 6;
      doc.setFontSize(8);
      doc.text("Description:", 12, y);
      y += 3.5;
      const splitDescription = doc.splitTextToSize(description, 124);
      doc.text(splitDescription, 12, y);
    }

    // Open print dialog instead of auto-download
    const pdfBlob = doc.output('blob');
    const pdfUrl = URL.createObjectURL(pdfBlob);
    const printWindow = window.open(pdfUrl, '_blank');
    
    if (printWindow) {
      printWindow.onload = () => {
        printWindow.print();
      };
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      
      <div className="container mx-auto px-3 sm:px-4 py-4 sm:py-8 max-w-7xl">
        <div className="flex items-center gap-2 mb-6 sm:mb-8">
          <FileText className="w-6 h-6 sm:w-8 sm:h-8 text-primary" />
          <h1 className="text-2xl sm:text-3xl font-bold">Create Bill</h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - Customer Info */}
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Customer Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="customerName">Customer Name</Label>
                    <Input
                      id="customerName"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Enter customer name"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="mobile">Mobile</Label>
                    <Input
                      id="mobile"
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="Enter mobile number"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="carName">Car Name</Label>
                    <Input
                      id="carName"
                      value={carName}
                      onChange={(e) => setCarName(e.target.value)}
                      placeholder="Enter car name"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="carNumber">Car Number</Label>
                    <Input
                      id="carNumber"
                      value={carNumber}
                      onChange={(e) => setCarNumber(e.target.value)}
                      placeholder="Enter car number"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="date">Date</Label>
                    <Input
                      id="date"
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="description">Description (Internal notes)</Label>
                  <Textarea
                    id="description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Internal notes (not printed on bill)"
                    rows={2}
                  />
                </div>
              </CardContent>
            </Card>

            {/* Product Selection */}
            <Card>
              <CardHeader>
                <CardTitle>Add Products</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-col sm:flex-row gap-2 sm:gap-4">
                  <div className="flex-1 min-w-0">
                    <Popover open={openProductSearch} onOpenChange={setOpenProductSearch}>
                      <PopoverTrigger asChild>
                        <Button variant="outline" className="w-full justify-start text-left overflow-hidden">
                          <Search className="mr-2 h-4 w-4 flex-shrink-0" />
                          <span className="truncate">{selectedProduct ? selectedProduct.name : "Search product..."}</span>
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-full p-0 bg-card" align="start">
                        <Command>
                          <CommandInput placeholder="Search product..." />
                          <CommandList>
                            <CommandEmpty>No product found.</CommandEmpty>
                            <CommandGroup>
                              {products.map((product) => (
                                <CommandItem
                                  key={product.id}
                                  value={product.name}
                                  onSelect={() => {
                                    setSelectedProduct(product);
                                    setOpenProductSearch(false);
                                  }}
                                >
                                  {product.name} - Rs {product.sale_price} (Stock: {product.quantity})
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                  </div>
                  <div className="flex gap-2">
                    <Input
                      type="number"
                      placeholder="Qty"
                      value={productQuantity}
                      onChange={(e) => setProductQuantity(Number(e.target.value))}
                      className="w-20 sm:w-24"
                    />
                    <Button onClick={addProductToBill} className="px-4 sm:px-6">
                      <Plus className="w-4 h-4" />
                      <span className="hidden sm:inline ml-2">Add</span>
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Outsourced Products */}
            <Card>
              <CardHeader>
                <CardTitle>Outsourced Products</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="sm:col-span-2 space-y-2">
                    <Label htmlFor="outsourcedName">Product Name</Label>
                    <Input
                      id="outsourcedName"
                      placeholder="Product name"
                      value={outsourcedName}
                      onChange={(e) => setOutsourcedName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="outsourcedPrice">Price</Label>
                    <Input
                      id="outsourcedPrice"
                      type="number"
                      placeholder="Price"
                      value={outsourcedPrice}
                      onChange={(e) => setOutsourcedPrice(Number(e.target.value))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="outsourcedQuantity">Quantity</Label>
                    <Input
                      id="outsourcedQuantity"
                      type="number"
                      placeholder="Qty"
                      value={outsourcedQuantity}
                      onChange={(e) => setOutsourcedQuantity(Number(e.target.value))}
                    />
                  </div>
                </div>
                <Button onClick={addOutsourcedProduct} className="w-full">
                  <Plus className="w-4 h-4 mr-2" />
                  Add Outsourced Product
                </Button>
              </CardContent>
            </Card>

            {/* Bill Items */}
            <Card>
              <CardHeader>
                <CardTitle>Bill Items</CardTitle>
              </CardHeader>
              <CardContent>
                {billItems.length === 0 ? (
                  <p className="text-muted-foreground text-center py-8">No items added yet</p>
                ) : (
                  <div className="space-y-2">
                    {billItems.map((item) => (
                      <div key={item.id} className="flex flex-col sm:flex-row items-start sm:items-center gap-2 p-3 bg-muted rounded-lg">
                        <div className="flex-1 w-full">
                          <Input
                            value={item.product_name}
                            onChange={(e) => updateItem(item.id, 'product_name', e.target.value)}
                            className="mb-2"
                          />
                          <div className="flex gap-2 flex-wrap sm:flex-nowrap">
                            <Input
                              type="number"
                              value={item.quantity}
                              onChange={(e) => updateItem(item.id, 'quantity', Number(e.target.value))}
                              className="w-16 sm:w-20"
                              placeholder="Qty"
                            />
                            <Input
                              type="number"
                              value={item.price}
                              onChange={(e) => updateItem(item.id, 'price', Number(e.target.value))}
                              className="flex-1 min-w-[100px]"
                              placeholder="Price"
                            />
                            <div className="flex items-center px-3 bg-background rounded-md text-xs sm:text-sm whitespace-nowrap">
                              Rs {(item.price * item.quantity).toFixed(2)}
                            </div>
                          </div>
                          {item.is_outsourced && (
                            <span className="text-xs text-muted-foreground mt-1 block">Outsourced</span>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => removeItem(item.id)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right Column - Summary */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Labour & Payment</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="labourCharges">Labour Charges</Label>
                  <Input
                    id="labourCharges"
                    type="number"
                    value={labourCharges}
                    onChange={(e) => setLabourCharges(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="labourDiscount">Labour Discount</Label>
                  <Input
                    id="labourDiscount"
                    type="number"
                    value={labourDiscount}
                    onChange={(e) => setLabourDiscount(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="labourPaid">Labour Paid</Label>
                  <Input
                    id="labourPaid"
                    type="number"
                    value={labourPaid}
                    onChange={(e) => setLabourPaid(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="productsPaid">Products Paid</Label>
                  <Input
                    id="productsPaid"
                    type="number"
                    value={productsPaid}
                    onChange={(e) => setProductsPaid(Number(e.target.value))}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Bill Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span>Products Total:</span>
                  <span className="font-semibold">Rs {productsTotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Net Labour:</span>
                  <span className="font-semibold">Rs {netLabour.toFixed(2)}</span>
                </div>
                <div className="border-t pt-3 flex justify-between text-lg font-bold">
                  <span>Grand Total:</span>
                  <span className="text-primary">Rs {grandTotal.toFixed(2)}</span>
                </div>
                <div className="border-t pt-3 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Labour Paid:</span>
                    <span className="font-semibold">Rs {labourPaid.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>Products Paid:</span>
                    <span className="font-semibold">Rs {productsPaid.toFixed(2)}</span>
                  </div>
                </div>
                <div className="border-t pt-3 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Labour Loan:</span>
                    <span className={labourLoan > 0 ? "text-destructive font-semibold" : "text-success font-semibold"}>
                      Rs {labourLoan.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>Products Loan:</span>
                    <span className={productsLoan > 0 ? "text-destructive font-semibold" : "text-success font-semibold"}>
                      Rs {productsLoan.toFixed(2)}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="space-y-3">
              <Button
                onClick={() => saveBillMutation.mutate({ status: "completed", shouldPrint: true })}
                disabled={saveBillMutation.isPending}
                className="w-full"
                size="lg"
              >
                <Printer className="w-4 h-4 mr-2" />
                Print
              </Button>
              <Button
                onClick={() => saveBillMutation.mutate({ status: "completed", shouldPrint: false })}
                disabled={saveBillMutation.isPending}
                variant="secondary"
                className="w-full"
                size="lg"
              >
                <Save className="w-4 h-4 mr-2" />
                Save
              </Button>
              <Button
                onClick={() => saveBillMutation.mutate({ status: "frozen", shouldPrint: false })}
                disabled={saveBillMutation.isPending}
                variant="outline"
                className="w-full"
                size="lg"
              >
                <Save className="w-4 h-4 mr-2" />
                <span className="hidden sm:inline">Freeze Bill</span>
                <span className="sm:hidden">Freeze</span>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Bill;

-- Add new columns for separate labour and product payments/loans
ALTER TABLE public.bills 
ADD COLUMN labour_paid numeric NOT NULL DEFAULT 0,
ADD COLUMN products_paid numeric NOT NULL DEFAULT 0,
ADD COLUMN labour_loan numeric NOT NULL DEFAULT 0,
ADD COLUMN products_loan numeric NOT NULL DEFAULT 0;

-- Update existing bills to migrate data
UPDATE public.bills 
SET labour_paid = amount_paid,
    products_paid = 0,
    labour_loan = loan_amount,
    products_loan = 0;
-- Add type column to withdrawals table to distinguish between other expenses and product expenses
ALTER TABLE public.withdrawals 
ADD COLUMN type text NOT NULL DEFAULT 'other' CHECK (type IN ('other', 'product'));
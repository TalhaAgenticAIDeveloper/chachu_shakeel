import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.81.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log('Starting database reset...');

    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    // Delete all records from all tables in the correct order
    // Using TRUNCATE CASCADE would be faster but might have issues with RLS
    // So we'll delete in order respecting foreign keys
    
    console.log('Deleting bill_items...');
    await supabaseClient.from('bill_items').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    
    console.log('Deleting bills...');
    await supabaseClient.from('bills').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    
    console.log('Deleting product_purchases...');
    await supabaseClient.from('product_purchases').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    
    console.log('Deleting products...');
    await supabaseClient.from('products').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    
    console.log('Deleting withdrawals...');
    await supabaseClient.from('withdrawals').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    
    console.log('Deleting revenue_state...');
    await supabaseClient.from('revenue_state').delete().neq('id', '00000000-0000-0000-0000-000000000000');

    console.log('Database reset completed successfully');

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'Database reset successfully' 
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (error) {
    console.error('Error resetting database:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: errorMessage 
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});

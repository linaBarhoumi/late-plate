-- À exécuter dans Supabase > SQL Editor, base de DÉVELOPPEMENT uniquement.
-- Ne modifie que les offres dont le titre commence par [TEST].
-- Les offres annulées ne sont pas touchées.
update offers
set pickup_start       = now() - interval '1 hour',
    pickup_end         = now() + interval '3 days',
    status             = 'active',
    quantity_available = greatest(quantity_available, 5)
where title like '[TEST]%'
  and status <> 'cancelled';
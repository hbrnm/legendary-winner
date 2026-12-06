# Notificări Push — livrare în cloud

Funcția `send-push-alerts` trimite notificări Web Push reale pentru produsele care expiră mâine. Service Worker-ul existent afișează notificarea și deschide pagina Cămării la apăsare.

## Configurare necesară

Nu salva cheile în Git și nu le trimite în conversații.

1. Generează o pereche VAPID:
   `npx --yes web-push@3.6.7 generate-vapid-keys`
2. În Vercel, setează `NEXT_PUBLIC_VAPID_PUBLIC_KEY` cu cheia publică și redeploy aplicația.
3. În Supabase Edge Function Secrets, setează:
   - `VAPID_PUBLIC_KEY` — aceeași cheie publică folosită în Vercel
   - `VAPID_PRIVATE_KEY` — cheia privată VAPID
   - `VAPID_SUBJECT` — adresă de contact, de forma `mailto:admin@domeniul-tau.ro`
   - `PUSH_CRON_SECRET` — secret aleator lung, diferit de cheile VAPID
   - `PUSH_TIME_ZONE` — `Europe/Bucharest`
4. `SUPABASE_URL` și `SUPABASE_SERVICE_ROLE_KEY` sunt variabile furnizate de runtime-ul Supabase Edge Functions.

## Programare zilnică

Proiectul nu avea `pg_cron` și `pg_net` activate la audit. După configurarea secretelor și publicarea funcției:

1. Activează extensiile `pg_cron` și `pg_net` în Supabase (Database → Extensions).
2. În Supabase Vault, salvează trei valori cu numele exacte `project_url`, `publishable_key` și `push_cron_secret`:
   - URL-ul proiectului: `https://wvgmwpvivospyetpznzv.supabase.co`
   - cheia publishable/anon a proiectului (folosită numai ca header `apikey`)
   - aceeași valoare configurată ca `PUSH_CRON_SECRET` în Edge Function Secrets
3. Creează jobul în Supabase → Integrations → Cron sau rulează SQL-ul de mai jos:

```sql
select cron.schedule(
  'camara-push-expiry-daily',
  '0 6 * * *',
  $
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
      || '/functions/v1/send-push-alerts',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-push-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $
);
```

Program recomandat: zilnic la `0 6 * * *` UTC. Funcția calculează ziua calendaristică în fusul `Europe/Bucharest` și trimite un singur reminder pentru produsele cu data expirării mâine.

Nu activa jobul înainte de configurarea tuturor secretelor și publicarea funcției. Endpoint-ul are `verify_jwt = false` doar pentru a permite apelul programat; fiecare cerere este verificată separat prin secretul `x-push-cron-secret`.

## Limitări în această etapă

- Sunt active alertele pentru produsele care expiră mâine.
- Alertele de buget nu sunt încă trimise; controlul din interfață este ascuns până la implementarea și verificarea calculului de prag.
- Nu există încă istoric persistent de livrare; jobul trebuie programat o singură dată pe zi, fără retry automat agresiv.
- Dispozitivul trebuie să fi acceptat permisiunea de notificări și să aibă abonamentul Web Push valid.

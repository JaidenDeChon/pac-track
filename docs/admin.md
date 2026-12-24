# Admins

Admins sign in at `/admin` to review what comes in. There is no sign-up: the maintainer makes each account in Supabase and puts it on the list of admins (`public.admins`). An account that is not on the list gets nothing, even when signed in.

## Add an admin

Once, after the migration `20261224050000_admin_review.sql` is on the database:

1. In Supabase, open **Authentication**, then **Sign In / Providers**. Turn off **Allow new users to sign up**. Leave the **Email** provider on.
2. Open **Authentication**, then **Users**. Choose **Add user**, then **Create new user**. Enter the email and a long password from a password manager, and leave **Auto Confirm User** on.
3. Open the **SQL Editor** and run this with the same email. The name is shown to readers in the history of anything the admin approves.

   ```sql
   insert into public.admins (user_id, display_name, role)
   select id, 'Name shown in the history', 'maintainer'
   from auth.users where email = 'you@example.com';
   ```

   It should say one row was inserted. Use `'reviewer'` in place of `'maintainer'` for anyone else. Both roles can make every decision; only someone with access to the Supabase project can add or remove admins.
4. Sign in at `/admin` on the site.

The site needs no new setting: it uses `NUXT_SUPABASE_URL` and `NUXT_SUPABASE_ANON_KEY`, which it already has. Never give the site the service role key.

## Remove an admin

```sql
delete from public.admins where user_id = (select id from auth.users where email = 'them@example.com');
```

Access ends with their next request. Their name stays on the decisions they made. Then delete the account under **Authentication**, **Users**.

## Change a password

Change it in Supabase, under **Authentication**, **Users**. The site has no reset link.

## How access is kept

- The password goes from the browser to the site's own server, which signs in to Supabase. The session is kept in cookies that page scripts cannot read, that are sent over HTTPS only, and that go to `/api/admin` only. A session ends after 12 hours without use, or on Sign out.
- Every request to `/api/admin` is checked against the list of admins (`server/middleware/admin.ts`), then runs in the database as that account, where row-level security checks again.
- A change sent from another site's page is refused.
- Admin pages and answers are marked `noindex`, are not cached and cannot be framed.
- Supabase limits sign-in tries. The tries all come from the site's server, so the limit is shared by everyone who tries.

## Try it on your machine

`npx supabase start` runs a local copy with its own accounts. Point `NUXT_SUPABASE_URL` and `NUXT_SUPABASE_ANON_KEY` at the address and key it prints, leave `NUXT_DATABASE_URL` unset, and add an admin as above in the local Studio.

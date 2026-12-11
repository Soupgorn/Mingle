create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('mingle-sweep','10 seconds','select public.sweep()');
select cron.schedule('mingle-purge','0 * * * *','select public.purge()');

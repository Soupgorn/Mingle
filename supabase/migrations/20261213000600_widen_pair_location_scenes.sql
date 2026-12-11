alter table public.rooms drop constraint if exists rooms_location_check;
alter table public.rooms add constraint rooms_location_check
  check (location in ('cafe','garden','football','sea','beach','library','rooftop'));

alter table public.queue drop constraint if exists queue_location_check;
alter table public.queue add constraint queue_location_check
  check (location in ('cafe','garden','football','sea','beach','library','rooftop'));

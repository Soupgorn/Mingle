alter table public.items drop constraint items_slot_check,
  add constraint items_slot_check check (slot in ('hat','outfit','frame','bubble','scene'));

insert into public.items (id,slot,name,price_coins,source,active) values
  ('hat-beret','hat','หมวกเบเรต์',null,'free',true),
  ('scarf-red','hat','ผ้าพันคอแดง',null,'free',true),
  ('flower-clip','hat','กิ๊บดอกไม้',80,'coins',true),
  ('hat-beanie','hat','หมวกไหมพรม',150,'coins',true),
  ('cat-ears','hat','ที่คาดหูแมว',200,'coins',true),
  ('round-glasses','hat','แว่นกลม',120,'coins',true),
  ('scene-living-room','scene','ห้องนั่งเล่นอุ่น ๆ',null,'free',true),
  ('scene-cafe','scene','คาเฟ่อบอุ่น',300,'coins',true)
on conflict (id) do update set
  slot=excluded.slot,
  name=excluded.name,
  price_coins=excluded.price_coins,
  source=excluded.source,
  active=true;

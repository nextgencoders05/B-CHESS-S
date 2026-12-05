-- Widen the imported dialogue filters. Preserve custom rules and cooldowns.
update public.influencer_voice_rules
set targets = 'bnqr', revision = revision + 1
where event = 'capture' and targets = 'qr'
  and (side,speaker) in (('w','custom:wq'),('w','custom:mani'),('b','custom:jana'),('b','custom:siraj'))
  and starts_with(id,'influencer-import-');

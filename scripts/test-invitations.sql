-- Isolated test DB only. No outgoing email or actual accounts.
begin;
insert into auth.users(id,email,email_confirmed_at)
select ('00000000-0000-4000-8000-00000000000'||n)::uuid,n||'@example.invalid',now() from generate_series(1,3)n;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$
declare f uuid:=public.ll_create_family(); tid uuid:=gen_random_uuid(); code text;
begin
 insert into public.ll_trips(id,family_id,content) values(tid,f,jsonb_build_object('id',tid,'items','[]'::jsonb));
 code:=public.ll_create_invitation('2@example.invalid','Mum',false,tid,'food',true);
 assert public.ll_pending_invitations()#>>'{0,code}'=code;
 assert public.ll_pending_invitations()#>>'{0,access,shopping}'='food';
 assert public.ll_claim_invite_email(code)='2@example.invalid';
 begin
  perform public.ll_claim_invite_email(code);
  raise exception 'Immediate resend allowed';
 exception when raise_exception then if sqlerrm not like 'Wait a minute%' then raise; end if; end;
 perform set_config('test.invitation',code,true);
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
 perform public.ll_create_family();
 assert public.ll_pending_invitations()='[]';
 assert not public.ll_cancel_invitation(code);
 begin
  perform public.ll_join(code);
  raise exception 'Wrong recipient was admitted';
 exception when raise_exception then if sqlerrm not like 'This invite expired%' then raise; end if; end;
end $$;
reset role;
do $$begin
 assert (select expires_at>now()+interval '100 years' from ll_private.invites where recipient='2@example.invalid');
 update ll_private.invites set issued_at=now()-interval '31 days' where recipient='2@example.invalid';
end $$;
set local role authenticated;
do $$
declare code text:=current_setting('test.invitation');
begin
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
 perform public.ll_join(code);
 assert public.ll_guest_trips()#>>'{0,content,guestAccess,shopping}'='food';
 assert not exists(select from public.ll_trips);
 begin
  perform public.ll_join(code);
  raise exception 'Replay succeeded';
 exception when raise_exception then if sqlerrm not like 'This invite expired%' then raise; end if; end;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 assert public.ll_pending_invitations()='[]';
 code:=public.ll_create_invitation('2@example.invalid','Mum',false,null,null,null);
 assert public.ll_cancel_invitation(code);
 assert public.ll_pending_invitations()='[]';
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
 begin
  perform public.ll_join(code);
  raise exception 'Cancelled invitation succeeded';
 exception when raise_exception then if sqlerrm not like 'This invite expired%' then raise; end if; end;
end $$;
rollback;

-- pgTAP RLS Policy Verification Suite for CampusGPT (SRS NFR-SEC-01)
-- Run with: supabase test db
begin;
select plan(16);

-- Test fixture UUIDs (synthetic, rolled back at end of test)
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'test.student1@dit.example.edu'),
  ('22222222-2222-2222-2222-222222222222', 'test.student2@dit.example.edu'),
  ('33333333-3333-3333-3333-333333333333', 'test.faculty@dit.example.edu'),
  ('44444444-4444-4444-4444-444444444444', 'test.hod@dit.example.edu'),
  ('55555555-5555-5555-5555-555555555555', 'test.admin@dit.example.edu')
on conflict (id) do nothing;

insert into users (id, email, role, full_name, linked_id, is_demo) values
  ('11111111-1111-1111-1111-111111111111', 'test.student1@dit.example.edu', 'student', 'Arun Test', 'DIT23CS001', true),
  ('22222222-2222-2222-2222-222222222222', 'test.student2@dit.example.edu', 'student', 'Priya Test', 'DIT23CS002', true),
  ('33333333-3333-3333-3333-333333333333', 'test.faculty@dit.example.edu', 'faculty', 'Karthik Test', 'FAC002', true),
  ('44444444-4444-4444-4444-444444444444', 'test.hod@dit.example.edu', 'hod', 'Meenakshi Test', 'FAC001', true),
  ('55555555-5555-5555-5555-555555555555', 'test.admin@dit.example.edu', 'admin', 'Admin Test', 'ADMIN', true)
on conflict (id) do nothing;

-- 1. Anonymous user tests
set local role anon;
select is((select count(*) from students)::int, 0, 'anon cannot read students');
select is((select count(*) from attendance_records)::int, 0, 'anon cannot read attendance_records');
select is((select count(*) from fee_ledger)::int, 0, 'anon cannot read fee_ledger');
select is((select count(*) from audit_logs)::int, 0, 'anon cannot read audit_logs');

-- 2. Student 1 (DIT23CS001) tests
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

select ok(
  (select count(*) from students where reg_no <> 'DIT23CS001') = 0,
  'student cannot read other students'
);
select ok(
  (select count(*) from attendance_records where reg_no <> 'DIT23CS001') = 0,
  'student cannot read other students attendance'
);
select ok(
  (select count(*) from internal_marks where reg_no <> 'DIT23CS001') = 0,
  'student cannot read other students marks'
);
select ok(
  (select count(*) from fee_ledger where reg_no <> 'DIT23CS001') = 0,
  'student cannot read other students fees'
);
select is((select count(*) from audit_logs)::int, 0, 'student cannot read audit_logs');

select throws_ok(
  $$insert into internal_marks (reg_no, subject_code, test_name, max_marks, score) values ('DIT23CS001', 'CS502', 'Hack', 50, 50)$$,
  '42501',
  null,
  'student cannot insert marks (FR-STU-13)'
);

-- 3. Faculty (FAC002) tests
set local request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
select is((select count(*) from fee_ledger)::int, 0, 'faculty cannot view fee_ledger (FR-FAC-06)');
select is((select count(*) from fee_payments)::int, 0, 'faculty cannot view fee_payments (FR-FAC-06)');
select is((select count(*) from audit_logs)::int, 0, 'faculty cannot view audit_logs');

-- 4. HOD (FAC001) tests
set local request.jwt.claim.sub = '44444444-4444-4444-4444-444444444444';
select ok(
  (select count(*) from students where dept_code <> 'CSE') = 0,
  'HOD reads only their own department students'
);

-- 5. Admin tests
set local request.jwt.claim.sub = '55555555-5555-5555-5555-555555555555';
select ok(
  (select count(*) from chat_sessions where user_id <> '55555555-5555-5555-5555-555555555555') = 0,
  'admin cannot browse other users chat sessions (FR-ADM-08)'
);

-- 6. Audit logs append-only check (even as postgres/owner)
reset role;
insert into audit_logs (action, table_name, record_key) values ('AUTH_EVENT', 'users', 'test');
select throws_ok(
  $$delete from audit_logs where record_key = 'test'$$,
  null,
  'audit_logs is append-only and cannot be modified or deleted',
  'audit_logs rejects delete (FR-ADM-06)'
);

select * from finish();
rollback;

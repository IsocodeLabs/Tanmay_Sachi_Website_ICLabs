-- Made-up rows for upgrade-rehearsal.mjs: what a database at 0007 may hold, in every state its
-- rules allow and later migrations accept. Nobody here is real. Never run on a real project.
insert into auth.users (id, email)
select ('70000000-0000-4000-8000-00000000000' || n)::uuid, 'staff' || n || '@example.org' from generate_series(1, 4) n;
insert into public.admin_users (id, email, display_name, role, is_active) values
  ('70000000-0000-4000-8000-000000000001', 'staff1@example.org', 'Rehearsal administrator', 'administrator', true),
  ('70000000-0000-4000-8000-000000000002', 'staff2@example.org', 'Rehearsal editor', 'editor', true),
  ('70000000-0000-4000-8000-000000000003', 'staff3@example.org', 'Rehearsal former administrator', 'administrator', false),
  ('70000000-0000-4000-8000-000000000004', 'staff4@example.org', 'Rehearsal former editor', 'editor', false);

-- What seed.sql held when 0007 was the newest migration.
insert into public.credentials (key) values ('12ab'), ('80g'), ('csr1'), ('fcra'), ('pan'), ('section8');
insert into public.feature_flags (key, note) values ('outbound_alerts', 'x'), ('live_ingestion', 'x'), ('search_indexing', 'x'), ('retention_job', 'x');

-- Pictures: no consent, consent held but not published, published in one and in both languages, consent withdrawn.
insert into public.media (id, storage_path, public_path, content_hash, mime_type, width, height, variants, alt_text, caption, art_direction, consent_status, consent_reference, is_published, published_at, published_locales, created_by) values
  ('71000000-0000-4000-8000-000000000001', 'r/1.webp', null, null, null, null, null, '{}', '{"en":"No consent yet"}', null, null, 'missing', null, false, null, '{}', null),
  ('71000000-0000-4000-8000-000000000002', 'r/2.webp', null, 'h2', 'image/webp', 800, 600, '{}', '{"en":"Held, not published","hi":"हिंदी"}', '{"en":"Caption"}', '"a note, not an object"', 'held', 'PAPER-2', false, null, '{}', '70000000-0000-4000-8000-000000000002'),
  ('71000000-0000-4000-8000-000000000003', 'r/3.webp', 'rehearsal/3', 'h3', 'image/webp', 800, 600, '{"800":"rehearsal/3/800.webp"}', '{"en":"Published in English"}', null, '{"rehearsal.slot":"wide"}', 'held', 'PAPER-3', true, '2026-10-01Z', '{en}', '70000000-0000-4000-8000-000000000002'),
  ('71000000-0000-4000-8000-000000000004', 'r/4.webp', 'rehearsal/4', 'h4', 'image/webp', 800, 600, '{"800":"rehearsal/4/800.webp"}', '{"en":"Published in both","hi":"हिंदी"}', null, null, 'held', 'PAPER-4', true, '2026-10-02Z', '{en,hi}', '70000000-0000-4000-8000-000000000001'),
  ('71000000-0000-4000-8000-000000000005', 'r/5.webp', 'rehearsal/5', 'h5', 'image/webp', 800, 600, '{}', '{"en":"Consent withdrawn"}', null, null, 'withdrawn', 'PAPER-5', false, '2026-10-03Z', '{}', null);
insert into public.credentials (key, value, granted_at, public_note, is_granted, certificate_media_id, updated_by) values
  ('cin', 'REHEARSAL-CIN', '2023-01-01', '{"en":"Rehearsal"}', true, '71000000-0000-4000-8000-000000000004', '70000000-0000-4000-8000-000000000001');
insert into public.team_members (name, role, photo_media_id, is_grievance_officer, position, is_published, published_at) values
  ('Rehearsal Published', '{"en":"Trustee"}', '71000000-0000-4000-8000-000000000003', true, 1, true, now()),
  ('Rehearsal Draft', '{"en":"Trustee","hi":"न्यासी"}', '71000000-0000-4000-8000-000000000001', false, 2, false, null);
insert into public.values (title, description, position, is_published, published_at) values
  ('{"en":"Published"}', '{"en":"Text"}', 1, true, now()), ('{"en":"Draft"}', '{"en":"Text"}', 2, false, null);
insert into public.metrics (key, label, value, unit, source_name, source_url, verified_at, verified_by, is_published, published_at) values
  ('women_supported', '{"en":"Women supported"}', 12, null, 'Register', 'https://example.org/register', now(), '70000000-0000-4000-8000-000000000001', true, now()),
  ('districts', '{"en":"Districts"}', null, null, null, null, null, null, false, null);
insert into public.documents (kind, title, period, media_id) values
  ('annual_report', '{"en":"Draft with a picture"}', '2024-25', '71000000-0000-4000-8000-000000000002'), ('other', '{"en":"Draft"}', null, null);
insert into public.unproven_claims (claim, why, position, is_published) values ('{"en":"Published"}', '{"en":"Why"}', 1, true), ('{"en":"Draft"}', null, 2, false);

insert into public.pillars (id, slug, status, position, hero_media_id, is_published, published_at) values
  ('72000000-0000-4000-8000-000000000001', 'rehearsal-pillar', 'active', 1, '71000000-0000-4000-8000-000000000004', true, now()),
  ('72000000-0000-4000-8000-000000000002', 'rehearsal-pillar-draft', 'planned', 2, null, false, null);
insert into public.pillar_translations (pillar_id, locale, title, spine, summary, body, status, ai_drafted, approved_by, approved_at) values
  ('72000000-0000-4000-8000-000000000001', 'en', 'Pillar', 'Spine', 'Summary', '{"text":"Body"}', 'published', false, '70000000-0000-4000-8000-000000000001', now()),
  ('72000000-0000-4000-8000-000000000001', 'hi', 'स्तंभ', null, null, null, 'draft', true, null, null),
  ('72000000-0000-4000-8000-000000000002', 'en', 'Draft pillar', null, null, null, 'reviewed', false, null, null);

-- Projects: published and active, draft, completed but not published, withdrawn. Objectives go in first: publishing closes them.
insert into public.projects (id, slug, pillar_id, status, progress_percent, location, hero_media_id, is_featured, published_at) values
  ('73000000-0000-4000-8000-000000000001', 'rehearsal-active', '72000000-0000-4000-8000-000000000001', 'active', 40, '{"en":"Rehearsal town"}', '71000000-0000-4000-8000-000000000003', true, null),
  ('73000000-0000-4000-8000-000000000002', 'rehearsal-draft', null, 'upcoming', null, null, null, false, null),
  ('73000000-0000-4000-8000-000000000003', 'rehearsal-completed-draft', null, 'completed', 100, null, null, false, null),
  ('73000000-0000-4000-8000-000000000004', 'rehearsal-withdrawn', null, 'active', 10, null, null, false, '2026-10-05Z');
insert into public.project_objectives (project_id, position, body, locked_at) values
  ('73000000-0000-4000-8000-000000000001', 1, '{"en":"First"}', null), ('73000000-0000-4000-8000-000000000001', 2, '{"en":"Second"}', null),
  ('73000000-0000-4000-8000-000000000002', 1, '{"en":"Open"}', null), ('73000000-0000-4000-8000-000000000004', 1, '{"en":"Closed"}', '2026-10-05Z');
update public.projects set is_published = true, published_at = now() where slug = 'rehearsal-active';
insert into public.project_objective_additions (project_id, body, added_by) values
  ('73000000-0000-4000-8000-000000000001', '{"en":"Added later"}', '70000000-0000-4000-8000-000000000001');
insert into public.project_translations (project_id, locale, title, summary, body, unknowns, status, approved_by, approved_at) values
  ('73000000-0000-4000-8000-000000000001', 'en', 'Active project', 'Summary', '{"text":"Body"}', '{"text":"Unknown"}', 'published', '70000000-0000-4000-8000-000000000001', now()),
  ('73000000-0000-4000-8000-000000000002', 'en', 'Draft project', null, null, null, 'draft', null, null);
insert into public.project_cost_lines (id, project_id, label, unit_cost_paise, quantity) values
  ('74000000-0000-4000-8000-000000000001', '73000000-0000-4000-8000-000000000001', '{"en":"Machine"}', 500000, 10);
insert into public.giving_tiers (id, project_id, cost_line_id, units, amount_override_paise, override_reason, overridden_by, overridden_at) values
  ('74000000-0000-4000-8000-000000000002', '73000000-0000-4000-8000-000000000001', '74000000-0000-4000-8000-000000000001', 1, null, null, null, null),
  ('74000000-0000-4000-8000-000000000003', '73000000-0000-4000-8000-000000000001', '74000000-0000-4000-8000-000000000001', 2, 900000, 'Rounded', '70000000-0000-4000-8000-000000000001', now());

insert into public.articles (id, slug, kind, read_minutes, related_article_ids, hero_media_id, is_published, published_at) values
  ('75000000-0000-4000-8000-000000000001', 'rehearsal-guide', 'guide', 5, '{75000000-0000-4000-8000-000000000002}', '71000000-0000-4000-8000-000000000003', true, now()),
  ('75000000-0000-4000-8000-000000000002', 'rehearsal-research', 'research', null, '{}', null, false, null),
  ('75000000-0000-4000-8000-000000000003', 'rehearsal-note', 'field_note', 1, '{}', null, false, null);
insert into public.article_translations (article_id, locale, title, summary, body, toc, sources, status, approved_by, approved_at) values
  ('75000000-0000-4000-8000-000000000001', 'en', 'Guide', 'Summary', '{"text":"Body"}', '[]', '[{"title":"Source","url":"https://example.org"}]', 'published', '70000000-0000-4000-8000-000000000001', now()),
  ('75000000-0000-4000-8000-000000000001', 'hi', 'गाइड', null, null, null, null, 'draft', null, null),
  ('75000000-0000-4000-8000-000000000002', 'en', 'Research', null, null, null, null, 'reviewed', null, null);
insert into public.article_feedback (article_id, locale, helpful, comment) values
  ('75000000-0000-4000-8000-000000000001', 'en', true, null), ('75000000-0000-4000-8000-000000000001', 'hi', false, 'Too long');
insert into public.pages (id, key, is_published, published_at) values
  ('76000000-0000-4000-8000-000000000001', 'rehearsal-page', true, now()), ('76000000-0000-4000-8000-000000000002', 'rehearsal-page-draft', false, null);
insert into public.page_translations (page_id, locale, title, body, status, approved_by, approved_at) values
  ('76000000-0000-4000-8000-000000000001', 'en', 'Page', '{"text":"Body"}', 'published', '70000000-0000-4000-8000-000000000001', now()),
  ('76000000-0000-4000-8000-000000000002', 'en', 'Draft page', null, 'draft', null, null);

-- Schemes in every status, fresh and overdue, published and not; one with wording 0010 now refuses on saving.
insert into public.sources (id, name, base_url, access_method, licence, adapter_key, health_status, last_success_at, is_enabled) values
  ('77000000-0000-4000-8000-000000000001', 'Rehearsal source', 'https://example.org', 'manual', 'Rehearsal', 'rehearsal', 'healthy', now(), false),
  ('77000000-0000-4000-8000-000000000002', 'Rehearsal feed', 'https://example.org/feed', 'feed', 'Rehearsal', 'rehearsal-feed', 'failing', null, false);
insert into public.source_runs (id, source_id, finished_at, status, counts, error) values
  ('77000000-0000-4000-8000-000000000011', '77000000-0000-4000-8000-000000000001', now(), 'succeeded', '{"new":1}', null),
  ('77000000-0000-4000-8000-000000000012', '77000000-0000-4000-8000-000000000002', now(), 'failed', '{}', 'refused'),
  ('77000000-0000-4000-8000-000000000013', '77000000-0000-4000-8000-000000000002', null, 'running', '{}', null);
insert into public.source_records (id, source_id, external_id, current_hash) values
  ('77000000-0000-4000-8000-000000000021', '77000000-0000-4000-8000-000000000001', 'x-1', 'h');
insert into public.source_record_versions (record_id, run_id, content_hash, payload) values
  ('77000000-0000-4000-8000-000000000021', '77000000-0000-4000-8000-000000000011', 'h', '{"title":"x"}');
insert into public.schemes (id, slug, title, summary, status, state, category, fields, source_record_id, source_name, source_url, licence, fetched_at, verified_at, verifying_editor, women_relevance, is_published, published_at) values
  ('78000000-0000-4000-8000-000000000001', 'rehearsal-open', 'Open scheme', 'Who it is for', 'open', 'central', 'loan', '{"documents":["ID"]}', '77000000-0000-4000-8000-000000000021', 'Source', 'https://example.org/1', 'L', now(), now(), '70000000-0000-4000-8000-000000000002', 'women_only', true, now()),
  ('78000000-0000-4000-8000-000000000002', 'rehearsal-overdue', 'Overdue scheme', null, 'changed', 'IN-HR', null, '{}', null, 'Source', 'http://example.org/2', null, null, now() - interval '120 days', '70000000-0000-4000-8000-000000000003', 'women_priority', true, now()),
  ('78000000-0000-4000-8000-000000000003', 'rehearsal-shut', 'Shut scheme', null, 'shut', 'IN-DL', null, '{}', null, 'Source', 'https://example.org/3', null, null, now(), '70000000-0000-4000-8000-000000000002', 'general', true, now()),
  ('78000000-0000-4000-8000-000000000004', 'rehearsal-draft', 'Draft scheme', null, 'soon', 'central', null, '{}', null, null, null, null, null, null, null, null, false, null),
  ('78000000-0000-4000-8000-000000000005', 'rehearsal-wording', 'Old wording', 'You are eligible for this loan', 'open', 'central', null, '{}', null, null, null, null, null, null, null, null, false, null);
insert into public.scheme_translations (scheme_id, locale, title, summary, body, status, approved_by, approved_at) values
  ('78000000-0000-4000-8000-000000000001', 'en', 'Open scheme', 'Summary', '{"text":"Body"}', 'published', '70000000-0000-4000-8000-000000000001', now()),
  ('78000000-0000-4000-8000-000000000001', 'hi', 'खुली योजना', null, null, 'draft', null, null);
insert into public.scheme_tranches (scheme_id, position, label, min_paise, max_paise, raw_text) values
  ('78000000-0000-4000-8000-000000000001', 1, '{"en":"Small"}', 0, 5000000, null), ('78000000-0000-4000-8000-000000000001', 2, '{"en":"Other"}', null, null, '{"en":"As decided"}');
insert into public.scheme_revisions (scheme_id, changed_fields, prev, next, source_of_change, reviewer, decision) values
  ('78000000-0000-4000-8000-000000000001', '{title}', '{"title":"Old"}', '{"title":"Open scheme"}', 'editor', '70000000-0000-4000-8000-000000000002', 'accepted'),
  ('78000000-0000-4000-8000-000000000001', '{status}', null, null, 'ingestion', null, 'auto');
insert into public.change_signals (scheme_id, source_record_id, kind, detail, status, reviewed_by, reviewed_at) values
  ('78000000-0000-4000-8000-000000000001', '77000000-0000-4000-8000-000000000021', 'changed', '{"proposed":{"title":"New"}}', 'open', null, null),
  (null, '77000000-0000-4000-8000-000000000021', 'new', '{}', 'dismissed', '70000000-0000-4000-8000-000000000002', now()),
  ('78000000-0000-4000-8000-000000000002', null, 'conflict', '{}', 'accepted', '70000000-0000-4000-8000-000000000002', now());
insert into public.attributions (scheme_id, source_name, source_url, licence, fetched_at) values
  ('78000000-0000-4000-8000-000000000001', 'Source', 'https://example.org/1', 'L', now());

insert into public.leads (source_page, locale, enquiry_type, name, organisation, email, phone, message, consent_notice_version, assigned_owner, status) values
  ('/en/contact', 'en', 'csr_partnership', 'Visitor One', 'Company', 'one@example.org', null, 'Hello', 'v1', null, 'new'),
  ('/hi/contact', 'hi', 'scheme_help', 'आगंतुक', null, null, '98 00', 'नमस्ते', 'v1', '70000000-0000-4000-8000-000000000002', 'in_progress'),
  ('/en/contact', 'en', 'other', 'Visitor Three', null, 'three@example.org', '1', 'Bye', 'v1', '70000000-0000-4000-8000-000000000004', 'closed');
insert into public.newsletter_subscribers (email, locale, consent_notice_version, confirm_token_hash, token_expires_at, confirmed_at, unsubscribed_at) values
  ('waiting@example.org', 'en', 'v1', 'r1', now() + interval '7 days', null, null), ('Confirmed@Example.org', 'hi', 'v1', null, null, now(), null),
  ('confirmed@example.org', 'en', 'v1', 'r2', now() - interval '7 days', null, null), ('stopped@example.org', 'en', 'v1', null, null, now(), now());
insert into public.alert_subscriptions (id, channel, address, locale, states, categories, consent_notice_version, confirm_token_hash, token_expires_at, double_opt_in_confirmed, confirmed_at, unsubscribed_at) values
  ('79000000-0000-4000-8000-000000000001', 'email', 'alerts@example.org', 'en', '{central,IN-HR}', '{loan}', 'v1', null, null, true, now(), null),
  ('79000000-0000-4000-8000-000000000002', 'whatsapp', '+911234567890', 'hi', '{}', '{}', 'v1', 'r3', now(), false, null, null),
  ('79000000-0000-4000-8000-000000000003', 'sms', '+911234567890', 'hi', '{IN-DL}', '{}', 'v1', null, null, true, now(), now());
insert into public.notification_events (id, scheme_id, kind) values
  ('79000000-0000-4000-8000-000000000011', '78000000-0000-4000-8000-000000000001', 'scheme_opened'), ('79000000-0000-4000-8000-000000000012', null, 'scheme_shut');
insert into public.outbox (event_id, subscription_id, channel, status, provider_message_id, attempts, last_error, accepted_at) values
  ('79000000-0000-4000-8000-000000000011', '79000000-0000-4000-8000-000000000001', 'email', 'accepted', 'm1', 1, null, now()),
  ('79000000-0000-4000-8000-000000000011', '79000000-0000-4000-8000-000000000002', 'whatsapp', 'failed', null, 3, 'refused', null),
  ('79000000-0000-4000-8000-000000000011', '79000000-0000-4000-8000-000000000003', 'sms', 'skipped', null, 0, null, null),
  ('79000000-0000-4000-8000-000000000012', '79000000-0000-4000-8000-000000000001', 'email', 'pending', null, 0, null, null);

insert into public.donation_intents (id, amount_paise, frequency, project_id, giving_tier_id, name, email, address, marketing_consent, consent_notice_version, locale) values
  ('7a000000-0000-4000-8000-000000000001', 100000, 'once', '73000000-0000-4000-8000-000000000001', '74000000-0000-4000-8000-000000000002', 'Donor One', 'donor1@example.org', 'Somewhere', true, 'v1', 'en'),
  ('7a000000-0000-4000-8000-000000000002', 50000, 'monthly', null, null, 'दाता', 'donor2@example.org', null, false, 'v1', 'hi');
insert into public.donations (intent_id, razorpay_payment_id, amount_paise, payment_status, offline_flag, receipt_number, received_at, audit_note, created_by) values
  ('7a000000-0000-4000-8000-000000000001', 'pay_rehearsal1', 100000, 'captured', false, 'OLD/1', now(), null, null),
  ('7a000000-0000-4000-8000-000000000001', 'pay_rehearsal2', 25000, 'refunded', false, null, now(), null, null),
  ('7a000000-0000-4000-8000-000000000002', 'pay_rehearsal3', 50000, 'failed', false, null, now(), null, null),
  (null, null, 500000, 'offline', true, 'OLD/2', '2026-03-31 20:00Z', 'Cheque', '70000000-0000-4000-8000-000000000001');

insert into public.job_runs (job, finished_at, status) values ('stale', now(), 'succeeded'), ('ingest', null, 'running'), ('ingest', now(), 'failed'), ('alerts', now(), 'skipped');
insert into public.site_settings (key, value, updated_by) values ('rehearsal', '{"on":true}', '70000000-0000-4000-8000-000000000001');
insert into public.seo_fields (path, locale, title, description, og_media_id, noindex) values
  ('/rehearsal', 'en', 'Title', 'Description', '71000000-0000-4000-8000-000000000003', false), ('/rehearsal', 'hi', null, null, '71000000-0000-4000-8000-000000000003', true);
-- Two redirects 0031 would refuse today: a chain, and an outside address nobody ticked.
insert into public.redirects (from_path, to_path, status_code, is_active) values
  ('/rehearsal-a', '/rehearsal-b', 308, true), ('/rehearsal-b', '/schemes', 301, true), ('/rehearsal-c', 'https://example.org/', 302, true), ('/rehearsal-d', '/en', 307, false);
insert into public.link_scan_results (url, found_on, status_code, error) values ('https://example.org/x', '/en/about', 404, null), ('https://example.org/y', '/en/about', null, 'timeout');
insert into public.rate_limits (bucket, key_hash, window_start, hits) values ('contact', repeat('a', 64), now(), 2);
insert into public.search_documents (entity_type, entity_id, locale, path, title, body) values ('scheme', '78000000-0000-4000-8000-000000000001', 'en', '/en/x', 'Open scheme', 'Body');
insert into public.cache_refresh_queue (path, reason, processed_at) values ('/en', 'publish', null), ('/en/schemes', 'stale', now());

CREATE INDEX IF NOT EXISTS idx_admin_logs_admin_user ON public.admin_logs(admin_user_id);
CREATE INDEX IF NOT EXISTS idx_admin_logs_target_user ON public.admin_logs(target_user_id);
CREATE INDEX IF NOT EXISTS idx_caption_segments_transcript ON public.caption_segments(transcript_id);
CREATE INDEX IF NOT EXISTS idx_caption_segments_user ON public.caption_segments(user_id);
CREATE INDEX IF NOT EXISTS idx_credit_tx_account ON public.credit_transactions(credit_account_id);
CREATE INDEX IF NOT EXISTS idx_credit_tx_export ON public.credit_transactions(export_id);
CREATE INDEX IF NOT EXISTS idx_exports_project ON public.exports(project_id);
CREATE INDEX IF NOT EXISTS idx_exports_render_job ON public.exports(render_job_id);
CREATE INDEX IF NOT EXISTS idx_payment_events_user ON public.payment_events(user_id);
CREATE INDEX IF NOT EXISTS idx_render_jobs_project ON public.render_jobs(project_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_plan ON public.subscriptions(plan_code);
CREATE INDEX IF NOT EXISTS idx_transcript_words_project ON public.transcript_words(project_id);
CREATE INDEX IF NOT EXISTS idx_transcript_words_transcript ON public.transcript_words(transcript_id);
CREATE INDEX IF NOT EXISTS idx_transcript_words_user ON public.transcript_words(user_id);
CREATE INDEX IF NOT EXISTS idx_transcripts_user ON public.transcripts(user_id);

CREATE POLICY payment_events_no_client ON public.payment_events FOR ALL USING (FALSE);
CREATE POLICY admin_logs_no_client ON public.admin_logs FOR ALL USING (FALSE);

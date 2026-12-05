import { supabase } from "@/lib/supabase";

export interface DiscussionTopic {
  id: string;
  title: string;
  description?: string;
  round_name?: string;
  status: string;
  document_url?: string | null;
  document_name?: string | null;
  document_mime_type?: string | null;
  document_size_bytes?: number | null;
  document_uploaded_at?: string | null;
}

export interface DiscussionReportPayload {
  group_id: string;
  meeting_id?: string | null;
  topic_id?: string | null;
  subcity?: string;
  branch?: string;
  year?: string;
  institution_name?: string;
  agenda_topic: string;
  introduction?: string;
  families_count: number;
  families_discussed: number;
  families_not_discussed: number;
  members_male_count: number;
  members_female_count: number;
  members_total_count: number;
  discussed_male_count: number;
  discussed_female_count: number;
  discussed_total_count: number;
  not_discussed_male_count: number;
  not_discussed_female_count: number;
  not_discussed_total_count: number;
  main_ideas_strengths: string;
  main_ideas_weaknesses: string;
  questions_raised: string;
  conclusion_agreements: string;
  dissenting_opinions?: string;
  trend_positive?: string;
  trend_negative?: string;
  summary?: string;
  prepared_by: string;
  responsibility_role?: string;
  signature?: string;
  report_date: string;
  status?: string;
  // Post-Meeting Live Camera Crowd Proof
  live_verification_photo_url?: string | null;
  detected_headcount?: number | null;
  recorded_attendance_count?: number | null;
  headcount_difference?: number | null;
  headcount_match_status?: "MATCHED" | "MISMATCH_FLAGGED" | "NOT_CAPTURED" | null;
  headcount_captured_at?: string | null;
  headcount_metadata?: Record<string, unknown> | null;
}

export interface DiscussionReportRecord extends DiscussionReportPayload {
  id: string;
  created_at: string;
  updated_at: string;
}

export const DiscussionReportService = {
  async getActiveTopics(): Promise<DiscussionTopic[]> {
    try {
      const { data, error } = await supabase
        .from("discussion_topics")
        .select("*")
        .eq("status", "ACTIVE")
        .order("created_at", { ascending: false })
        .limit(50);

      if (error || !data) return [];
      return data as DiscussionTopic[];
    } catch {
      return [];
    }
  },

  async submitReport(
    payload: DiscussionReportPayload,
  ): Promise<{ data?: DiscussionReportRecord; error?: string }> {
    try {
      const baseRow: Record<string, unknown> = {
        group_id: payload.group_id,
        meeting_id: payload.meeting_id || null,
        topic_id: payload.topic_id || null,
        subcity: payload.subcity || "አቃቂ ቃሊቲ",
        branch:
          payload.branch || "የአቃቂ ቃሊቲ ክ/ከተማ ብልጽግና ፓርቲ ሴቶች ክንፍ ቅ/ፅ/ቤት",
        year: payload.year || "2018 ዓ.ም",
        institution_name: payload.institution_name || "ሴቶች ክንፍ",
        agenda_topic: payload.agenda_topic.trim(),
        introduction: payload.introduction?.trim() || "-",
        families_count: payload.families_count ?? 1,
        families_discussed: payload.families_discussed ?? 1,
        families_not_discussed: payload.families_not_discussed ?? 0,
        members_male_count: payload.members_male_count ?? 0,
        members_female_count: payload.members_female_count,
        members_total_count: payload.members_total_count,
        discussed_male_count: payload.discussed_male_count ?? 0,
        discussed_female_count: payload.discussed_female_count,
        discussed_total_count: payload.discussed_total_count,
        not_discussed_male_count: payload.not_discussed_male_count ?? 0,
        not_discussed_female_count: payload.not_discussed_female_count,
        not_discussed_total_count: payload.not_discussed_total_count,
        main_ideas_strengths: payload.main_ideas_strengths.trim(),
        main_ideas_weaknesses: payload.main_ideas_weaknesses.trim(),
        questions_raised: payload.questions_raised.trim(),
        conclusion_agreements: payload.conclusion_agreements.trim(),
        dissenting_opinions: payload.dissenting_opinions?.trim() || "-",
        trend_positive: payload.trend_positive?.trim() || "-",
        trend_negative: payload.trend_negative?.trim() || "-",
        summary: payload.summary?.trim() || "-",
        prepared_by: payload.prepared_by.trim(),
        responsibility_role: payload.responsibility_role || "የቤተሰብ ሰብሳቢ",
        signature: payload.signature || "PIN_AND_LIVE_CAMERA_VERIFIED",
        report_date:
          payload.report_date || new Date().toISOString().split("T")[0],
        status: payload.status || "SUBMITTED",
      };

      const extendedRow = {
        ...baseRow,
        live_verification_photo_url: payload.live_verification_photo_url ?? null,
        detected_headcount: payload.detected_headcount ?? null,
        recorded_attendance_count: payload.recorded_attendance_count ?? null,
        headcount_difference: payload.headcount_difference ?? null,
        headcount_match_status: payload.headcount_match_status ?? null,
        headcount_captured_at: payload.headcount_captured_at ?? null,
        headcount_metadata: payload.headcount_metadata ?? null,
      };

      let insertRes = await supabase
        .from("discussion_reports")
        .insert(extendedRow)
        .select()
        .single();

      // Backwards-compatible retry if the new live-headcount columns aren't migrated yet
      if (
        insertRes.error &&
        /column .* of relation "discussion_reports" does not exist/i.test(
          insertRes.error.message,
        )
      ) {
        insertRes = await supabase
          .from("discussion_reports")
          .insert(baseRow)
          .select()
          .single();
      }

      if (insertRes.error || !insertRes.data) {
        return {
          error: insertRes.error?.message || "Failed to submit report",
        };
      }

      if (payload.meeting_id) {
        const nowIso = new Date().toISOString();
        const meetingSummary =
          payload.summary?.trim() ||
          payload.agenda_topic?.trim() ||
          "የቤተሰብ ውይይት ሪፖርት ቀርቦ ስብሰባው በተሳካ ሁኔታ ተጠናቋል።";

        await supabase
          .from("meetings")
          .update({
            status: "COMPLETED",
            actual_end_at: nowIso,
            updated_at: nowIso,
          })
          .eq("id", payload.meeting_id);

        await supabase
          .from("attendance_records")
          .update({ status: "COMPLETED", updated_at: nowIso })
          .eq("meeting_id", payload.meeting_id)
          .in("status", ["CHECKED_IN", "COMPLETED"]);

        await supabase
          .from("attendance_records")
          .update({ status: "ABSENT", updated_at: nowIso })
          .eq("meeting_id", payload.meeting_id)
          .in("status", ["INVITED", "PENDING", "WAITING"]);

        const { data: userData } = await supabase.auth.getUser();
        await supabase.rpc("rpc_complete_meeting", {
          p_meeting_id: payload.meeting_id,
          p_summary: meetingSummary,
          p_decisions: [],
          p_action_items: [],
          p_actor_id: userData?.user?.id || null,
        });
      }

      return { data: insertRes.data as DiscussionReportRecord };
    } catch (err) {
      return {
        error:
          err instanceof Error ? err.message : "Unknown report submission error",
      };
    }
  },

  async getReportByMeetingId(
    meetingId: string,
  ): Promise<DiscussionReportRecord | null> {
    try {
      const { data, error } = await supabase
        .from("discussion_reports")
        .select("*")
        .eq("meeting_id", meetingId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error || !data) return null;
      return data as DiscussionReportRecord;
    } catch {
      return null;
    }
  },

  async getGroupReports(groupId: string): Promise<DiscussionReportRecord[]> {
    try {
      const { data, error } = await supabase
        .from("discussion_reports")
        .select("*")
        .eq("group_id", groupId)
        .order("report_date", { ascending: false })
        .limit(100);

      if (error || !data) return [];
      return data as DiscussionReportRecord[];
    } catch {
      return [];
    }
  },
};

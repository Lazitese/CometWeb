import { supabase } from "@/lib/supabase";

export interface MemberMeetingInfo {
  meetingId: string;
  title: string;
  status: "ACTIVE" | "CHECKOUT_PENDING" | "UPCOMING" | "COMPLETED";
  actual_start_at?: string;
  hasCheckedIn: boolean;
  hasCheckedOut: boolean;
  location_radius_meters: number;
  latitude?: number;
  longitude?: number;
}

export interface AttendanceHistoryItem {
  id: string;
  meeting_id: string;
  meeting_title: string;
  meeting_date: string;
  check_in_at?: string;
  check_out_at?: string;
  status: "COMPLETED" | "CHECKED_IN" | "INCOMPLETE" | "ABSENT";
  check_in_method?: string;
}

export const MemberService = {
  async getActiveOrUpcomingMeeting(
    groupId: string,
    memberId: string,
  ): Promise<MemberMeetingInfo | null> {
    try {
      const { data: activeMeetings } = await supabase
        .from("meetings")
        .select(
          "id, title, status, actual_start_at, location_radius_meters, latitude, longitude",
        )
        .eq("group_id", groupId)
        .in("status", ["ACTIVE", "CHECKOUT_PENDING"])
        .order("created_at", { ascending: false })
        .limit(1);

      if (activeMeetings && activeMeetings.length > 0) {
        const m = activeMeetings[0];
        const { data: record } = await supabase
          .from("attendance_records")
          .select("check_in_at, check_out_at, status")
          .eq("meeting_id", m.id)
          .eq("member_id", memberId)
          .maybeSingle();

        return {
          meetingId: m.id,
          title: m.title || "መደበኛ ስብሰባ (Regular Group Meeting)",
          status: m.status,
          actual_start_at: m.actual_start_at,
          hasCheckedIn: Boolean(record?.check_in_at),
          hasCheckedOut: Boolean(record?.check_out_at),
          location_radius_meters: m.location_radius_meters || 50,
          latitude: m.latitude ?? undefined,
          longitude: m.longitude ?? undefined,
        };
      }

      const { data: draftMeetings } = await supabase
        .from("meetings")
        .select(
          "id, title, status, scheduled_start_at, created_at, location_radius_meters, latitude, longitude",
        )
        .eq("group_id", groupId)
        .eq("status", "DRAFT")
        .order("scheduled_start_at", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: false })
        .limit(1);

      if (draftMeetings && draftMeetings.length > 0) {
        const draft = draftMeetings[0];
        return {
          meetingId: draft.id,
          title: draft.title || "መደበኛ ስብሰባ (Scheduled Meeting)",
          status: "UPCOMING",
          actual_start_at: draft.scheduled_start_at || draft.created_at,
          hasCheckedIn: false,
          hasCheckedOut: false,
          location_radius_meters: draft.location_radius_meters || 50,
          latitude: draft.latitude ?? undefined,
          longitude: draft.longitude ?? undefined,
        };
      }

      const { data: occ } = await supabase
        .from("meeting_occurrences")
        .select("id, expected_start_at")
        .eq("group_id", groupId)
        .gte("expected_start_at", new Date(Date.now() - 7200000).toISOString())
        .order("expected_start_at", { ascending: true })
        .limit(1);

      if (occ && occ.length > 0) {
        return {
          meetingId: occ[0].id,
          title: "መደበኛ ሳምንታዊ ስብሰባ",
          status: "UPCOMING",
          actual_start_at: occ[0].expected_start_at,
          hasCheckedIn: false,
          hasCheckedOut: false,
          location_radius_meters: 50,
        };
      }

      return null;
    } catch {
      return null;
    }
  },

  async checkIn(params: {
    meetingId: string;
    memberId: string;
    token?: string;
    latitude: number;
    longitude: number;
    accuracy: number;
    timestamp: number;
  }): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await supabase.rpc("rpc_check_in_member", {
        p_meeting_id: params.meetingId,
        p_member_id: params.memberId,
        p_token: params.token || null,
        p_lat: params.latitude,
        p_lon: params.longitude,
        p_accuracy: params.accuracy,
        p_method: "QR_GPS",
        p_device_id: "WEB_BROWSER",
      });

      if (error) return { success: false, error: error.message };
      return { success: true };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Check-in failed",
      };
    }
  },

  async checkOut(params: {
    meetingId: string;
    memberId: string;
    token?: string;
    latitude: number;
    longitude: number;
    accuracy: number;
    timestamp: number;
  }): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await supabase.rpc("rpc_check_out_member", {
        p_meeting_id: params.meetingId,
        p_member_id: params.memberId,
        p_token: params.token || null,
        p_lat: params.latitude,
        p_lon: params.longitude,
        p_accuracy: params.accuracy,
        p_method: "QR_GPS",
        p_device_id: "WEB_BROWSER",
      });

      if (error) return { success: false, error: error.message };
      return { success: true };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Check-out failed",
      };
    }
  },

  async getAttendanceHistory(memberId: string): Promise<AttendanceHistoryItem[]> {
    try {
      const { data, error } = await supabase
        .from("attendance_records")
        .select(
          `
          id,
          meeting_id,
          check_in_at,
          check_out_at,
          status,
          check_in_method,
          meetings:meeting_id (
            title,
            created_at,
            actual_start_at
          )
        `,
        )
        .eq("member_id", memberId)
        .order("created_at", { ascending: false })
        .limit(50);

      if (error || !data) return [];

      return data.map((item: any) => ({
        id: item.id,
        meeting_id: item.meeting_id,
        meeting_title: item.meetings?.title || "የቡድን ስብሰባ",
        meeting_date:
          item.meetings?.actual_start_at ||
          item.meetings?.created_at ||
          new Date().toISOString(),
        check_in_at: item.check_in_at
          ? new Date(item.check_in_at).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })
          : undefined,
        check_out_at: item.check_out_at
          ? new Date(item.check_out_at).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })
          : undefined,
        status: item.status,
        check_in_method: item.check_in_method,
      }));
    } catch {
      return [];
    }
  },
};

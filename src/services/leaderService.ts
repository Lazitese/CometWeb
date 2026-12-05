import { supabase } from "@/lib/supabase";
import {
  DEFAULT_VENUE_RADIUS_METERS,
  evaluateLocationAgainstVenue,
  type LocationCheckStatus,
} from "@/lib/geo";

export interface LeaderMeeting {
  id: string;
  title: string;
  meeting_type: "SCHEDULED" | "EXTRA";
  status: "ACTIVE" | "CHECKOUT_PENDING" | "COMPLETED" | "DRAFT";
  scheduled_start_at?: string;
  actual_start_at?: string;
  actual_end_at?: string;
  latitude?: number;
  longitude?: number;
  location_radius_meters: number;
  location_name?: string;
  agenda?: string;
  group_id: string;
  start_location_latitude?: number | null;
  start_location_longitude?: number | null;
  start_location_distance_meters?: number | null;
  start_location_status?: LocationCheckStatus | string | null;
  start_location_accuracy?: number | null;
  end_location_latitude?: number | null;
  end_location_longitude?: number | null;
  end_location_distance_meters?: number | null;
  end_location_status?: LocationCheckStatus | string | null;
  duration_seconds?: number | null;
  live_verification_photo_url?: string | null;
  detected_headcount?: number | null;
  recorded_attendance_count?: number | null;
  headcount_difference?: number | null;
  headcount_match_status?: "MATCHED" | "MISMATCH_FLAGGED" | "NOT_CAPTURED" | null;
  topic_id?: string | null;
  document_url?: string | null;
  document_name?: string | null;
  document_mime_type?: string | null;
}

export interface LocationChangeRequest {
  id: string;
  group_id: string;
  requested_latitude: number;
  requested_longitude: number;
  requested_accuracy?: number | null;
  distance_from_current_meters?: number | null;
  reason?: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  review_notes?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

export interface GroupMemberItem {
  id: string;
  full_name: string;
  unique_member_id: string;
  phone_number?: string;
  status: "ACTIVE" | "SUSPENDED" | "REMOVED";
  attendance_rate: number;
  has_pin: boolean;
  role_in_family?: string;
  gender?: string;
  woreda?: string;
}

export interface DynamicTokenResponse {
  token: string;
  phase: "CHECK_IN" | "CHECK_OUT";
  meeting_id: string;
  expires_at: string;
}

export interface LiveCrowdProofResult {
  photoUrl: string;
  detectedCount: number;
  recordedAttendanceCount: number;
  difference: number;
  matchStatus: "MATCHED" | "MISMATCH_FLAGGED";
  capturedAt: string;
  metadata: Record<string, unknown>;
}

export const LeaderService = {
  async getActiveMeetings(groupId: string): Promise<LeaderMeeting[]> {
    const { data } = await supabase
      .from("meetings")
      .select("*")
      .eq("group_id", groupId)
      .in("status", ["ACTIVE", "CHECKOUT_PENDING"])
      .order("actual_start_at", { ascending: false });

    return (data as LeaderMeeting[]) || [];
  },

  async getNextOrActiveMeeting(groupId: string): Promise<LeaderMeeting | null> {
    try {
      const active = await this.getActiveMeetings(groupId);
      if (active.length > 0) return active[0];

      const { data: occurrences } = await supabase
        .from("meeting_occurrences")
        .select("*")
        .eq("group_id", groupId)
        .gte("expected_start_at", new Date(Date.now() - 3600000).toISOString())
        .order("expected_start_at", { ascending: true })
        .limit(1);

      if (occurrences && occurrences.length > 0) {
        const occ = occurrences[0];
        return {
          id: occ.id,
          title: "መደበኛ ሳምንታዊ ስብሰባ (Weekly Regular Meeting)",
          meeting_type: "SCHEDULED",
          status: "DRAFT",
          scheduled_start_at: occ.expected_start_at,
          location_radius_meters: DEFAULT_VENUE_RADIUS_METERS,
          group_id: groupId,
        };
      }
      return null;
    } catch {
      return null;
    }
  },

  async startMeeting(params: {
    groupId: string;
    leaderId: string;
    title: string;
    agenda?: string;
    latitude?: number;
    longitude?: number;
    accuracy?: number;
    source?: "gps" | "wifi" | "fallback";
    locationName?: string;
    registeredLat?: number | null;
    registeredLon?: number | null;
    registeredRadiusMeters?: number | null;
    occurrenceId?: string;
    meetingType?: "SCHEDULED" | "EXTRA";
    topicId?: string;
  }): Promise<{
    meetingId?: string;
    startLocationStatus?: LocationCheckStatus;
    startDistanceMeters?: number | null;
    error?: string;
  }> {
    try {
      const active = await this.getActiveMeetings(params.groupId);
      if (active.length > 0) {
        return {
          meetingId: active[0].id,
          startLocationStatus:
            (active[0].start_location_status as LocationCheckStatus) ||
            undefined,
          startDistanceMeters: active[0].start_location_distance_meters ?? null,
        };
      }

      const venueEval = evaluateLocationAgainstVenue({
        registeredLat: params.registeredLat,
        registeredLon: params.registeredLon,
        registeredRadiusMeters: params.registeredRadiusMeters,
        actualLat: params.latitude,
        actualLon: params.longitude,
        actualAccuracy: params.accuracy,
        source: params.source,
      });

      const { data: userData } = await supabase.auth.getUser();
      const authUserId = userData?.user?.id || null;
      const effectiveRadius =
        params.registeredRadiusMeters || DEFAULT_VENUE_RADIUS_METERS;

      const isFallbackSource = params.source === "fallback";
      const baseRpcArgs = {
        p_occurrence_id: params.occurrenceId || null,
        p_group_id: params.groupId,
        p_leader_id: params.leaderId,
        p_meeting_type: params.meetingType || "SCHEDULED",
        p_title: params.title,
        p_agenda: params.agenda || null,
        p_lat: isFallbackSource ? null : (params.latitude ?? null),
        p_lon: isFallbackSource ? null : (params.longitude ?? null),
        p_radius: effectiveRadius,
        p_actor_id: authUserId,
        p_location_name: params.locationName || null,
      };

      let { data, error } = await supabase.rpc("rpc_start_meeting_v2", {
        ...baseRpcArgs,
        p_accuracy: params.accuracy ?? null,
      });

      // Fallback cleanly to the 11-arg overload if v2 hasn't been applied yet
      if (
        error &&
        /Could not find the function|rpc_start_meeting_v2/i.test(error.message)
      ) {
        const fallback = await supabase.rpc("rpc_start_meeting", baseRpcArgs);
        data = fallback.data;
        error = fallback.error;
      }

      if (error) return { error: error.message };

      const meetingId = data as string;
      if (params.topicId && meetingId) {
        await supabase
          .rpc("rpc_attach_meeting_topic_doc", {
            p_meeting_id: meetingId,
            p_topic_id: params.topicId,
          })
          .then(() => undefined);
      }

      return {
        meetingId,
        startLocationStatus: venueEval.status,
        startDistanceMeters: venueEval.distanceMeters,
      };
    } catch (err: unknown) {
      return {
        error: err instanceof Error ? err.message : "Failed to start meeting",
      };
    }
  },

  async activateDraftMeeting(params: {
    meetingId: string;
    latitude?: number;
    longitude?: number;
    accuracy?: number;
    source?: "gps" | "wifi" | "fallback";
    registeredLat?: number | null;
    registeredLon?: number | null;
    registeredRadiusMeters?: number | null;
  }): Promise<{
    meetingId?: string;
    startLocationStatus?: LocationCheckStatus;
    startDistanceMeters?: number | null;
    error?: string;
  }> {
    try {
      const venueEval = evaluateLocationAgainstVenue({
        registeredLat: params.registeredLat,
        registeredLon: params.registeredLon,
        registeredRadiusMeters: params.registeredRadiusMeters,
        actualLat: params.latitude,
        actualLon: params.longitude,
        actualAccuracy: params.accuracy,
        source: params.source,
      });

      const isFallbackSource = params.source === "fallback";
      const { data, error } = await supabase.rpc("rpc_activate_draft_meeting", {
        p_meeting_id: params.meetingId,
        p_lat: isFallbackSource ? null : (params.latitude ?? null),
        p_lon: isFallbackSource ? null : (params.longitude ?? null),
        p_accuracy: params.accuracy ?? null,
      });

      if (error) return { error: error.message };
      const res = data as {
        success?: boolean;
        meeting_id?: string;
        start_location_status?: LocationCheckStatus;
        start_distance_meters?: number | null;
        error?: string;
      } | null;

      if (res && res.success === false) {
        return { error: res.error || "Failed to start scheduled meeting" };
      }

      return {
        meetingId: res?.meeting_id || params.meetingId,
        startLocationStatus: res?.start_location_status || venueEval.status,
        startDistanceMeters:
          res?.start_distance_meters ?? venueEval.distanceMeters,
      };
    } catch (err: unknown) {
      return {
        error:
          err instanceof Error
            ? err.message
            : "Failed to start scheduled meeting",
      };
    }
  },

  async registerGroupLocation(params: {
    groupId: string;
    latitude: number;
    longitude: number;
    accuracy?: number;
  }): Promise<{ success: boolean; error?: string }> {
    try {
      const { data, error } = await supabase.rpc("rpc_register_group_location", {
        p_group_id: params.groupId,
        p_lat: params.latitude,
        p_lon: params.longitude,
        p_accuracy: params.accuracy ?? null,
      });

      if (error) return { success: false, error: error.message };
      const res = data as { success?: boolean; error?: string } | null;
      if (res && res.success === false) {
        return { success: false, error: res.error || "Failed to register location" };
      }
      return { success: true };
    } catch (err: unknown) {
      return {
        success: false,
        error:
          err instanceof Error ? err.message : "Failed to register venue location",
      };
    }
  },

  async requestLocationChange(params: {
    groupId: string;
    latitude: number;
    longitude: number;
    accuracy?: number;
    reason?: string;
  }): Promise<{
    success: boolean;
    distanceMeters?: number | null;
    error?: string;
  }> {
    try {
      const { data, error } = await supabase.rpc(
        "rpc_request_group_location_change",
        {
          p_group_id: params.groupId,
          p_lat: params.latitude,
          p_lon: params.longitude,
          p_accuracy: params.accuracy ?? null,
          p_reason: params.reason?.trim() || null,
        },
      );

      if (error) return { success: false, error: error.message };
      const res = data as {
        success?: boolean;
        error?: string;
        distance_from_current_meters?: number | null;
      } | null;
      if (res && res.success === false) {
        return {
          success: false,
          error: res.error || "Failed to submit location change request",
        };
      }
      return {
        success: true,
        distanceMeters: res?.distance_from_current_meters ?? null,
      };
    } catch (err: unknown) {
      return {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "Failed to request location change",
      };
    }
  },

  async getLatestLocationChangeRequest(
    groupId: string,
  ): Promise<LocationChangeRequest | null> {
    try {
      const { data, error } = await supabase
        .from("location_change_requests")
        .select("*")
        .eq("group_id", groupId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error || !data) return null;
      return data as LocationChangeRequest;
    } catch {
      return null;
    }
  },

  async generateDynamicToken(
    meetingId: string,
    phase: "CHECK_IN" | "CHECK_OUT" = "CHECK_IN",
  ): Promise<{ tokenData?: DynamicTokenResponse; error?: string }> {
    try {
      const { data, error } = await supabase.rpc(
        "rpc_generate_attendance_token",
        {
          p_meeting_id: meetingId,
          p_phase: phase,
          p_validity_seconds: 25,
        },
      );
      if (error) return { error: error.message };
      return { tokenData: data as DynamicTokenResponse };
    } catch (err: unknown) {
      return {
        error: err instanceof Error ? err.message : "Token generation error",
      };
    }
  },

  async getGroupMeetings(groupId: string): Promise<LeaderMeeting[]> {
    try {
      const { data, error } = await supabase
        .from("meetings")
        .select("*")
        .eq("group_id", groupId)
        .order("created_at", { ascending: false })
        .limit(100);

      if (error || !data) return [];
      return data as LeaderMeeting[];
    } catch {
      return [];
    }
  },

  async getGroupRoster(groupId: string): Promise<GroupMemberItem[]> {
    try {
      // Primary 50k-scale path: single aggregated RPC (no N+1 loop)
      const { data: rpcData, error: rpcErr } = await supabase.rpc(
        "rpc_get_group_roster",
        { p_group_id: groupId },
      );

      if (!rpcErr && Array.isArray(rpcData)) {
        return rpcData.map((row: any) => ({
          id: row.id,
          full_name: row.full_name,
          unique_member_id: row.unique_member_id,
          phone_number: row.phone_number || undefined,
          status: row.status || "ACTIVE",
          attendance_rate: row.attendance_rate ?? 100,
          has_pin: Boolean(row.has_pin),
          role_in_family: row.role_in_family || "አባል",
          gender: row.gender || "F",
          woreda: row.woreda || "",
        }));
      }

      // Single-query fallback (no N+1 per-member queries) if migration isn't yet applied
      const { data: assignments, error } = await supabase
        .from("member_group_assignments")
        .select(
          `
          role_in_family,
          members:member_id (
            id,
            full_name,
            unique_member_id,
            phone_number,
            status,
            gender,
            woreda
          )
        `,
        )
        .eq("group_id", groupId)
        .is("ends_at", null);

      if (error || !assignments) return [];

      return assignments
        .map((a: any) => {
          const mem = Array.isArray(a.members) ? a.members[0] : a.members;
          if (!mem) return null;
          return {
            id: mem.id,
            full_name: mem.full_name,
            unique_member_id: mem.unique_member_id,
            phone_number: mem.phone_number || undefined,
            status: mem.status || "ACTIVE",
            attendance_rate: 100,
            has_pin: false,
            role_in_family: a.role_in_family || "አባል",
            gender: mem.gender || "F",
            woreda: mem.woreda || "",
          } as GroupMemberItem;
        })
        .filter((x): x is GroupMemberItem => x !== null);
    } catch {
      return [];
    }
  },

  async setMemberPin(
    memberId: string,
    pin: string,
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { data, error } = await supabase.rpc("rpc_set_member_pin", {
        p_member_id: memberId,
        p_pin: pin,
      });

      if (error) return { success: false, error: error.message };
      const res = data as { success?: boolean; error?: string } | null;
      if (res && res.success === false) {
        return { success: false, error: res.error || "Failed to set PIN" };
      }
      return { success: true };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to save PIN",
      };
    }
  },

  async verifyMemberPinAttendance(params: {
    meetingId: string;
    memberId: string;
    pin: string;
    latitude?: number;
    longitude?: number;
    accuracy?: number;
    locationName?: string;
  }): Promise<{ success: boolean; error?: string; needsPinSetup?: boolean }> {
    try {
      const { data, error } = await supabase.rpc(
        "rpc_verify_member_pin_attendance",
        {
          p_meeting_id: params.meetingId,
          p_member_id: params.memberId,
          p_pin: params.pin,
          p_lat: params.latitude ?? null,
          p_lon: params.longitude ?? null,
          p_accuracy: params.accuracy ?? null,
          p_location_name: params.locationName ?? null,
        },
      );

      if (error) return { success: false, error: error.message };
      const res = data as {
        success?: boolean;
        error?: string;
        needs_pin_setup?: boolean;
      } | null;

      if (!res?.success) {
        return {
          success: false,
          error: res?.error || "የተሳሳተ ባለ 4 አሃዝ PIN ነው",
          needsPinSetup: res?.needs_pin_setup,
        };
      }
      return { success: true };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "PIN verification error",
      };
    }
  },

  async uploadLiveCrowdProof(params: {
    meetingId: string;
    groupId: string;
    imageBlob: Blob;
    detectedCount: number;
    recordedAttendanceCount: number;
    difference: number;
    matchStatus: "MATCHED" | "MISMATCH_FLAGGED";
    metadata: Record<string, unknown>;
  }): Promise<{ proof?: LiveCrowdProofResult; error?: string }> {
    try {
      const filePath = `${params.groupId}/${params.meetingId}-${Date.now()}.jpg`;
      let publicUrl = "";

      // Prefer dedicated 'meeting-proofs' bucket; fallback to 'face-photos' if SQL bucket creation wasn't run yet
      let uploadBucket = "meeting-proofs";
      const firstTry = await supabase.storage
        .from(uploadBucket)
        .upload(filePath, params.imageBlob, {
          contentType: "image/jpeg",
          upsert: true,
        });

      if (firstTry.error) {
        uploadBucket = "face-photos";
        const fallbackTry = await supabase.storage
          .from(uploadBucket)
          .upload(`meeting-proofs/${filePath}`, params.imageBlob, {
            contentType: "image/jpeg",
            upsert: true,
          });
        if (fallbackTry.error) {
          return { error: fallbackTry.error.message };
        }
        publicUrl = supabase.storage
          .from(uploadBucket)
          .getPublicUrl(`meeting-proofs/${filePath}`).data.publicUrl;
      } else {
        publicUrl = supabase.storage
          .from(uploadBucket)
          .getPublicUrl(filePath).data.publicUrl;
      }

      const capturedAt = new Date().toISOString();

      // Best-effort update on meetings row (gracefully skipped if columns haven't been added yet)
      await supabase
        .from("meetings")
        .update({
          live_verification_photo_url: publicUrl,
          detected_headcount: params.detectedCount,
          recorded_attendance_count: params.recordedAttendanceCount,
          headcount_difference: params.difference,
          headcount_match_status: params.matchStatus,
          headcount_captured_at: capturedAt,
          headcount_metadata: params.metadata,
        })
        .eq("id", params.meetingId);

      return {
        proof: {
          photoUrl: publicUrl,
          detectedCount: params.detectedCount,
          recordedAttendanceCount: params.recordedAttendanceCount,
          difference: params.difference,
          matchStatus: params.matchStatus,
          capturedAt,
          metadata: params.metadata,
        },
      };
    } catch (err: unknown) {
      return {
        error:
          err instanceof Error
            ? err.message
            : "Failed to upload live verification photo",
      };
    }
  },

  async completeMeeting(
    meetingId: string,
    summary: string,
    actorId?: string,
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const authUserId = userData?.user?.id || actorId || null;

      await supabase.rpc("rpc_complete_meeting", {
        p_meeting_id: meetingId,
        p_summary: summary,
        p_decisions: [],
        p_action_items: [],
        p_actor_id: authUserId,
      });

      const nowIso = new Date().toISOString();
      await supabase
        .from("meetings")
        .update({
          status: "COMPLETED",
          actual_end_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", meetingId);

      await supabase
        .from("attendance_records")
        .update({ status: "COMPLETED", updated_at: nowIso })
        .eq("meeting_id", meetingId)
        .in("status", ["CHECKED_IN", "COMPLETED"]);

      await supabase
        .from("attendance_records")
        .update({ status: "ABSENT", updated_at: nowIso })
        .eq("meeting_id", meetingId)
        .in("status", ["INVITED", "PENDING", "WAITING"]);

      return { success: true };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Error completing meeting",
      };
    }
  },

  async registerMemberInGroup(params: {
    groupId: string;
    fullName: string;
    grandfatherName?: string;
    phone?: string;
    woreda?: string;
    gender?: "M" | "F" | string;
    age?: number;
    ethnicity?: string;
    educationLevel?: string;
    educationType?: string;
    membershipYear?: string;
    membershipLevel?: string;
    roleInFamily?: string;
    monthlyFee?: number;
    pin: string;
  }): Promise<{ member?: GroupMemberItem; error?: string }> {
    try {
      let uniqueId = "";
      const { data: generatedCode, error: codeErr } = await supabase.rpc(
        "rpc_generate_member_code",
      );
      if (!codeErr && typeof generatedCode === "string" && generatedCode) {
        uniqueId = generatedCode;
      } else {
        // Fallback: 8-char alphanumeric suffix prevents 4-digit collision at 50k+ scale
        uniqueId = `MEM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      }

      const { data: member, error: memErr } = await supabase
        .from("members")
        .insert({
          full_name: params.fullName.trim(),
          grandfather_name: params.grandfatherName?.trim() || null,
          unique_member_id: uniqueId,
          phone_number: params.phone?.trim() || null,
          gender: params.gender || "F",
          woreda: params.woreda?.trim() || "",
          age: params.age || null,
          ethnicity: params.ethnicity?.trim() || null,
          education_level: params.educationLevel?.trim() || null,
          education_type: params.educationType?.trim() || null,
          membership_year: params.membershipYear?.trim() || null,
          membership_level: params.membershipLevel?.trim() || null,
          monthly_fee: params.monthlyFee || 6,
          status: "ACTIVE",
        })
        .select()
        .single();

      if (memErr || !member) {
        return { error: memErr?.message || "Failed to register member" };
      }

      const { error: assignErr } = await supabase
        .from("member_group_assignments")
        .insert({
          member_id: member.id,
          group_id: params.groupId,
          assignment_type: "PERMANENT",
          role_in_family: params.roleInFamily || "አባል",
          starts_at: new Date().toISOString(),
        });

      if (assignErr) return { error: assignErr.message };

      const pinRes = await this.setMemberPin(member.id, params.pin);
      if (!pinRes.success) {
        return { error: pinRes.error || "Member created but PIN setup failed" };
      }

      return {
        member: {
          id: member.id,
          full_name: member.full_name,
          unique_member_id: member.unique_member_id,
          phone_number: member.phone_number || undefined,
          status: "ACTIVE",
          attendance_rate: 100,
          has_pin: true,
          role_in_family: params.roleInFamily || "አባል",
          gender: member.gender || "F",
          woreda: member.woreda || "",
        },
      };
    } catch (err: unknown) {
      return {
        error: err instanceof Error ? err.message : "Error registering member",
      };
    }
  },

  subscribeToMeetingAttendance(meetingId: string, onUpdate: () => void) {
    const channel = supabase
      .channel(`attendance_${meetingId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "attendance_records",
          filter: `meeting_id=eq.${meetingId}`,
        },
        onUpdate,
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  },
};

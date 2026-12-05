import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { normalizeEthiopianPhone } from "@/lib/phone";

export type UserRole = "MEMBER" | "LEADER";

export interface UserProfile {
  id: string;
  full_name: string;
  unique_member_id?: string | null;
  phone_number?: string | null;
  avatar_url?: string | null;
  role: string;
  status: string;
}

export interface MemberRecord {
  id: string;
  full_name: string;
  unique_member_id: string;
  phone_number?: string | null;
  avatar_url?: string | null;
  has_pin?: boolean;
}

export interface UserGroup {
  id: string;
  name: string;
  description?: string | null;
  union_name?: string | null;
  woreda?: string | null;
  meeting_day?: string | null;
  meeting_time?: string | null;
  meeting_place?: string | null;
  registered_latitude?: number | null;
  registered_longitude?: number | null;
  registered_radius_meters?: number | null;
  registered_location_at?: string | null;
  location_locked?: boolean | null;
}

interface AuthContextType {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  member: MemberRecord | null;
  currentGroup: UserGroup | null;
  selectedRole: UserRole;
  setSelectedRole: (role: UserRole) => void;
  isLoading: boolean;
  signIn: (
    identifier: string,
    password: string,
    role: UserRole,
  ) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  resetPassword: (identifier: string) => Promise<{ error?: string }>;
}

const ROLE_STORAGE_KEY = "comet_web_selected_role_v1";
const LEADER_FAMILY_ROLES = [
  "የቤተሰብ ሰብሳቢ",
  "የቤተሰብ ሰባሳቢ",
  "ሰብሳቢ",
  "ም/ሰብሰብ",
  "ምክትል ሰብሳቢ",
  "ም/ሰብሳቢ",
  "ቤ/ሰብሳቢ",
  "ህ/ሰብሳቢ",
  "መ/ድ/ሰብሳቢ",
  "መ/ድ/ም/ሰብሳቢ",
];

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [member, setMember] = useState<MemberRecord | null>(null);
  const [currentGroup, setCurrentGroup] = useState<UserGroup | null>(null);
  const [selectedRole, setSelectedRoleState] = useState<UserRole>(() => {
    try {
      const saved = localStorage.getItem(ROLE_STORAGE_KEY);
      if (saved === "LEADER") return saved;
    } catch {
      // ignore
    }
    return "LEADER";
  });
  const [isLoading, setIsLoading] = useState(true);
  const signingInRef = useRef(false);

  const setSelectedRole = (role: UserRole) => {
    setSelectedRoleState(role);
    try {
      localStorage.setItem(ROLE_STORAGE_KEY, role);
    } catch {
      // ignore
    }
  };

  async function loadUserData(authUser: User, roleOverride?: UserRole) {
    try {
      const activeRoleChoice = roleOverride || selectedRole;

      const { data: prof } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", authUser.id)
        .maybeSingle();

      if (prof) setProfile(prof as UserProfile);

      // Explicit projection avoids exposing pin_hash or dragging large columns unnecessarily
      const memberCols =
        "id, auth_user_id, full_name, unique_member_id, phone_number, avatar_url, status, pin_set_at";

      let { data: mem } = await supabase
        .from("members")
        .select(memberCols)
        .eq("auth_user_id", authUser.id)
        .maybeSingle();

      if (!mem) {
        const { data: memById } = await supabase
          .from("members")
          .select(memberCols)
          .eq("id", authUser.id)
          .maybeSingle();
        mem = memById;
      }

      if (!mem && prof?.phone_number) {
        const cleaned = prof.phone_number.replace(/[^\d+]/g, "");
        const { data: memByPhone } = await supabase
          .from("members")
          .select(memberCols)
          .or(`phone_number.eq.${prof.phone_number},phone_number.eq.${cleaned}`)
          .maybeSingle();
        mem = memByPhone;
      }

      let resolvedGroup: UserGroup | null = null;
      let normalizedMember: MemberRecord | null = null;

      if (mem) {
        if (!mem.auth_user_id) {
          await supabase
            .from("members")
            .update({ auth_user_id: authUser.id })
            .eq("id", mem.id);
        }

        normalizedMember = {
          id: mem.id,
          full_name: mem.full_name,
          unique_member_id: mem.unique_member_id,
          phone_number: mem.phone_number,
          avatar_url: mem.avatar_url,
          has_pin: Boolean(mem.pin_set_at),
        };
        setMember(normalizedMember);

        const isLeader =
          prof?.role === "LEADER" || activeRoleChoice === "LEADER";

        const fetchGroupForAssignment = async (
          table: "group_leadership_assignments" | "member_group_assignments",
          orderCol: string,
        ): Promise<UserGroup | null> => {
          const extendedCols =
            "group_id, groups(id, name, description, union_name, woreda, meeting_day, meeting_time, meeting_place, registered_latitude, registered_longitude, registered_radius_meters, registered_location_at, location_locked)";
          const baseCols =
            "group_id, groups(id, name, description, union_name, woreda, meeting_day, meeting_time, meeting_place)";

          let { data: row, error } = await supabase
            .from(table)
            .select(extendedCols)
            .eq("member_id", mem.id)
            .is("ends_at", null)
            .order(orderCol, { ascending: false })
            .limit(1)
            .maybeSingle();

          if (error && /column .* does not exist/i.test(error.message)) {
            const fallback = await supabase
              .from(table)
              .select(baseCols)
              .eq("member_id", mem.id)
              .is("ends_at", null)
              .order(orderCol, { ascending: false })
              .limit(1)
              .maybeSingle();
            row = fallback.data as typeof row;
          }

          if (!row?.groups) return null;
          return (
            Array.isArray(row.groups) ? row.groups[0] : row.groups
          ) as UserGroup;
        };

        if (isLeader) {
          resolvedGroup = await fetchGroupForAssignment(
            "group_leadership_assignments",
            "starts_at",
          );
        }

        if (!resolvedGroup) {
          resolvedGroup = await fetchGroupForAssignment(
            "member_group_assignments",
            "created_at",
          );
        }

        setCurrentGroup(resolvedGroup);
      } else {
        setMember(null);
        setCurrentGroup(null);
      }

      return {
        profile: (prof as UserProfile) || null,
        member: normalizedMember,
        group: resolvedGroup,
      };
    } catch {
      return { profile: null, member: null, group: null };
    }
  }

  useEffect(() => {
    let mounted = true;

    async function init() {
      try {
        const {
          data: { session: currentSession },
        } = await supabase.auth.getSession();
        if (!mounted) return;
        if (currentSession?.user) {
          setSession(currentSession);
          await loadUserData(currentSession.user);
          if (!mounted) return;
          setUser(currentSession.user);
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    }

    init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, newSession) => {
      if (event === "INITIAL_SESSION") return;
      if (signingInRef.current && event === "SIGNED_IN") return;

      setSession(newSession);
      if (newSession?.user) {
        await loadUserData(newSession.user);
        setUser(newSession.user);
      } else {
        setUser(null);
        setProfile(null);
        setMember(null);
        setCurrentGroup(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signIn = async (
    identifier: string,
    password: string,
    role: UserRole,
  ): Promise<{ error?: string }> => {
    setSelectedRole(role);
    signingInRef.current = true;
    try {
      const emailToUse = identifier.includes("@")
        ? identifier.trim().toLowerCase()
        : `${normalizeEthiopianPhone(identifier.trim())}@comet.local`;

      const { data, error } = await supabase.auth.signInWithPassword({
        email: emailToUse,
        password,
      });

      if (error) return { error: error.message };

      if (data.user) {
        setSession(data.session ?? null);
        const loaded = await loadUserData(data.user, role);

        if (role === "LEADER") {
          const userRole = loaded?.profile?.role;
          let isFamilyLeader = false;

          if (loaded?.member?.id) {
            const [{ data: assignments }, { data: leaderships }] =
              await Promise.all([
                supabase
                  .from("member_group_assignments")
                  .select("role_in_family")
                  .eq("member_id", loaded.member.id)
                  .is("ends_at", null),
                supabase
                  .from("group_leadership_assignments")
                  .select("id")
                  .eq("member_id", loaded.member.id)
                  .is("ends_at", null)
                  .limit(1),
              ]);

            if (leaderships && leaderships.length > 0) {
              isFamilyLeader = true;
            } else if (assignments && assignments.length > 0) {
              isFamilyLeader = assignments.some((a) =>
                LEADER_FAMILY_ROLES.includes(
                  (a.role_in_family || "").trim(),
                ),
              );
            }
          }

          if (
            userRole !== "LEADER" &&
            userRole !== "SUPER_ADMIN" &&
            userRole !== "ADMIN" &&
            !isFamilyLeader
          ) {
            await supabase.auth.signOut();
            setSession(null);
            setUser(null);
            setProfile(null);
            setMember(null);
            setCurrentGroup(null);
            return {
              error:
                "የመግባት ፈቃድ ያላቸው ሰብሳቢ እና ም/ሰብሳቢ ብቻ ናቸው። (Only Group Leaders can log in.)",
            };
          }
        }

        setUser(data.user);
      }

      return {};
    } catch (err: unknown) {
      return { error: err instanceof Error ? err.message : "Login failed" };
    } finally {
      signingInRef.current = false;
    }
  };

  const resetPassword = async (
    identifier: string,
  ): Promise<{ error?: string }> => {
    try {
      const emailToUse = identifier.includes("@")
        ? identifier.trim().toLowerCase()
        : `${normalizeEthiopianPhone(identifier.trim())}@comet.local`;

      const { error } = await supabase.auth.resetPasswordForEmail(emailToUse);
      if (error) return { error: error.message };
      return {};
    } catch (err: unknown) {
      return { error: err instanceof Error ? err.message : "Reset failed" };
    }
  };

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch {
      // ignore
    } finally {
      setSession(null);
      setUser(null);
      setProfile(null);
      setMember(null);
      setCurrentGroup(null);
    }
  };

  const refreshProfile = async () => {
    if (user) {
      await loadUserData(user);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        member,
        currentGroup,
        selectedRole,
        setSelectedRole,
        isLoading,
        signIn,
        signOut,
        refreshProfile,
        resetPassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

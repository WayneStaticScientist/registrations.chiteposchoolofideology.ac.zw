"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  CheckCheck,
  Info,
  Loader2,
  MessageSquare,
  Plus,
  Search,
  Send,
  Sparkles,
  User,
  Users,
  X,
} from "lucide-react";

import {
  createChatRoom,
  getAuthMe,
  getChatContacts,
  getMyChatRooms,
  getRoomMessages,
  sendRoomMessage,
} from "@/services/api";

interface ChatParticipant {
  _id: string;
  name: string;
  email: string;
  role: string;
}

interface ChatRoomItem {
  _id: string;
  name: string;
  description?: string;
  type: "course" | "group" | "direct";
  isCourseWide?: boolean;
  courseId?: { _id: string; code: string; title: string } | null;
  participants: ChatParticipant[];
  lastMessageText?: string;
  lastMessageSenderName?: string;
  lastMessageAt?: string;
  unreadCount: number;
}

interface ChatMessageItem {
  _id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: "lecturer" | "student" | "admin";
  content: string;
  createdAt: string;
}

interface ContactPerson {
  _id: string;
  name: string;
  email: string;
  nationalId?: string;
  role: string;
}

interface ContactsPayload {
  courses: { _id: string; code: string; title: string }[];
  students: ContactPerson[];
  lecturers: ContactPerson[];
  admins: ContactPerson[];
}

function formatDayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();

  yesterday.setDate(today.getDate() - 1);

  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";

  return d.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: d.getFullYear() !== today.getFullYear() ? "numeric" : undefined,
  });
}

function formatShortTime(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);

  if (diffMin < 1) return "Now";
  if (diffMin < 60) return `${diffMin}m`;
  const hrs = Math.floor(diffMin / 60);

  if (hrs < 24) return `${hrs}h`;

  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();

  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function AdminMessagesContent() {
  const searchParams = useSearchParams();
  const initialRoomId = searchParams.get("roomId");

  const [myId, setMyId] = useState("");
  const [rooms, setRooms] = useState<ChatRoomItem[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(
    initialRoomId,
  );
  const [mobileShowThread, setMobileShowThread] = useState(
    Boolean(initialRoomId),
  );
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [bannerError, setBannerError] = useState("");

  const [roomSearch, setRoomSearch] = useState("");
  const [roomFilter, setRoomFilter] = useState<
    "all" | "unread" | "course" | "direct"
  >("all");
  const [showMessageSearch, setShowMessageSearch] = useState(false);
  const [messageQuery, setMessageQuery] = useState("");
  const [showInfoPanel, setShowInfoPanel] = useState(false);

  const [messageText, setMessageText] = useState("");
  const [sending, setSending] = useState(false);

  const [showNewModal, setShowNewModal] = useState(false);
  const [contacts, setContacts] = useState<ContactsPayload>({
    courses: [],
    students: [],
    lecturers: [],
    admins: [],
  });
  const [roomType, setRoomType] = useState<"course" | "group" | "direct">(
    "direct",
  );
  const [contactTab, setContactTab] = useState<
    "all" | "students" | "lecturers" | "admins"
  >("all");
  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomDescription, setNewRoomDescription] = useState("");
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [selectedParticipants, setSelectedParticipants] = useState<string[]>(
    [],
  );
  const [personFilter, setPersonFilter] = useState("");
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [modalError, setModalError] = useState("");

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    void getAuthMe()
      .then((res) => setMyId(String(res.user?._id ?? res._id ?? "")))
      .catch(() => {});
  }, []);

  const loadRooms = useCallback(async () => {
    try {
      const res = await getMyChatRooms();

      if (res.currentUserId) {
        setMyId((prev) => prev || String(res.currentUserId));
      }
      const list: ChatRoomItem[] = res.rooms ?? [];

      setRooms(list);
      setSelectedRoomId((prev) => prev || list[0]?._id || null);
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    void loadRooms();
    const t = setInterval(() => void loadRooms(), 10_000);

    return () => clearInterval(t);
  }, [loadRooms]);

  const loadMessages = useCallback(async (roomId: string, silent = false) => {
    if (!silent) setLoadingMessages(true);
    try {
      const res = await getRoomMessages(roomId);

      setMessages(res.messages ?? []);
      setRooms((prev) =>
        prev.map((r) => (r._id === roomId ? { ...r, unreadCount: 0 } : r)),
      );
      if (!silent) setBannerError("");
    } catch {
      if (!silent) setBannerError("Failed to load messages for this room.");
    } finally {
      if (!silent) setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedRoomId) return;
    void loadMessages(selectedRoomId);
    const t = setInterval(() => void loadMessages(selectedRoomId, true), 5000);

    return () => clearInterval(t);
  }, [selectedRoomId, loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedRoomId]);

  const openCreateModal = async () => {
    setModalError("");
    setShowNewModal(true);
    try {
      const res = await getChatContacts();

      setContacts({
        courses: res.courses ?? [],
        students: res.students ?? [],
        lecturers: res.lecturers ?? [],
        admins: res.admins ?? [],
      });
      if (res.courses?.length && !selectedCourseId) {
        setSelectedCourseId(res.courses[0]._id);
      }
    } catch {
      setModalError("Failed to load contacts and modules.");
    }
  };

  const allPeople = useMemo(() => {
    if (contactTab === "students") return contacts.students;
    if (contactTab === "lecturers") return contacts.lecturers;
    if (contactTab === "admins") return contacts.admins;

    return [...contacts.students, ...contacts.lecturers, ...contacts.admins];
  }, [contactTab, contacts]);

  const filteredModalPeople = useMemo(() => {
    const q = personFilter.trim().toLowerCase();

    if (!q) return allPeople;

    return allPeople.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        (p.nationalId ?? "").toLowerCase().includes(q) ||
        p.role.toLowerCase().includes(q),
    );
  }, [allPeople, personFilter]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError("");
    if (roomType === "direct" && selectedParticipants.length !== 1) {
      setModalError("Select 1 person for a direct conversation.");

      return;
    }
    if (
      roomType === "group" &&
      (!newRoomName.trim() || selectedParticipants.length === 0)
    ) {
      setModalError("Enter a group name and select at least 1 participant.");

      return;
    }
    if (roomType === "course" && !selectedCourseId) {
      setModalError("Select a module.");

      return;
    }

    setCreatingRoom(true);
    try {
      const res = await createChatRoom({
        type: roomType,
        name: newRoomName.trim() || undefined,
        description: newRoomDescription.trim() || undefined,
        courseId: roomType === "course" ? selectedCourseId : undefined,
        participantIds:
          roomType === "course" ? undefined : selectedParticipants,
        isCourseWide: roomType === "course",
      });

      setShowNewModal(false);
      setNewRoomName("");
      setNewRoomDescription("");
      setSelectedParticipants([]);
      await loadRooms();
      if (res.room?._id) {
        setSelectedRoomId(res.room._id);
        setMobileShowThread(true);
      }
    } catch {
      setModalError("Failed to create chat room.");
    } finally {
      setCreatingRoom(false);
    }
  };

  const sendCurrentMessage = async () => {
    if (!selectedRoomId || !messageText.trim() || sending) return;
    const text = messageText.trim();

    setMessageText("");
    setSending(true);
    try {
      const res = await sendRoomMessage(selectedRoomId, text);

      if (res.message) {
        setMessages((prev) => [...prev, res.message]);
      }
      void loadRooms();
    } catch {
      setMessageText(text);
      setBannerError("Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  const totalUnread = useMemo(
    () => rooms.reduce((acc, r) => acc + (r.unreadCount ?? 0), 0),
    [rooms],
  );

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();

    return rooms.filter((r) => {
      if (roomFilter === "unread" && r.unreadCount === 0) return false;
      if (
        roomFilter === "course" &&
        r.type !== "course" &&
        r.type !== "group"
      ) {
        return false;
      }
      if (roomFilter === "direct" && r.type !== "direct") return false;
      if (!q) return true;

      return (
        r.name.toLowerCase().includes(q) ||
        (r.courseId?.code ?? "").toLowerCase().includes(q) ||
        (r.lastMessageText ?? "").toLowerCase().includes(q)
      );
    });
  }, [rooms, roomFilter, roomSearch]);

  const activeRoom = rooms.find((r) => r._id === selectedRoomId) ?? null;

  const visibleMessages = useMemo(() => {
    const q = messageQuery.trim().toLowerCase();

    if (!q) return messages;

    return messages.filter(
      (m) =>
        m.content.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q),
    );
  }, [messages, messageQuery]);

  return (
    <div className="flex h-[calc(100vh-9.5rem)] min-h-[540px] w-full flex-col">
      {bannerError && (
        <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700">
          {bannerError}
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* Left Conversations Sidebar */}
        <aside
          className={`${
            mobileShowThread ? "hidden md:flex" : "flex"
          } w-full shrink-0 flex-col border-r border-slate-200 bg-white md:w-[320px] lg:w-[360px]`}
        >
          <div className="space-y-3 border-b border-slate-100 p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg font-bold tracking-tight text-slate-900">
                    Messages
                  </h1>
                  {totalUnread > 0 && (
                    <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                      {totalUnread} unread
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500">
                  Students, lecturers &amp; module rooms
                </p>
              </div>

              <button
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-primary/90"
                type="button"
                onClick={() => void openCreateModal()}
              >
                <Plus size={14} />
                New Chat
              </button>
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                size={14}
              />
              <input
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-800 outline-none transition-all focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/15"
                placeholder="Search rooms or messages..."
                type="text"
                value={roomSearch}
                onChange={(e) => setRoomSearch(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "unread", label: "Unread" },
                  { id: "course", label: "Modules & Groups" },
                  { id: "direct", label: "Direct" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    roomFilter === tab.id
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                  }`}
                  type="button"
                  onClick={() => setRoomFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
            {loadingRooms ? (
              <div className="flex justify-center py-14">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : filteredRooms.length === 0 ? (
              <div className="p-8 text-center">
                <MessageSquare className="mx-auto mb-2.5 h-8 w-8 text-slate-300" />
                <p className="text-xs font-semibold text-slate-600">
                  No conversations match
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Click New Chat to message a student, lecturer, or group.
                </p>
              </div>
            ) : (
              filteredRooms.map((r) => {
                const active = r._id === selectedRoomId;

                return (
                  <button
                    key={r._id}
                    className={`relative flex w-full items-start gap-3 px-4 py-3.5 text-left transition-all ${
                      active ? "bg-emerald-50/70" : "hover:bg-slate-50/90"
                    }`}
                    type="button"
                    onClick={() => {
                      setSelectedRoomId(r._id);
                      setMobileShowThread(true);
                    }}
                  >
                    {active && (
                      <span
                        aria-hidden
                        className="absolute bottom-2 left-0 top-2 w-1 rounded-r-full bg-primary"
                      />
                    )}
                    <div
                      className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-xs font-bold ${
                        r.type === "course"
                          ? "border-amber-200 bg-gradient-to-br from-amber-50 to-amber-100/70 text-amber-700"
                          : r.type === "group"
                            ? "border-emerald-200 bg-gradient-to-br from-emerald-50 to-emerald-100/70 text-emerald-700"
                            : "border-sky-200 bg-gradient-to-br from-sky-50 to-slate-100 text-sky-700"
                      }`}
                    >
                      {r.type === "course" ? (
                        <BookOpen size={17} />
                      ) : r.type === "group" ? (
                        <Users size={17} />
                      ) : (
                        getInitials(r.name)
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {r.name}
                        </p>
                        <span className="shrink-0 text-[10px] font-medium text-slate-400">
                          {formatShortTime(r.lastMessageAt)}
                        </span>
                      </div>

                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <p
                          className={`truncate text-xs ${
                            r.unreadCount > 0
                              ? "font-semibold text-slate-800"
                              : "text-slate-500"
                          }`}
                        >
                          {r.lastMessageText
                            ? `${r.lastMessageSenderName ? `${r.lastMessageSenderName}: ` : ""}${r.lastMessageText}`
                            : "No messages yet — say hello"}
                        </p>
                        {r.unreadCount > 0 && (
                          <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-amber-500 px-1.5 text-[10px] font-extrabold text-white">
                            {r.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Center Conversation Workspace */}
        <section
          className={`${
            mobileShowThread ? "flex" : "hidden md:flex"
          } min-w-0 flex-1 flex-col bg-slate-50/60`}
        >
          {!activeRoom ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 text-primary shadow-sm">
                <MessageSquare size={28} />
              </div>
              <h2 className="mt-4 text-lg font-bold text-slate-800">
                Admin Communications Hub
              </h2>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                Message students, lecturers, or staff directly, create group
                threads, or participate in module-wide discussions.
              </p>
              <button
                className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-primary/90"
                type="button"
                onClick={() => void openCreateModal()}
              >
                <Plus size={14} />
                Start Conversation
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    aria-label="Back to rooms"
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 md:hidden"
                    type="button"
                    onClick={() => setMobileShowThread(false)}
                  >
                    <ArrowLeft size={18} />
                  </button>

                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                      activeRoom.type === "course"
                        ? "border-amber-200 bg-amber-50 text-amber-700"
                        : activeRoom.type === "group"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-sky-200 bg-sky-50 text-sky-700"
                    }`}
                  >
                    {activeRoom.type === "course" ? (
                      <BookOpen size={18} />
                    ) : activeRoom.type === "group" ? (
                      <Users size={18} />
                    ) : (
                      <User size={18} />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                        {activeRoom.name}
                      </h2>
                      <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-700">
                        {activeRoom.isCourseWide
                          ? "Module Room"
                          : activeRoom.type === "group"
                            ? "Group"
                            : "Direct"}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-600">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Live synced
                      </span>
                      {activeRoom.courseId && (
                        <span className="truncate">
                          · {activeRoom.courseId.code} —{" "}
                          {activeRoom.courseId.title}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    className={`rounded-xl p-2 transition-colors ${
                      showMessageSearch
                        ? "bg-primary/10 text-primary"
                        : "text-slate-500 hover:bg-slate-100"
                    }`}
                    title="Search messages"
                    type="button"
                    onClick={() => setShowMessageSearch((v) => !v)}
                  >
                    <Search size={17} />
                  </button>
                  <button
                    className={`rounded-xl p-2 transition-colors ${
                      showInfoPanel
                        ? "bg-primary/10 text-primary"
                        : "text-slate-500 hover:bg-slate-100"
                    }`}
                    title="Room details"
                    type="button"
                    onClick={() => setShowInfoPanel((v) => !v)}
                  >
                    <Info size={17} />
                  </button>
                </div>
              </div>

              {showMessageSearch && (
                <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-6 py-2">
                  <Search className="text-slate-400" size={14} />
                  <input
                    className="flex-1 bg-transparent text-xs text-slate-700 outline-none"
                    placeholder="Filter messages in this room..."
                    type="text"
                    value={messageQuery}
                    onChange={(e) => setMessageQuery(e.target.value)}
                  />
                  {messageQuery && (
                    <button
                      className="text-xs font-semibold text-slate-400 hover:text-slate-600"
                      type="button"
                      onClick={() => setMessageQuery("")}
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}

              <div className="flex-1 space-y-2 overflow-y-auto px-4 py-5 sm:px-6">
                {loadingMessages ? (
                  <div className="flex justify-center py-16">
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                  </div>
                ) : visibleMessages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center py-14 text-center text-slate-400">
                    <Sparkles className="mb-2 h-8 w-8 text-amber-400" />
                    <p className="text-sm font-semibold text-slate-600">
                      {messageQuery
                        ? "No messages match your search"
                        : "Start the conversation"}
                    </p>
                    <p className="mt-1 text-xs">
                      Messages sent here notify participants via push alerts.
                    </p>
                  </div>
                ) : (
                  visibleMessages.map((m, idx) => {
                    const prev = idx > 0 ? visibleMessages[idx - 1] : null;
                    const showDateDivider =
                      !prev ||
                      new Date(prev.createdAt).toDateString() !==
                        new Date(m.createdAt).toDateString();
                    const sameSenderAsPrev =
                      !showDateDivider &&
                      prev &&
                      String(prev.senderId) === String(m.senderId) &&
                      new Date(m.createdAt).getTime() -
                        new Date(prev.createdAt).getTime() <
                        180_000;

                    const isMine = myId && String(m.senderId) === myId;

                    return (
                      <React.Fragment key={m._id}>
                        {showDateDivider && (
                          <div className="my-4 flex items-center justify-center">
                            <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              {formatDayLabel(m.createdAt)}
                            </span>
                          </div>
                        )}

                        <div
                          className={`flex items-end gap-2.5 ${
                            isMine ? "justify-end" : "justify-start"
                          } ${sameSenderAsPrev ? "mt-0.5" : "mt-3"}`}
                        >
                          {!isMine && (
                            <div className="w-8 shrink-0">
                              {!sameSenderAsPrev && (
                                <div className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-[11px] font-bold text-slate-700">
                                  {getInitials(m.senderName)}
                                </div>
                              )}
                            </div>
                          )}

                          <div
                            className={`flex max-w-[78%] flex-col sm:max-w-[68%] ${
                              isMine ? "items-end" : "items-start"
                            }`}
                          >
                            {!sameSenderAsPrev && !isMine && (
                              <div className="mb-1 flex items-center gap-1.5 px-1 text-[11px]">
                                <span className="font-bold text-slate-800">
                                  {m.senderName}
                                </span>
                                <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-600">
                                  {m.senderRole}
                                </span>
                              </div>
                            )}

                            <div
                              className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-xs ${
                                isMine
                                  ? "rounded-br-md bg-gradient-to-br from-emerald-700 to-emerald-800 text-white"
                                  : "rounded-bl-md border border-slate-200/90 bg-white text-slate-800"
                              }`}
                            >
                              <p className="whitespace-pre-wrap break-words">
                                {m.content}
                              </p>
                              <div
                                className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                                  isMine
                                    ? "text-emerald-100/80"
                                    : "text-slate-400"
                                }`}
                              >
                                <span>
                                  {new Date(m.createdAt).toLocaleTimeString(
                                    [],
                                    {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    },
                                  )}
                                </span>
                                {isMine && <CheckCheck size={12} />}
                              </div>
                            </div>
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <div className="border-t border-slate-200 bg-white p-3.5 sm:px-6 sm:py-4">
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  {[
                    "Please check your enrollment status & fee balance.",
                    "Your application has been reviewed by Administration.",
                    "Certificates are ready for collection/download.",
                  ].map((tpl) => (
                    <button
                      key={tpl}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-primary/40 hover:bg-emerald-50/50 hover:text-primary"
                      type="button"
                      onClick={() =>
                        setMessageText((prev) =>
                          prev ? `${prev} ${tpl}` : tpl,
                        )
                      }
                    >
                      + {tpl.slice(0, 34)}…
                    </button>
                  ))}
                </div>

                <form
                  className="flex items-end gap-2.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void sendCurrentMessage();
                  }}
                >
                  <textarea
                    className="max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-800 outline-none transition-all focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/15"
                    placeholder={`Message ${activeRoom.name}... (Enter to send, Shift+Enter for new line)`}
                    rows={1}
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void sendCurrentMessage();
                      }
                    }}
                  />
                  <button
                    className="inline-flex h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-bold text-white shadow-sm transition-colors hover:bg-primary/90 disabled:opacity-50"
                    disabled={sending || !messageText.trim()}
                    type="submit"
                  >
                    {sending ? (
                      <Loader2 className="animate-spin" size={15} />
                    ) : (
                      <Send size={15} />
                    )}
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </form>
              </div>
            </>
          )}
        </section>

        {/* Room Info Drawer */}
        {activeRoom && showInfoPanel && (
          <div className="hidden w-72 shrink-0 flex-col border-l border-slate-200 bg-white lg:flex">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h3 className="text-sm font-bold text-slate-900">Room Details</h3>
              <button
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                type="button"
                onClick={() => setShowInfoPanel(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Room Name
                </p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {activeRoom.name}
                </p>
                {activeRoom.description && (
                  <p className="mt-1 text-slate-600">
                    {activeRoom.description}
                  </p>
                )}
              </div>

              {activeRoom.courseId && (
                <div className="rounded-xl border border-amber-200/70 bg-amber-50/50 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">
                    Linked Module
                  </p>
                  <p className="mt-0.5 font-bold text-slate-900">
                    {activeRoom.courseId.code} — {activeRoom.courseId.title}
                  </p>
                </div>
              )}

              <div>
                <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Members (
                  {activeRoom.isCourseWide
                    ? "All Active Students"
                    : activeRoom.participants.length}
                  )
                </p>
                <div className="space-y-2">
                  {activeRoom.participants.map((p) => (
                    <div
                      key={p._id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-800">
                          {p.name}
                        </p>
                        <p className="truncate text-[11px] text-slate-400">
                          {p.email}
                        </p>
                      </div>
                      <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-500">
                        {p.role}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Create Room Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
            role="presentation"
            onClick={() => setShowNewModal(false)}
          />
          <div className="relative w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Start Conversation / Create Room
                </h3>
                <p className="text-xs text-slate-500">
                  Message a student, lecturer, admin, group, or module room.
                </p>
              </div>
              <button
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                type="button"
                onClick={() => setShowNewModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            {modalError && (
              <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                {modalError}
              </div>
            )}

            <form className="space-y-4" onSubmit={handleCreateRoom}>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "direct", label: "Direct (1-on-1)" },
                    { id: "group", label: "Group Chat" },
                    { id: "course", label: "Module Room" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                      roomType === opt.id
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                    type="button"
                    onClick={() => {
                      setRoomType(opt.id);
                      setSelectedParticipants([]);
                      setModalError("");
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {roomType === "course" ? (
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                    Module (All Active Students Included)
                  </label>
                  <select
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-primary"
                    value={selectedCourseId}
                    onChange={(e) => setSelectedCourseId(e.target.value)}
                  >
                    {contacts.courses.length === 0 ? (
                      <option value="">No modules created yet</option>
                    ) : (
                      contacts.courses.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.code} — {c.title}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: "all", label: "All" },
                        {
                          id: "students",
                          label: `Students (${contacts.students.length})`,
                        },
                        {
                          id: "lecturers",
                          label: `Lecturers (${contacts.lecturers.length})`,
                        },
                        {
                          id: "admins",
                          label: `Admins (${contacts.admins.length})`,
                        },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                          contactTab === t.id
                            ? "bg-slate-800 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                        type="button"
                        onClick={() => setContactTab(t.id)}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <input
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs outline-none focus:border-primary"
                    placeholder="Search by name, email, or National ID..."
                    type="text"
                    value={personFilter}
                    onChange={(e) => setPersonFilter(e.target.value)}
                  />
                  <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2">
                    {filteredModalPeople.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-400">
                        No contacts found.
                      </p>
                    ) : (
                      filteredModalPeople.map((person) => {
                        const checked = selectedParticipants.includes(
                          person._id,
                        );

                        return (
                          <label
                            key={person._id}
                            className={`flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                              checked
                                ? "bg-emerald-50 font-semibold"
                                : "hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <input
                                checked={checked}
                                type={
                                  roomType === "direct" ? "radio" : "checkbox"
                                }
                                onChange={() => {
                                  if (roomType === "direct") {
                                    setSelectedParticipants([person._id]);
                                  } else {
                                    setSelectedParticipants((prev) =>
                                      prev.includes(person._id)
                                        ? prev.filter((x) => x !== person._id)
                                        : [...prev, person._id],
                                    );
                                  }
                                }}
                              />
                              <span className="truncate">{person.name}</span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-500">
                                {person.role}
                              </span>
                            </div>
                            <span className="ml-2 truncate text-slate-400">
                              {person.email}
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {roomType !== "direct" && (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                      Room Name {roomType === "course" ? "(optional)" : ""}
                    </label>
                    <input
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-primary"
                      placeholder={
                        roomType === "course"
                          ? "Defaults to Module Code — Title Room"
                          : "e.g. Admissions Coordination Group"
                      }
                      type="text"
                      value={newRoomName}
                      onChange={(e) => setNewRoomName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                      Description (optional)
                    </label>
                    <input
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-primary"
                      placeholder="Purpose of this room..."
                      type="text"
                      value={newRoomDescription}
                      onChange={(e) => setNewRoomDescription(e.target.value)}
                    />
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
                  type="button"
                  onClick={() => setShowNewModal(false)}
                >
                  Cancel
                </button>
                <button
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                  disabled={creatingRoom}
                  type="submit"
                >
                  {creatingRoom ? "Creating..." : "Create Chat"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminMessagesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <AdminMessagesContent />
    </Suspense>
  );
}
